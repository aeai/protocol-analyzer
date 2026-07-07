import { describe, expect, it } from "vitest";
import { UartTermFactory } from "../../../../src/core/plugins/uart/UartTermFactory";
import { UartLinePacket } from "../../../../src/core/plugins/uart/UartData";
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

function stringExpr(
  value: string,
  address: ValueLiteralAddress = ValueLiteralAddressEverything,
): ValueExpression {
  return { type: "string", value, address };
}

function line(fields: Partial<UartLinePacket> = {}): UartLinePacket {
  return {
    idx: fields.idx ?? 0,
    indexList: fields.indexList ?? [],
    time: fields.time ?? 0n,
    style: fields.style ?? "",
    receive: fields.receive ?? true,
    payload: fields.payload ?? "",
  };
}

describe("UartTermFactory direction", () => {
  it("matches rx/tx via glob, case-insensitively", () => {
    const rx = UartTermFactory.createTerm(cat("direction"), stringExpr("RX"));
    expect(rx(line({ receive: true }))).toBe(true);
    expect(rx(line({ receive: false }))).toBe(false);

    const anyDir = UartTermFactory.createTerm(cat("direction"), stringExpr("*x"));
    expect(anyDir(line({ receive: true }))).toBe(true);
    expect(anyDir(line({ receive: false }))).toBe(true);
  });
});

describe("UartTermFactory text", () => {
  it("globs the whole payload (case-sensitive)", () => {
    const pred = UartTermFactory.createTerm(cat("text"), stringExpr("He*!"));
    expect(pred(line({ payload: "Hello Uart 0042!" }))).toBe(true);
    expect(pred(line({ payload: "Goodbye" }))).toBe(false);
    expect(pred(line({ payload: "hello" }))).toBe(false);
  });

  it("globs a character range via address", () => {
    // text[0:1]:"He" -> first two chars
    const pred = UartTermFactory.createTerm(
      cat("text"),
      stringExpr("He", { address: [0, 1] }),
    );
    expect(pred(line({ payload: "Hello" }))).toBe(true);
    expect(pred(line({ payload: "Yellow" }))).toBe(false);
  });
});

describe("UartTermFactory numeric + indexList", () => {
  it("compares idx", () => {
    const pred = UartTermFactory.createTerm(
      cat("idx"),
      numberExpr(5, ValueLiteralAddressEverything, "gte"),
    );
    expect(pred(line({ idx: 5 }))).toBe(true);
    expect(pred(line({ idx: 4 }))).toBe(false);
  });

  it("matches indexList when any element matches", () => {
    const pred = UartTermFactory.createTerm(cat("indexList"), numberExpr(42));
    expect(pred(line({ indexList: [10, 42, 7] }))).toBe(true);
    expect(pred(line({ indexList: [10, 7] }))).toBe(false);
  });
});
