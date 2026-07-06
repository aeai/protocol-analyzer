import { describe, expect, it } from "vitest";
import { formatTimestamp } from "../../src/sdk/timeFormat";

describe("formatTimestamp", () => {
  it("renders ns as a whole number", () => {
    expect(formatTimestamp(1_234_567n, "ns")).toBe("1234567 ns");
  });

  it("renders µs with three decimals", () => {
    expect(formatTimestamp(1_234_567n, "us")).toBe("1234.567 µs");
  });

  it("rounds ms to three decimals", () => {
    expect(formatTimestamp(1_234_567n, "ms")).toBe("1.235 ms");
  });

  it("rounds s to three decimals", () => {
    expect(formatTimestamp(1_234_567n, "s")).toBe("0.001 s");
  });

  it("rounds half up", () => {
    expect(formatTimestamp(1_234_500n, "ms")).toBe("1.235 ms");
  });

  it("carries rounding into the whole part", () => {
    expect(formatTimestamp(1_999_500n, "ms")).toBe("2.000 ms");
  });

  it("pads fractional zeros", () => {
    expect(formatTimestamp(1_000_000n, "ms")).toBe("1.000 ms");
  });

  it("auto picks the largest unit with a whole part", () => {
    expect(formatTimestamp(500n, "auto")).toBe("500 ns");
    expect(formatTimestamp(5_000n, "auto")).toBe("5.000 µs");
    expect(formatTimestamp(5_000_000n, "auto")).toBe("5.000 ms");
    expect(formatTimestamp(5_000_000_000n, "auto")).toBe("5.000 s");
  });

  it("handles zero", () => {
    expect(formatTimestamp(0n, "auto")).toBe("0 ns");
  });
});
