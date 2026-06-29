import { describe, expect, it } from "vitest";
import { compare } from "../../../src/sdk/filter/comparison";

describe("compare", () => {
  it("handles every operator on numbers", () => {
    expect(compare(2, "eq", 2)).toBe(true);
    expect(compare(2, "eq", 3)).toBe(false);
    expect(compare(3, "gt", 2)).toBe(true);
    expect(compare(2, "gt", 2)).toBe(false);
    expect(compare(1, "lt", 2)).toBe(true);
    expect(compare(2, "lt", 2)).toBe(false);
    expect(compare(2, "gte", 2)).toBe(true);
    expect(compare(1, "gte", 2)).toBe(false);
    expect(compare(2, "lte", 2)).toBe(true);
    expect(compare(3, "lte", 2)).toBe(false);
  });

  it("handles bigint values", () => {
    expect(compare(1001n, "gt", 1000n)).toBe(true);
    expect(compare(1000n, "gt", 1000n)).toBe(false);
    expect(compare(1000n, "eq", 1000n)).toBe(true);
    expect(compare(999n, "lte", 1000n)).toBe(true);
  });
});
