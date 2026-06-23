import { describe, expect, it } from "vitest";
import {
  computeInsertX,
  moveItem,
} from "../../../../src/core/components/scrollTable/utils";

describe("moveItem", () => {
  it("moves an item forward", () => {
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual([
      "b",
      "c",
      "a",
      "d",
    ]);
  });

  it("moves an item backward", () => {
    expect(moveItem(["a", "b", "c", "d"], 3, 1)).toEqual([
      "a",
      "d",
      "b",
      "c",
    ]);
  });

  it("moves to the head and to the tail", () => {
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
  });

  it("is a no-op when from === to", () => {
    expect(moveItem(["a", "b", "c"], 1, 1)).toEqual(["a", "b", "c"]);
  });

  it("does not mutate the input array", () => {
    const input = ["a", "b", "c"];
    moveItem(input, 0, 2);
    expect(input).toEqual(["a", "b", "c"]);
  });
});

describe("computeInsertX", () => {
  const headerRect = { left: 100 } as DOMRect;
  const cellRect = { left: 200, right: 260, width: 60 } as DOMRect;

  it("returns the cell's left edge (header-relative) when in the left half", () => {
    // cursor at 220 < midpoint (200 + 30 = 230)
    expect(computeInsertX(headerRect, cellRect, 220)).toBe(100);
  });

  it("returns the cell's right edge (header-relative) when in the right half", () => {
    // cursor at 240 > midpoint 230
    expect(computeInsertX(headerRect, cellRect, 240)).toBe(160);
  });

  it("treats the exact midpoint as the left half (not after)", () => {
    expect(computeInsertX(headerRect, cellRect, 230)).toBe(100);
  });
});
