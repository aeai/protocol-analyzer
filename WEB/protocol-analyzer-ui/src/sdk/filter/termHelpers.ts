import { compare } from "./comparison";
import { compileGlob } from "./glob";
import {
  FilterPredicate,
  ValueExpression,
  ValueLiteralAddress,
  ValueLiteralAddressEverything,
} from "./types";

const FALSE: FilterPredicate<unknown> = () => false;

function hasAddress(addr: ValueLiteralAddress): boolean {
  return addr !== ValueLiteralAddressEverything && addr.address.length > 0;
}

function sliceByAddress(text: string, addr: ValueLiteralAddress): string {
  if (!hasAddress(addr)) {
    return text;
  }
  if (addr.address.length === 1) {
    const i = addr.address[0];
    return text.slice(i, i + 1);
  }
  return text.slice(addr.address[0], addr.address[1] + 1);
}

export function numericTerm<T>(
  param: ValueExpression,
  get: (itm: T) => number | bigint,
  nativeExp = 0,
): FilterPredicate<T> {
  if (param.type !== "number") {
    return FALSE;
  }
  const cmp = param.comparison;
  const scaleExp = (param.prefixExp ?? nativeExp) - nativeExp;
  const raw = param.value;
  return (itm: T): boolean => {
    const actual = get(itm);
    if (typeof actual === "bigint") {
      if (scaleExp >= 0) {
        return compare(actual, cmp, BigInt(raw) * 10n ** BigInt(scaleExp));
      }
      return compare(Number(actual), cmp, raw * Math.pow(10, scaleExp));
    }
    return compare(actual, cmp, scaleExp === 0 ? raw : raw * Math.pow(10, scaleExp));
  };
}

export function globTerm<T>(
  param: ValueExpression,
  get: (itm: T) => string,
  options?: { caseInsensitive?: boolean },
): FilterPredicate<T> {
  if (param.type !== "string") {
    return FALSE;
  }
  const matcher = compileGlob(param.value, options);
  const addr = param.address;
  return (itm: T): boolean => matcher(sliceByAddress(get(itm), addr));
}

export function numberArrayTerm<T>(
  param: ValueExpression,
  getArr: (itm: T) => number[],
): FilterPredicate<T> {
  if (param.type !== "number") {
    return FALSE;
  }
  const cmp = param.comparison;
  const val = param.value;
  const addr = param.address;

  if (!hasAddress(addr)) {
    return (itm: T): boolean => getArr(itm).some((v) => compare(v, cmp, val));
  }
  if (addr.address.length === 1) {
    const idx = addr.address[0];
    if (idx < 0) {
      return FALSE;
    }
    return (itm: T): boolean => {
      const arr = getArr(itm);
      return idx < arr.length && compare(arr[idx], cmp, val);
    };
  }
  const idxStart = addr.address[0];
  const idxEnd = addr.address[1];
  if (idxStart < 0 || idxStart > idxEnd) {
    return FALSE;
  }
  return (itm: T): boolean => {
    const arr = getArr(itm);
    for (let i = idxStart; i <= idxEnd && i < arr.length; i++) {
      if (compare(arr[i], cmp, val)) {
        return true;
      }
    }
    return false;
  };
}

export function byteArrayTerm<T>(
  param: ValueExpression,
  getByte: (itm: T, i: number) => number | undefined,
  getLength: (itm: T) => number,
): FilterPredicate<T> {
  if (param.type === "number") {
    const cmp = param.comparison;
    const val = param.value;
    const addr = param.address;

    if (!hasAddress(addr)) {
      return (itm: T): boolean => {
        const len = getLength(itm);
        for (let i = 0; i < len; i++) {
          const b = getByte(itm, i);
          if (b !== undefined && compare(b, cmp, val)) {
            return true;
          }
        }
        return false;
      };
    }
    if (addr.address.length === 1) {
      const idx = addr.address[0];
      if (idx < 0) {
        return FALSE;
      }
      return (itm: T): boolean => {
        const b = getByte(itm, idx);
        return b !== undefined && compare(b, cmp, val);
      };
    }
    const idxStart = addr.address[0];
    const idxEnd = addr.address[1];
    if (idxStart < 0 || idxStart > idxEnd) {
      return FALSE;
    }
    const byteCount = idxEnd - idxStart + 1;
    if (val < 0 || val >= Math.pow(2, 8 * byteCount)) {
      return FALSE;
    }
    return (itm: T): boolean => {
      let actual = 0;
      for (let i = idxStart; i <= idxEnd; i++) {
        const b = getByte(itm, i);
        if (b === undefined) {
          return false;
        }
        actual = actual * 256 + b;
      }
      return compare(actual, cmp, val);
    };
  }

  if (param.type === "bitPattern") {
    const pt = param.pattern;
    const addr = param.address;

    if (!hasAddress(addr)) {
      return (itm: T): boolean => {
        const len = getLength(itm);
        for (let i = 0; i < len; i++) {
          const b = getByte(itm, i);
          if (b !== undefined && (b & pt.masks[0]) === pt.values[0]) {
            return true;
          }
        }
        return false;
      };
    }
    if (addr.address.length === 1) {
      const idx = addr.address[0];
      if (idx < 0) {
        return FALSE;
      }
      return (itm: T): boolean => {
        const b = getByte(itm, idx);
        return b !== undefined && (b & pt.masks[0]) === pt.values[0];
      };
    }
    const idxStart = addr.address[0];
    const idxEnd = addr.address[1];
    if (idxStart < 0 || idxStart > idxEnd) {
      return FALSE;
    }
    if (pt.values.length < idxEnd - idxStart + 1) {
      return FALSE;
    }
    return (itm: T): boolean => {
      let pidx = 0;
      for (let i = idxStart; i <= idxEnd; i++) {
        const b = getByte(itm, i);
        if (b === undefined || (b & pt.masks[pidx]) !== pt.values[pidx]) {
          return false;
        }
        pidx++;
      }
      return true;
    };
  }

  return FALSE;
}
