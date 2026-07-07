import { describe, expect, it } from "vitest";
import { I2cTermFactory } from "../../../../src/core/plugins/i2c/I2cTermFactory";
import {
  I2cByte,
  I2cMessagePacket,
} from "../../../../src/core/plugins/i2c/I2cInterperter";
import {
  ComparisonOp,
  StringToken,
  ValueExpression,
  ValueLiteralAddress,
  ValueLiteralAddressEverything,
} from "../../../../src/sdk/filter/FilterModel";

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

function stringExpr(value: string): ValueExpression {
  return { type: "string", value, address: ValueLiteralAddressEverything };
}

function bitPatternExpr(value: number, mask: number): ValueExpression {
  return {
    type: "bitPattern",
    pattern: {
      values: new Uint8Array([value]),
      masks: new Uint8Array([mask]),
    },
    raw: "",
    address: ValueLiteralAddressEverything,
  };
}

function bytes(...data: number[]): I2cByte[] {
  return data.map((d) => ({ data: d, ack: "ack" as const }));
}

function msg(fields: Partial<I2cMessagePacket> = {}): I2cMessagePacket {
  return {
    idx: fields.idx ?? 0,
    indexList: fields.indexList ?? [],
    time: fields.time ?? 0n,
    read: fields.read ?? false,
    style: fields.style ?? "",
    address: fields.address ?? 0,
    addressAckState: fields.addressAckState ?? "ack",
    status: fields.status ?? "ok",
    marginal: fields.marginal ?? false,
    flags: fields.flags ?? 0,
    payload: fields.payload ?? [],
  };
}

describe("I2cTermFactory string terms (glob, case-insensitive)", () => {
  it("direction read/write", () => {
    const pred = I2cTermFactory.createTerm(cat("direction"), stringExpr("READ"));
    expect(pred(msg({ read: true }))).toBe(true);
    expect(pred(msg({ read: false }))).toBe(false);
  });

  it("status glob", () => {
    const pred = I2cTermFactory.createTerm(cat("status"), stringExpr("brk-*"));
    expect(pred(msg({ status: "brk-stop" }))).toBe(true);
    expect(pred(msg({ status: "ok" }))).toBe(false);
  });

  it("addressAck", () => {
    const pred = I2cTermFactory.createTerm(cat("addressAck"), stringExpr("nack"));
    expect(pred(msg({ addressAckState: "nack" }))).toBe(true);
    expect(pred(msg({ addressAckState: "ack" }))).toBe(false);
  });

  it("marginal", () => {
    const pred = I2cTermFactory.createTerm(cat("marginal"), stringExpr("true"));
    expect(pred(msg({ marginal: true }))).toBe(true);
    expect(pred(msg({ marginal: false }))).toBe(false);
  });
});

describe("I2cTermFactory numeric terms", () => {
  it("address compare", () => {
    const pred = I2cTermFactory.createTerm(cat("address"), numberExpr(0x50));
    expect(pred(msg({ address: 0x50 }))).toBe(true);
    expect(pred(msg({ address: 0x51 }))).toBe(false);
  });

  it("indexList any-match", () => {
    const pred = I2cTermFactory.createTerm(
      cat("indexList"),
      numberExpr(100, ValueLiteralAddressEverything, "gt"),
    );
    expect(pred(msg({ indexList: [10, 20, 101] }))).toBe(true);
    expect(pred(msg({ indexList: [10, 20] }))).toBe(false);
  });
});

describe("I2cTermFactory payload", () => {
  it("any byte matches with no address", () => {
    const pred = I2cTermFactory.createTerm(cat("payload"), numberExpr(0x55));
    expect(pred(msg({ payload: bytes(0x01, 0x55, 0x02) }))).toBe(true);
    expect(pred(msg({ payload: bytes(0x01, 0x02) }))).toBe(false);
  });

  it("targets a single byte by address", () => {
    const pred = I2cTermFactory.createTerm(
      cat("payload"),
      numberExpr(0x55, { address: [1] }),
    );
    expect(pred(msg({ payload: bytes(0x00, 0x55) }))).toBe(true);
    expect(pred(msg({ payload: bytes(0x55, 0x00) }))).toBe(false);
  });

  it("combines a byte range big-endian, beyond the old 4-byte cap", () => {
    const pred = I2cTermFactory.createTerm(
      cat("payload"),
      numberExpr(0x0607, { address: [5, 6] }),
    );
    expect(
      pred(msg({ payload: bytes(0, 1, 2, 3, 4, 0x06, 0x07) })),
    ).toBe(true);
    expect(
      pred(msg({ payload: bytes(0, 1, 2, 3, 4, 0x07, 0x06) })),
    ).toBe(false);
  });
});

describe("I2cTermFactory flags", () => {
  it("matches the exact flag byte", () => {
    const pred = I2cTermFactory.createTerm(cat("flags"), numberExpr(0xe0));
    expect(pred(msg({ flags: 0xe0 }))).toBe(true);
    expect(pred(msg({ flags: 0xa0 }))).toBe(false);
  });

  it("matches a masked flag bit with a bit pattern", () => {
    // bit 7 set, remaining bits are don't-care
    const pred = I2cTermFactory.createTerm(
      cat("flags"),
      bitPatternExpr(0x80, 0x80),
    );
    expect(pred(msg({ flags: 0x81 }))).toBe(true);
    expect(pred(msg({ flags: 0x7f }))).toBe(false);
  });
});
