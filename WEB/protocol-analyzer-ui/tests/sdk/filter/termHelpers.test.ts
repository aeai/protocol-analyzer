import { describe, expect, it } from "vitest";
import { numericTerm } from "../../../src/sdk/filter/termHelpers";
import { createLiteral } from "../../../src/sdk/filter/valueExpression";
import { StringToken, ValueExpression } from "../../../src/sdk/filter/types";

function parse(input: string): ValueExpression {
  const tok: StringToken = { value: input, position: 0 };
  const res = createLiteral(tok);
  if (res.ok === false) throw new Error(res.error.message);
  return res.value;
}

type TimeRow = { time: bigint };

function timeTerm(input: string): (row: TimeRow) => boolean {
  return numericTerm<TimeRow>(parse(input), (r) => r.time, -9);
}

describe("numericTerm with a nanosecond native prefix", () => {
  it("treats a bare number as nanoseconds (backward compatible)", () => {
    const pred = timeTerm(">1000");
    expect(pred({ time: 1001n })).toBe(true);
    expect(pred({ time: 999n })).toBe(false);
  });

  it("treats an explicit nano prefix the same as bare", () => {
    const pred = timeTerm("<100n");
    expect(pred({ time: 99n })).toBe(true);
    expect(pred({ time: 100n })).toBe(false);
  });

  it("scales micro to nanoseconds", () => {
    const pred = timeTerm("<100u");
    expect(pred({ time: 99_999n })).toBe(true);
    expect(pred({ time: 100_000n })).toBe(false);
  });

  it("scales milli to nanoseconds", () => {
    const pred = timeTerm("<100m");
    expect(pred({ time: 99_999_999n })).toBe(true);
    expect(pred({ time: 100_000_000n })).toBe(false);
  });

  it("scales an up prefix to whole seconds' worth of nanoseconds", () => {
    const pred = timeTerm(">1000m");
    expect(pred({ time: 1_000_000_001n })).toBe(true);
    expect(pred({ time: 1_000_000_000n })).toBe(false);
  });

  it("matches an exact scaled value", () => {
    const pred = timeTerm("5m");
    expect(pred({ time: 5_000_000n })).toBe(true);
    expect(pred({ time: 5_000_001n })).toBe(false);
  });
});

describe("numericTerm on a plain numeric field", () => {
  type Row = { n: number };
  const term = (input: string): ((r: Row) => boolean) =>
    numericTerm<Row>(parse(input), (r) => r.n);

  it("uses the value as-is with no prefix", () => {
    expect(term(">100")({ n: 101 })).toBe(true);
    expect(term(">100")({ n: 100 })).toBe(false);
  });

  it("scales a kilo prefix up", () => {
    expect(term(">=1k")({ n: 1000 })).toBe(true);
    expect(term(">=1k")({ n: 999 })).toBe(false);
  });
});
