import { describe, expect, it } from "vitest";
import {
  FilterEngine,
  StringToken,
  TermFactory,
  ValueExpression,
  ValueLiteralAddressEverything,
} from "../../../src/sdk/filter/FilterModel";

type Row = {
  channel: number;
  protocol: string;
  payload: number[];
};

const rowTermFactory: TermFactory<Row> = {
  createTerm(category: StringToken, parameter: ValueExpression) {
    switch (category.value) {
      case "channel":
        if (parameter.type === "number") {
          const v = parameter.value;
          return (itm: Row) => itm.channel === v;
        }
        break;
      case "protocol":
        if (parameter.type === "string") {
          const v = parameter.value;
          return (itm: Row) => itm.protocol === v;
        }
        break;
      case "payload":
        if (parameter.type === "number") {
          const v = parameter.value;
          const addr = parameter.address;
          const idx =
            addr === ValueLiteralAddressEverything ? 0 : addr.address[0];
          return (itm: Row) => itm.payload[idx] === v;
        }
        if (parameter.type === "bitPattern") {
          const pat = parameter.pattern;
          const addr = parameter.address;
          const idx =
            addr === ValueLiteralAddressEverything ? 0 : addr.address[0];
          return (itm: Row) =>
            (itm.payload[idx] & pat.masks[0]) === pat.values[0];
        }
        break;
    }
    return (_itm: Row) => false;
  },
};

function makeEngine(): FilterEngine<Row> {
  return new FilterEngine<Row>(rowTermFactory);
}

// Numeric matches use hex literals (h..) because the decimal parser is currently
// broken (refactor plan §5 H3); this keeps the net green against today's code.
const rows: Record<string, Row> = {
  uart1: { channel: 1, protocol: "UART", payload: [0x55, 0x10, 0, 0] },
  uart2: { channel: 2, protocol: "UART", payload: [0xaa, 0x20, 0, 0] },
  i2c1: { channel: 1, protocol: "I2C", payload: [0x0f, 0x30, 0, 0] },
};

describe("FilterEngine (black-box)", () => {
  it("matches a single number predicate", () => {
    const engine = makeEngine();
    const res = engine.parse("channel:h1");

    expect(res?.ok).toBe(true);
    expect(engine.isMatching(rows.uart1)).toBe(true);
    expect(engine.isMatching(rows.i2c1)).toBe(true);
    expect(engine.isMatching(rows.uart2)).toBe(false);
  });

  it("matches a single string predicate", () => {
    const engine = makeEngine();
    engine.parse('protocol:"UART"');

    expect(engine.isMatching(rows.uart1)).toBe(true);
    expect(engine.isMatching(rows.i2c1)).toBe(false);
  });

  it("requires all terms with implicit AND", () => {
    const engine = makeEngine();
    engine.parse('channel:h1 protocol:"UART"');

    expect(engine.isMatching(rows.uart1)).toBe(true);
    expect(engine.isMatching(rows.i2c1)).toBe(false);
    expect(engine.isMatching(rows.uart2)).toBe(false);
  });

  it("requires all terms with explicit AND", () => {
    const engine = makeEngine();
    engine.parse('(channel:h1 AND protocol:"UART")');

    expect(engine.isMatching(rows.uart1)).toBe(true);
    expect(engine.isMatching(rows.i2c1)).toBe(false);
  });

  it("matches either term with OR", () => {
    const engine = makeEngine();
    engine.parse("(channel:h1 OR channel:h2)");

    expect(engine.isMatching(rows.uart1)).toBe(true);
    expect(engine.isMatching(rows.uart2)).toBe(true);
    expect(
      engine.isMatching({ channel: 3, protocol: "UART", payload: [] }),
    ).toBe(false);
  });

  it("matches a payload byte at an explicit address", () => {
    const engine = makeEngine();
    engine.parse("payload:[1]h10");

    expect(engine.isMatching(rows.uart1)).toBe(true);
    expect(engine.isMatching(rows.uart2)).toBe(false);
  });

  it("matches a payload bit-pattern", () => {
    const engine = makeEngine();
    // 0x0f & 0xf0 -> high nibble must be zero
    engine.parse("payload:h0?");

    expect(engine.isMatching(rows.i2c1)).toBe(true);
    expect(engine.isMatching(rows.uart1)).toBe(false);
  });

  it("reports an error for a predicate without a colon", () => {
    const engine = makeEngine();
    const res = engine.parse("channelfoo");

    expect(res?.ok).toBe(false);
    if (res && res.ok === false) {
      expect(res.error.message).toContain("Failed to tokenize token");
    }
  });

  it("matches everything before any successful parse", () => {
    const engine = makeEngine();

    expect(engine.isMatching(rows.uart1)).toBe(true);
  });

  it("matches everything after a failed parse (predicate untouched)", () => {
    const engine = makeEngine();
    engine.parse("channelfoo");

    expect(engine.isMatching(rows.uart1)).toBe(true);
  });

  it("rejects all rows for an unknown category", () => {
    const engine = makeEngine();
    engine.parse("missing:h1");

    expect(engine.isMatching(rows.uart1)).toBe(false);
  });

  it("clearing the filter with an empty string returns ok and matches everything", () => {
    const engine = makeEngine();
    engine.parse("channel:h1");
    const res = engine.parse("");

    expect(res?.ok).toBe(true);
    expect(engine.isMatching(rows.uart1)).toBe(true);
    expect(engine.isMatching(rows.uart2)).toBe(true);
  });

  it("matches a decimal number predicate", () => {
    const engine = makeEngine();
    engine.parse("channel:1");

    expect(engine.isMatching(rows.uart1)).toBe(true);
    expect(engine.isMatching(rows.i2c1)).toBe(true);
    expect(engine.isMatching(rows.uart2)).toBe(false);
  });
});
