import { describe, expect, it } from "vitest";
import { RawTermFactory } from "../../src/core/plugins/RawTermFactory";
import { AnalyzerPacket, ProtocolType } from "../../src/sdk";
import {
  StringToken,
  ValueExpression,
  ValueLiteralAddress,
  ValueLiteralAddressEverything,
} from "../../src/sdk/filter/FilterModel";

function cat(value: string): StringToken {
  return { value, position: 0 };
}

function numberExpr(
  value: number,
  address: ValueLiteralAddress = ValueLiteralAddressEverything,
): ValueExpression {
  return { type: "number", value, raw: String(value), address };
}

function packet(payload: number[]): AnalyzerPacket {
  return {
    idx: 0n,
    time: 0n,
    channel: 0,
    protocol: ProtocolType.RAW,
    payload: new Uint8Array(payload),
  };
}

describe("RawTermFactory multi-byte number payload", () => {
  it("matches a two-byte range big-endian (first byte = most significant)", () => {
    // payload:[2:3]h017C -> byte2 = 0x01, byte3 = 0x7C
    const pred = RawTermFactory.createTerm(
      cat("payload"),
      numberExpr(0x017c, { address: [2, 3] }),
    );

    expect(pred(packet([0x00, 0x00, 0x01, 0x7c]))).toBe(true);
    expect(pred(packet([0x00, 0x00, 0x7c, 0x01]))).toBe(false);
    expect(pred(packet([0x00, 0x00, 0x01, 0x00]))).toBe(false);
  });

  it("treats a short value as having leading zero bytes", () => {
    // payload:[2:3]h7C -> value 0x007C -> byte2 = 0x00, byte3 = 0x7C
    const pred = RawTermFactory.createTerm(
      cat("payload"),
      numberExpr(0x7c, { address: [2, 3] }),
    );

    expect(pred(packet([0x00, 0x00, 0x00, 0x7c]))).toBe(true);
    expect(pred(packet([0x00, 0x00, 0x01, 0x7c]))).toBe(false);
  });

  it("matches a three-byte range", () => {
    const pred = RawTermFactory.createTerm(
      cat("payload"),
      numberExpr(0x010203, { address: [0, 2] }),
    );

    expect(pred(packet([0x01, 0x02, 0x03, 0xff]))).toBe(true);
    expect(pred(packet([0x03, 0x02, 0x01, 0xff]))).toBe(false);
  });

  it("rejects a value that does not fit in the addressed range", () => {
    // 0x12345 needs three bytes but the range is two
    const pred = RawTermFactory.createTerm(
      cat("payload"),
      numberExpr(0x12345, { address: [2, 3] }),
    );

    expect(pred(packet([0x00, 0x00, 0x23, 0x45]))).toBe(false);
    expect(pred(packet([0x00, 0x01, 0x23, 0x45]))).toBe(false);
  });

  it("still matches a single-index number", () => {
    const pred = RawTermFactory.createTerm(
      cat("payload"),
      numberExpr(0x7c, { address: [3] }),
    );

    expect(pred(packet([0x00, 0x00, 0x00, 0x7c]))).toBe(true);
    expect(pred(packet([0x7c, 0x00, 0x00, 0x00]))).toBe(false);
  });
});
