import {
  compare,
  compileGlob,
  StringToken,
  TermFactory,
  ValueExpression,
  ValueLiteralAddressEverything,
} from "../../../sdk/filter";
import { I2cMessagePacket } from "./I2cInterperter";

export const I2cTermFactory: TermFactory<I2cMessagePacket> = {
  createTerm: function (
    category: StringToken,
    parameter: ValueExpression,
  ): (T: I2cMessagePacket) => boolean {
    switch (category.value) {
      case "idx":
        if (parameter.type === "number") {
          const v = BigInt(parameter.value);
          const cmp = parameter.comparison;
          return (itm: I2cMessagePacket): boolean => compare(itm.idx, cmp, v);
        }
        break;
      case "time":
        if (parameter.type === "number") {
          const v = BigInt(parameter.value);
          const cmp = parameter.comparison;
          return (itm: I2cMessagePacket): boolean => compare(itm.time, cmp, v);
        }
        break;
      case "status":
        if (parameter.type === "string") {
          const matcher = compileGlob(parameter.value.toLowerCase());
          return (itm: I2cMessagePacket): boolean => {
            return matcher(itm.status);
          };
        }
        break;
      case "payload":
        if (parameter.type === "number") {
          const pt = parameter.value;
          const cmp = parameter.comparison;
          const addr = parameter.address;
          if (addr === ValueLiteralAddressEverything) {
            return (itm: I2cMessagePacket): boolean => {
              const b = itm.payload[0];
              return b !== undefined && compare(b.data, cmp, pt);
            };
          } else if (addr.address.length == 1) {
            const idx = addr.address[0];
            if (idx < 4) {
              return (itm: I2cMessagePacket): boolean => {
                const b = itm.payload[idx];
                return b !== undefined && compare(b.data, cmp, pt);
              };
            }
          } else if (addr.address.length >= 2) {
            const idxStart = addr.address[0];
            const idxEnd = addr.address[1];
            if (idxStart >= 0 && idxEnd < 4 && idxStart <= idxEnd) {
              const byteCount = idxEnd - idxStart + 1;
              if (pt < 0 || pt >= Math.pow(2, 8 * byteCount)) {
                return (itm: I2cMessagePacket): boolean => false;
              }
              return (itm: I2cMessagePacket): boolean => {
                let actual = 0;
                for (let index = idxStart; index <= idxEnd; index++) {
                  const b = itm.payload[index];
                  if (b === undefined) {
                    return false;
                  }
                  actual = actual * 256 + b.data;
                }
                return compare(actual, cmp, pt);
              };
            }
          }
        } else if (parameter.type === "bitPattern") {
          const pt = parameter.pattern;
          const addr = parameter.address;
          if (addr === ValueLiteralAddressEverything) {
            return (itm: I2cMessagePacket): boolean => {
              const b = itm.payload[0];
              return b !== undefined && (b.data & pt.masks[0]) === pt.values[0];
            };
          } else if (addr.address.length == 1) {
            const idx = addr.address[0];
            if (idx < 4) {
              return (itm: I2cMessagePacket): boolean => {
                const b = itm.payload[idx];
                return (
                  b !== undefined && (b.data & pt.masks[0]) === pt.values[0]
                );
              };
            }
          } else {
            const idxStart = addr.address[0];
            const idxEnd = addr.address[1];

            if (idxStart >= 0 && idxEnd < 4 && idxStart <= idxEnd) {
              if (pt.values.length < idxEnd - idxStart + 1) {
                return (itm): boolean => false;
              }
              return (itm: I2cMessagePacket): boolean => {
                let pidx = 0;
                for (let index = idxStart; index <= idxEnd; index++) {
                  const b = itm.payload[index];
                  if (
                    b === undefined ||
                    (b.data & pt.masks[pidx]) !== pt.values[pidx]
                  ) {
                    return false;
                  }
                  pidx++;
                }
                return true;
              };
            }
          }
        }
        break;
      default:
        return (itm): boolean => false;
    }

    return (itm: I2cMessagePacket): boolean => false;
  },
};
