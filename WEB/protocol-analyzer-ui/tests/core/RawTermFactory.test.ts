import { describe, expect, it } from "vitest";
import { RawTermFactory } from "../../src/core/plugins/RawTermFactory";
import { AnalyzerPacket, ProtocolType } from "../../src/sdk";
import {
  ComparisonOp,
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
  comparison: ComparisonOp = "eq",
): ValueExpression {
  return { type: "number", value, raw: String(value), address, comparison };
}

function stringExpr(
  value: string,
  address: ValueLiteralAddress = ValueLiteralAddressEverything,
): ValueExpression {
  return { type: "string", value, address };
}

function packet(
  payload: number[],
  fields: Partial<
    Pick<AnalyzerPacket, "idx" | "time" | "channel" | "indexList" | "protocol">
  > = {},
): AnalyzerPacket {
  return {
    idx: fields.idx ?? 0,
    time: fields.time ?? 0n,
    channel: fields.channel ?? 0,
    indexList: fields.indexList ?? [],
    style: "",
    protocol: fields.protocol ?? ProtocolType.RAW,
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

describe("RawTermFactory comparison operators", () => {
  const ch = (n: number) => packet([], { channel: n });

  it("channel:>2 matches channels greater than 2", () => {
    const pred = RawTermFactory.createTerm(
      cat("channel"),
      numberExpr(2, ValueLiteralAddressEverything, "gt"),
    );
    expect(pred(ch(3))).toBe(true);
    expect(pred(ch(2))).toBe(false);
    expect(pred(ch(1))).toBe(false);
  });

  it("channel:<=2 matches channels up to 2", () => {
    const pred = RawTermFactory.createTerm(
      cat("channel"),
      numberExpr(2, ValueLiteralAddressEverything, "lte"),
    );
    expect(pred(ch(1))).toBe(true);
    expect(pred(ch(2))).toBe(true);
    expect(pred(ch(3))).toBe(false);
  });

  it("compares a payload byte", () => {
    const pred = RawTermFactory.createTerm(
      cat("payload"),
      numberExpr(0x80, { address: [0] }, "gte"),
    );
    expect(pred(packet([0x80, 0, 0, 0]))).toBe(true);
    expect(pred(packet([0xff, 0, 0, 0]))).toBe(true);
    expect(pred(packet([0x7f, 0, 0, 0]))).toBe(false);
  });

  it("compares a multi-byte payload value big-endian", () => {
    const pred = RawTermFactory.createTerm(
      cat("payload"),
      numberExpr(0x0100, { address: [0, 1] }, "gt"),
    );
    // bytes [0:1] big-endian: 0x0101 > 0x0100 true, 0x0100 not > itself
    expect(pred(packet([0x01, 0x01, 0, 0]))).toBe(true);
    expect(pred(packet([0x01, 0x00, 0, 0]))).toBe(false);
    expect(pred(packet([0x00, 0xff, 0, 0]))).toBe(false);
  });

  it("compares the bigint time field via BigInt conversion", () => {
    const pred = RawTermFactory.createTerm(
      cat("time"),
      numberExpr(1000, ValueLiteralAddressEverything, "gt"),
    );
    expect(pred(packet([], { time: 1001n }))).toBe(true);
    expect(pred(packet([], { time: 1000n }))).toBe(false);
    expect(pred(packet([], { time: 999n }))).toBe(false);
  });

  it("compares the idx field", () => {
    const pred = RawTermFactory.createTerm(
      cat("idx"),
      numberExpr(5, ValueLiteralAddressEverything, "lte"),
    );
    expect(pred(packet([], { idx: 4 }))).toBe(true);
    expect(pred(packet([], { idx: 5 }))).toBe(true);
    expect(pred(packet([], { idx: 6 }))).toBe(false);
  });
});

describe("RawTermFactory payload any-match (no address)", () => {
  it("matches when any byte equals the value", () => {
    const pred = RawTermFactory.createTerm(cat("payload"), numberExpr(0x55));
    expect(pred(packet([0x01, 0x55, 0x02, 0x03]))).toBe(true);
    expect(pred(packet([0x01, 0x02, 0x03, 0x04]))).toBe(false);
  });
});

describe("RawTermFactory indexList", () => {
  it("matches when any index satisfies the comparison", () => {
    const pred = RawTermFactory.createTerm(
      cat("indexList"),
      numberExpr(100, ValueLiteralAddressEverything, "gt"),
    );
    expect(pred(packet([], { indexList: [10, 20, 101] }))).toBe(true);
    expect(pred(packet([], { indexList: [10, 20] }))).toBe(false);
  });

  it("targets a single element by address", () => {
    const pred = RawTermFactory.createTerm(
      cat("indexList"),
      numberExpr(42, { address: [1] }),
    );
    expect(pred(packet([], { indexList: [0, 42] }))).toBe(true);
    expect(pred(packet([], { indexList: [42, 0] }))).toBe(false);
  });
});

describe("RawTermFactory protocol glob", () => {
  it("matches the protocol name case-insensitively with wildcards", () => {
    const pred = RawTermFactory.createTerm(cat("protocol"), stringExpr("ua*"));
    expect(pred(packet([], { protocol: ProtocolType.UART }))).toBe(true);
    expect(pred(packet([], { protocol: ProtocolType.I2C }))).toBe(false);
  });
});
