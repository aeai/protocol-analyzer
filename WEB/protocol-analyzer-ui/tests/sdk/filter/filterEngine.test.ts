import { describe, expect, it } from "vitest";
import {
  compare,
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
          const cmp = parameter.comparison;
          return (itm: Row) => compare(itm.channel, cmp, v);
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
          const cmp = parameter.comparison;
          const addr = parameter.address;
          const idx =
            addr === ValueLiteralAddressEverything ? 0 : addr.address[0];
          return (itm: Row) => compare(itm.payload[idx], cmp, v);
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

  it("treats a space as a shorthand for AND", () => {
    // 'protocol:I2C payload:hFF' must mean 'protocol:I2C and payload:hFF'.
    const implicitEngine = makeEngine();
    implicitEngine.parse('protocol:"I2C" payload:h0F');

    const explicitEngine = makeEngine();
    explicitEngine.parse('protocol:"I2C" and payload:h0F');

    for (const key of Object.keys(rows)) {
      expect(implicitEngine.isMatching(rows[key])).toBe(
        explicitEngine.isMatching(rows[key]),
      );
    }

    // I2C row whose payload[0] is 0x0F matches; non-I2C and wrong-payload do not.
    expect(implicitEngine.isMatching(rows.i2c1)).toBe(true);
    expect(implicitEngine.isMatching(rows.uart1)).toBe(false);
    expect(
      implicitEngine.isMatching({
        channel: 9,
        protocol: "I2C",
        payload: [0x00, 0, 0, 0],
      }),
    ).toBe(false);
  });

  it("binds AND tighter than OR when matching", () => {
    // or(channel==1, and(channel==2, protocol==UART))
    const engine = makeEngine();
    engine.parse('(channel:h1 or channel:h2 and protocol:"UART")');

    expect(engine.isMatching(rows.uart1)).toBe(true); // channel 1
    expect(engine.isMatching(rows.i2c1)).toBe(true); // channel 1 alone (would fail under left-assoc)
    expect(engine.isMatching(rows.uart2)).toBe(true); // channel 2 AND UART
    expect(
      engine.isMatching({ channel: 2, protocol: "I2C", payload: [] }),
    ).toBe(false); // channel 2 but not UART, and not channel 1
  });

  it("filters with a comparison operator", () => {
    const engine = makeEngine();
    engine.parse("channel:>h1");

    expect(engine.isMatching(rows.uart1)).toBe(false); // channel 1
    expect(engine.isMatching(rows.uart2)).toBe(true); // channel 2
  });

  it("supports a range via composed comparisons", () => {
    const engine = makeEngine();
    // payload[0] in [0x10, 0x60]
    engine.parse("payload:(>=h10 and <=h60)");

    expect(engine.isMatching(rows.uart1)).toBe(true); // 0x55
    expect(engine.isMatching(rows.i2c1)).toBe(false); // 0x0f below range
    expect(engine.isMatching(rows.uart2)).toBe(false); // 0xaa above range
  });
});
