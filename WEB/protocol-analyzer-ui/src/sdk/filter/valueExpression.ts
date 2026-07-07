import {
  ComparisonOp,
  LiteralParseResult,
  ParseResult,
  StringToken,
  ValueExpression,
  ValueLiteralAddress,
  ValueLiteralAddressEverything,
} from "./types";
import { parseCombinator } from "./combinator";

export function parseLiteralAddress(
  text: string,
  pos: number,
): ParseResult<ValueLiteralAddress> {
  if (text.length < 3 || text[0] !== "[" || text[text.length - 1] !== "]") {
    return {
      ok: false,
      error: {
        message: "Invalid address format.",
        position: pos,
      },
    };
  }

  const values: number[] = [];
  let current = 0;
  let hasDigit = false;

  for (let index = 1; index < text.length - 1; index++) {
    const ch = text[index];

    if (ch >= "0" && ch <= "9") {
      current = current * 10 + (ch.charCodeAt(0) - "0".charCodeAt(0));
      hasDigit = true;
      continue;
    }

    if (ch === ":") {
      if (!hasDigit) {
        return {
          ok: false,
          error: {
            message: "Missing number in address.",
            position: pos + index,
          },
        };
      }

      values.push(current);
      current = 0;
      hasDigit = false;
      continue;
    }

    return {
      ok: false,
      error: {
        message: "Invalid character in address: " + ch,
        position: pos + index,
      },
    };
  }

  if (!hasDigit) {
    return {
      ok: false,
      error: {
        message: "Missing trailing number in address.",
        position: pos + text.length - 1,
      },
    };
  }

  values.push(current);

  return {
    ok: true,
    value: { address: values },
  };
}

export function tokenizeLiteral(text: StringToken): LiteralParseResult {
  const result: LiteralParseResult = {
    address: ValueLiteralAddressEverything,
    token: null,
  };

  if (text.value.length == 0) {
    return result;
  }
  let current = "";
  let inAddress = text.value[0] == "[";
  let escape = false;
  let pos = text.position;
  let startPos = pos;
  for (const ch of text.value) {
    if (escape) {
      current += ch;
      escape = false;
    } else {
      switch (ch) {
        case "\\":
          escape = true;
          break;
        case "]":
          if (inAddress) {
            inAddress = false;
            current += ch;
            if (current.length > 0) {
              let res = parseLiteralAddress(current, startPos);
              if (res.ok) {
                result.address = res.value;
              }
              current = "";
              startPos = pos + 1;
            }
          } else {
            current += ch;
          }
          break;

        default:
          current += ch;
      }
    }
    pos++;
  }
  if (current.length > 0) {
    if (inAddress) {
      let res = parseLiteralAddress(current, 0);
      if (res.ok) {
        result.address = res.value;
      }
    } else {
      result.token = { value: current, position: startPos };
    }
  }

  return result;
}

export function parseValueExpression(
  token: StringToken,
): ParseResult<ValueExpression> {
  return parseCombinator(token, createLiteral, createValueExpression);
}

export const SI_PREFIX_EXP: Record<string, number> = {
  f: -15,
  p: -12,
  n: -9,
  u: -6,
  "µ": -6,
  m: -3,
  k: 3,
  M: 6,
  G: 9,
  T: 12,
  P: 15,
};

export function createNumericLiteral(
  token: StringToken,
  addr: ValueLiteralAddress,
): ParseResult<ValueExpression> {
  const raw = token.value.trim();
  const lower = raw.toLowerCase();

  if (lower[0] === "b") {
    return createBinaryNumericLiteral(lower.substring(1), token.position, addr);
  } else if (lower[0] === "h") {
    return createHexNumericLiteral(lower.substring(1), token.position, addr);
  } else {
    return createDecimalNumericLiteral(raw, token.position, addr);
  }
}

export function createBinaryNumericLiteral(
  val: string,
  pos: number,
  addr: ValueLiteralAddress,
): ParseResult<ValueExpression> {
  if (val.length === 0) {
    return {
      ok: false,
      error: {
        message: "Binary number is empty",
        position: pos,
      },
    };
  }
  let isMask = false;
  let value: number = 0;
  let byteValue: number = 0;
  let mask: number = 0;
  const values: number[] = [];
  const masks: number[] = [];
  for (let index = 0; index < val.length; index++) {
    switch (val[index]) {
      case "0":
        value <<= 1;
        byteValue <<= 1;
        mask = (mask << 1) | 1;
        break;
      case "1":
        value = (value << 1) | 1;
        byteValue = (byteValue << 1) | 1;
        mask = (mask << 1) | 1;
        break;
      case "?":
        value <<= 1;
        mask <<= 1;
        byteValue <<= 1;
        isMask = true;
        break;
      default:
        return {
          ok: false,
          error: {
            message: "Binary number contains invalid value: " + val[index],
            position: pos + index,
          },
        };
    }
    if ((index + 1) % 8 === 0) {
      values.push(byteValue);
      masks.push(mask);
      mask = 0;
      byteValue = 0;
    }
  }
  const binaryRemainder = val.length % 8;
  if (binaryRemainder !== 0) {
    const shift = 8 - binaryRemainder;
    values.push(byteValue << shift);
    masks.push(mask << shift);
  }
  if (isMask) {
    return {
      ok: true,
      value: {
        type: "bitPattern",
        pattern: {
          values: new Uint8Array(values),
          masks: new Uint8Array(masks),
        },
        address: addr,
        raw: val,
      },
    };
  } else {
    return {
      ok: true,
      value: {
        type: "number",
        value: value,
        address: addr,
        raw: val,
        comparison: "eq",
      },
    };
  }
}

export function createHexNumericLiteral(
  val: string,
  pos: number,
  addr: ValueLiteralAddress,
): ParseResult<ValueExpression> {
  let isMask = false;

  if (val.length === 0) {
    return {
      ok: false,
      error: {
        message: "Hexadecimal number is empty",
        position: pos,
      },
    };
  }
  let byteValue: number = 0;
  let value = 0;
  let mask = 0;
  const values: number[] = [];
  const masks: number[] = [];
  for (let index = 0; index < val.length; index++) {
    const ch = val[index];
    const digit = getHexDigitValue(ch);

    if (digit === null) {
      if (ch === "?") {
        value = (value << 4) | 0;
        mask = (mask << 4) | 0;
        byteValue = (byteValue << 4) | 0;
        isMask = true;
      } else {
        return {
          ok: false,
          error: {
            message: "Hexadecimal number contains invalid value: " + ch,
            position: pos + index,
          },
        };
      }
    } else {
      byteValue = (byteValue << 4) | digit;
      value = (value << 4) | digit;
      mask = (mask << 4) | 0xf;
    }
    if ((index + 1) % 2 === 0) {
      values.push(byteValue);
      masks.push(mask);
      mask = 0;
      byteValue = 0;
    }
  }
  if (val.length % 2 !== 0) {
    values.push(byteValue << 4);
    masks.push(mask << 4);
  }

  if (isMask) {
    return {
      ok: true,
      value: {
        type: "bitPattern",
        pattern: {
          values: new Uint8Array(values),
          masks: new Uint8Array(masks),
        },
        address: addr,
        raw: val,
      },
    };
  } else {
    return {
      ok: true,
      value: {
        type: "number",
        value: value,
        address: addr,
        raw: val,
        comparison: "eq",
      },
    };
  }
}

export function getHexDigitValue(ch: string): number | null {
  if (ch >= "0" && ch <= "9") {
    return ch.charCodeAt(0) - "0".charCodeAt(0);
  }

  const lower = ch.toLowerCase();

  if (lower >= "a" && lower <= "f") {
    return lower.charCodeAt(0) - "a".charCodeAt(0) + 10;
  }

  return null;
}

export function createDecimalNumericLiteral(
  val: string,
  pos: number,
  addr: ValueLiteralAddress,
): ParseResult<ValueExpression> {
  let prefixExp: number | undefined;
  if (val.length >= 2) {
    const last = val[val.length - 1];
    const exp = SI_PREFIX_EXP[last];
    if (exp !== undefined) {
      prefixExp = exp;
      val = val.substring(0, val.length - 1);
    }
  }

  if (val.length === 0) {
    return {
      ok: false,
      error: {
        message: "Decimal number is empty",
        position: pos,
      },
    };
  }

  let value = 0;
  for (let index = 0; index < val.length; index++) {
    const ch = val[index];

    if (ch === "?") {
      return {
        ok: false,
        error: {
          message: "Decimal wildcards are not supported; use binary or hex",
          position: pos + index,
        },
      };
    } else if (ch < "0" || ch > "9") {
      return {
        ok: false,
        error: {
          message: "Decimal number contains invalid value: " + ch,
          position: pos + index,
        },
      };
    } else {
      value = value * 10 + (ch.charCodeAt(0) - "0".charCodeAt(0));
    }
  }

  return {
    ok: true,
    value: {
      type: "number",
      value: value,
      address: addr,
      raw: val,
      comparison: "eq",
      prefixExp,
    },
  };
}

function stripComparison(token: StringToken): {
  op: ComparisonOp;
  token: StringToken;
} {
  const raw = token.value;
  const leading = raw.length - raw.trimStart().length;
  const trimmed = raw.trimStart();
  let op: ComparisonOp = "eq";
  let len = 0;
  if (trimmed.startsWith(">=")) {
    op = "gte";
    len = 2;
  } else if (trimmed.startsWith("<=")) {
    op = "lte";
    len = 2;
  } else if (trimmed.startsWith(">")) {
    op = "gt";
    len = 1;
  } else if (trimmed.startsWith("<")) {
    op = "lt";
    len = 1;
  }
  return {
    op,
    token: { value: trimmed.slice(len), position: token.position + leading + len },
  };
}

export function createLiteral(
  token: StringToken,
): ParseResult<ValueExpression> {
  let lpr: LiteralParseResult = tokenizeLiteral(token);
  if (lpr.token === null) {
    return {
      ok: false,
      error: {
        message: "Missing value",
        position: token.position,
      },
    };
  }
  const { op, token: valueToken } = stripComparison(lpr.token);
  let val = valueToken.value.trim();
  if (val[0] == '"') {
    if (op !== "eq") {
      return {
        ok: false,
        error: {
          message: "Comparison operators require a numeric value",
          position: token.position,
        },
      };
    }
    if (val[val.length - 1] != '"') {
      return {
        ok: false,
        error: {
          message: "Missing closing quote",
          position: token.position + token.value.length,
        },
      };
    }
    return {
      ok: true,
      value: {
        type: "string",
        value: val.substring(1, val.length - 1),
        address: lpr.address,
      },
    };
  }
  const res = createNumericLiteral(valueToken, lpr.address);
  if (res.ok === false) {
    return res;
  }
  if (op !== "eq") {
    if (res.value.type === "number") {
      res.value.comparison = op;
    } else {
      return {
        ok: false,
        error: {
          message: "Comparison operators require a numeric value",
          position: token.position,
        },
      };
    }
  }
  return res;
}

export function createValueExpression(
  operator: string,
  params: ValueExpression[],
): ValueExpression {
  switch (operator) {
    case "and":
      return { type: "and", children: [...params] };
    case "":
      return { type: "and", children: [...params] };
    case "or":
      return { type: "or", children: [...params] };
    case "not":
      if (params.length !== 1) {
        throw new Error("NOT expects exactly one operand");
      }
      return { type: "not", child: params[0] };
    default:
      throw new Error("Unknown value operator: " + operator);
  }
}
