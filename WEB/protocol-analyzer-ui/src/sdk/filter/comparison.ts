import { ComparisonOp } from "./types";

export function compare<T extends number | bigint | string>(
  actual: T,
  op: ComparisonOp,
  expected: T,
): boolean {
  const a = actual as unknown as number;
  const b = expected as unknown as number;
  switch (op) {
    case "eq":
      return actual === expected;
    case "gt":
      return a > b;
    case "lt":
      return a < b;
    case "gte":
      return a >= b;
    case "lte":
      return a <= b;
  }
}
