import { StringToken } from "./types";

export function tokenize(
  text: string,
  delimiter: string,
  posOffset: number = 0,
): StringToken[] {
  const result: StringToken[] = [];

  let current = "";
  let parenDepth = 0;
  let inQuotes = false;
  let escape = false;
  let pos = posOffset;
  let startPos = pos;
  for (const ch of text) {
    if (escape) {
      current += ch;
      escape = false;
    } else {
      switch (ch) {
        case "\\":
          escape = true;
          break;
        case '"':
          inQuotes = !inQuotes;
          current += ch;
          break;

        case "(":
        case "[":
          if (!inQuotes) {
            parenDepth++;
          }
          current += ch;
          break;

        case ")":
        case "]":
          if (!inQuotes) {
            parenDepth--;
          }
          current += ch;
          break;

        case delimiter:
          if (!inQuotes && parenDepth === 0) {
            if (current.length > 0) {
              result.push({ value: current, position: startPos });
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
      pos++;
    }
  }
  if (current.length > 0) {
    result.push({ value: current, position: startPos });
  }
  return result;
}
