import { describe, expect, it } from "vitest";
import {
  createHexNumericLiteral,
  createLiteral,
  createNumericLiteral,
  createValueExpression,
  getHexDigitValue,
  parseLiteralAddress,
  parseValueExpression,
  tokenizeLiteral,
} from "../../../src/sdk/filter/valueExpression";
import {
  StringToken,
  ValueLiteralAddressEverything,
} from "../../../src/sdk/filter/types";

const everywhere = ValueLiteralAddressEverything;

function tok(value: string, position = 0): StringToken {
  return { value, position };
}

describe("parseLiteralAddress", () => {
  it("parses a single index", () => {
    expect(parseLiteralAddress("[0]", 0)).toEqual({
      ok: true,
      value: { address: [0] },
    });
  });

  it("parses a colon-separated range", () => {
    expect(parseLiteralAddress("[0:1:2]", 0)).toEqual({
      ok: true,
      value: { address: [0, 1, 2] },
    });
  });

  it("parses multi-digit indices", () => {
    expect(parseLiteralAddress("[12:34]", 0)).toEqual({
      ok: true,
      value: { address: [12, 34] },
    });
  });

  it("rejects a string without brackets", () => {
    const res = parseLiteralAddress("0]", 0);
    expect(res.ok).toBe(false);
    if (res.ok === false) expect(res.error.message).toBe("Invalid address format.");
  });

  it("rejects a missing leading number", () => {
    const res = parseLiteralAddress("[:1]", 0);
    expect(res.ok).toBe(false);
    if (res.ok === false) {
      expect(res.error.message).toBe("Missing number in address.");
      expect(res.error.position).toBe(1);
    }
  });

  it("rejects a missing trailing number", () => {
    const res = parseLiteralAddress("[0:]", 0);
    expect(res.ok).toBe(false);
    if (res.ok === false)
      expect(res.error.message).toBe("Missing trailing number in address.");
  });

  it("rejects an invalid character", () => {
    const res = parseLiteralAddress("[0a]", 0);
    expect(res.ok).toBe(false);
    if (res.ok === false) {
      expect(res.error.message).toBe("Invalid character in address: a");
      expect(res.error.position).toBe(2);
    }
  });
});

describe("tokenizeLiteral", () => {
  it("returns the whole value with the Everything address when unaddressed", () => {
    const res = tokenizeLiteral(tok("55"));
    expect(res.address).toBe(everywhere);
    expect(res.token).toEqual({ value: "55", position: 0 });
  });

  it("splits an address prefix from the value", () => {
    const res = tokenizeLiteral(tok("[1]55"));
    expect(res.address).toEqual({ address: [1] });
    expect(res.token).toEqual({ value: "55", position: 3 });
  });

  it("leaves a null token for an address-only literal", () => {
    const res = tokenizeLiteral(tok("[0:1]"));
    expect(res.address).toEqual({ address: [0, 1] });
    expect(res.token).toBeNull();
  });

  it("returns a null token and Everything address for empty input", () => {
    const res = tokenizeLiteral(tok(""));
    expect(res.address).toBe(everywhere);
    expect(res.token).toBeNull();
  });
});

describe("getHexDigitValue", () => {
  it("maps decimal digits", () => {
    expect(getHexDigitValue("0")).toBe(0);
    expect(getHexDigitValue("9")).toBe(9);
  });

  it("maps lower- and upper-case hex letters", () => {
    expect(getHexDigitValue("a")).toBe(10);
    expect(getHexDigitValue("f")).toBe(15);
    expect(getHexDigitValue("A")).toBe(10);
    expect(getHexDigitValue("F")).toBe(15);
  });

  it("returns null for non-hex characters", () => {
    expect(getHexDigitValue("g")).toBeNull();
    expect(getHexDigitValue(":")).toBeNull();
  });
});

describe("createNumericLiteral", () => {
  it("parses a binary number", () => {
    const res = createNumericLiteral(tok("b1010"), everywhere);
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "number")
      expect(res.value.value).toBe(0b1010);
  });

  it("parses a hex number", () => {
    const res = createNumericLiteral(tok("hff"), everywhere);
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "number")
      expect(res.value.value).toBe(0xff);
  });

  it("rejects an empty binary number", () => {
    const res = createNumericLiteral(tok("b"), everywhere);
    expect(res.ok).toBe(false);
    if (res.ok === false) expect(res.error.message).toBe("Binary number is empty");
  });

  it("rejects an invalid binary digit", () => {
    const res = createNumericLiteral(tok("b12"), everywhere);
    expect(res.ok).toBe(false);
    if (res.ok === false) {
      expect(res.error.message).toBe("Binary number contains invalid value: 2");
      expect(res.error.position).toBe(1);
    }
  });

  it("rejects an empty hex number", () => {
    const res = createNumericLiteral(tok("h"), everywhere);
    expect(res.ok).toBe(false);
    if (res.ok === false) expect(res.error.message).toBe("Hexadecimal number is empty");
  });

  it("rejects an invalid hex digit", () => {
    const res = createNumericLiteral(tok("h1g"), everywhere);
    expect(res.ok).toBe(false);
    if (res.ok === false)
      expect(res.error.message).toBe(
        "Hexadecimal number contains invalid value: g",
      );
  });

  it("rejects an invalid decimal digit", () => {
    const res = createNumericLiteral(tok("1a"), everywhere);
    expect(res.ok).toBe(false);
    if (res.ok === false)
      expect(res.error.message).toBe("Decimal number contains invalid value: a");
  });

  it("rejects an empty decimal number", () => {
    const res = createNumericLiteral(tok(""), everywhere);
    expect(res.ok).toBe(false);
    if (res.ok === false) expect(res.error.message).toBe("Decimal number is empty");
  });
});

describe("decimal SI prefixes", () => {
  it("captures a lowercase milli prefix and keeps the base value", () => {
    const res = createNumericLiteral(tok("100m"), everywhere);
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "number") {
      expect(res.value.value).toBe(100);
      expect(res.value.prefixExp).toBe(-3);
    } else {
      throw new Error("expected a number leaf");
    }
  });

  it("distinguishes case: m is milli, M is mega", () => {
    const milli = createNumericLiteral(tok("5m"), everywhere);
    const mega = createNumericLiteral(tok("5M"), everywhere);
    if (milli.ok && milli.value.type === "number")
      expect(milli.value.prefixExp).toBe(-3);
    if (mega.ok && mega.value.type === "number")
      expect(mega.value.prefixExp).toBe(6);
  });

  it("supports the full range including nano and peta", () => {
    const nano = createNumericLiteral(tok("100n"), everywhere);
    const peta = createNumericLiteral(tok("2P"), everywhere);
    if (nano.ok && nano.value.type === "number")
      expect(nano.value.prefixExp).toBe(-9);
    if (peta.ok && peta.value.type === "number")
      expect(peta.value.prefixExp).toBe(15);
  });

  it("accepts the micro sign as an alias for u", () => {
    const res = createNumericLiteral(tok("7µ"), everywhere);
    if (res.ok && res.value.type === "number")
      expect(res.value.prefixExp).toBe(-6);
  });

  it("leaves prefixExp undefined when no prefix is present", () => {
    const res = createNumericLiteral(tok("100"), everywhere);
    if (res.ok && res.value.type === "number")
      expect(res.value.prefixExp).toBeUndefined();
  });

  it("carries the prefix through a comparison operator", () => {
    const res = createLiteral(tok("<100m"));
    if (res.ok && res.value.type === "number") {
      expect(res.value.comparison).toBe("lt");
      expect(res.value.value).toBe(100);
      expect(res.value.prefixExp).toBe(-3);
    } else {
      throw new Error("expected a number leaf");
    }
  });

  it("does not strip prefix-looking trailing hex digits", () => {
    const res = createNumericLiteral(tok("hff"), everywhere);
    if (res.ok && res.value.type === "number") {
      expect(res.value.value).toBe(0xff);
      expect(res.value.prefixExp).toBeUndefined();
    } else {
      throw new Error("expected a number leaf");
    }
  });
});

describe("createHexNumericLiteral bit patterns", () => {
  it("builds a masked byte for a hex wildcard nibble", () => {
    const res = createHexNumericLiteral("a?", 0, everywhere);
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "bitPattern") {
      expect(Array.from(res.value.pattern.values)).toEqual([0xa0]);
      expect(Array.from(res.value.pattern.masks)).toEqual([0xf0]);
    }
  });
});

describe("createLiteral", () => {
  it("parses a quoted string", () => {
    const res = createLiteral(tok('"hi"'));
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "string")
      expect(res.value.value).toBe("hi");
  });

  it("rejects a string with no closing quote", () => {
    const res = createLiteral(tok('"hi'));
    expect(res.ok).toBe(false);
    if (res.ok === false) expect(res.error.message).toBe("Missing closing quote");
  });

  it("falls through to a numeric literal", () => {
    const res = createLiteral(tok("h10"));
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "number")
      expect(res.value.value).toBe(0x10);
  });

  it("defaults the comparison to eq when no operator", () => {
    const res = createLiteral(tok("h10"));
    if (res.ok && res.value.type === "number")
      expect(res.value.comparison).toBe("eq");
  });
});

describe("createLiteral comparison operators", () => {
  const cases: [string, string, number][] = [
    [">2", "gt", 2],
    ["<2", "lt", 2],
    [">=h80", "gte", 0x80],
    ["<=h80", "lte", 0x80],
  ];

  for (const [input, op, value] of cases) {
    it(`parses '${input}' as ${op} ${value}`, () => {
      const res = createLiteral(tok(input));
      expect(res.ok).toBe(true);
      if (res.ok && res.value.type === "number") {
        expect(res.value.comparison).toBe(op);
        expect(res.value.value).toBe(value);
      } else {
        throw new Error("expected a number leaf");
      }
    });
  }

  it("keeps the address alongside the operator", () => {
    const res = createLiteral(tok("[1]>=h80"));
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "number") {
      expect(res.value.address).toEqual({ address: [1] });
      expect(res.value.comparison).toBe("gte");
      expect(res.value.value).toBe(0x80);
    } else {
      throw new Error("expected a number leaf");
    }
  });

  it("rejects a comparison on a bit pattern", () => {
    const res = createLiteral(tok(">h1?"));
    expect(res.ok).toBe(false);
    if (res.ok === false)
      expect(res.error.message).toBe(
        "Comparison operators require a numeric value",
      );
  });

  it("rejects a comparison on a string", () => {
    const res = createLiteral(tok('>"abc"'));
    expect(res.ok).toBe(false);
    if (res.ok === false)
      expect(res.error.message).toBe(
        "Comparison operators require a numeric value",
      );
  });

  it("rejects a comparison with no value", () => {
    const res = createLiteral(tok(">"));
    expect(res.ok).toBe(false);
    if (res.ok === false)
      expect(res.error.message).toBe("Decimal number is empty");
  });
});

describe("parseValueExpression", () => {
  it("builds an OR tree", () => {
    const res = parseValueExpression(tok("(b1 OR b10)"));
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "or") {
      expect(res.value.children).toHaveLength(2);
      expect(res.value.children.map((c) => c.type)).toEqual([
        "number",
        "number",
      ]);
    }
  });

  it("builds an AND tree", () => {
    const res = parseValueExpression(tok("(b1 AND b10)"));
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.type).toBe("and");
  });

  it("treats whitespace separation as AND", () => {
    const res = parseValueExpression(tok("(b1 b10)"));
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.type).toBe("and");
  });

  it("reports a missing closing parenthesis", () => {
    const res = parseValueExpression(tok("(b1"));
    expect(res.ok).toBe(false);
    if (res.ok === false)
      expect(res.error.message).toBe("Missing closing parenthesis");
  });

  it("preserves string case inside a negated value group", () => {
    // The '(' branch is where the lowercase-corruption bug lived. A single
    // operand group unwraps to the operand itself (no spurious AND wrapper).
    const res = parseValueExpression(tok('(!"ABC")'));
    expect(res.ok).toBe(true);
    if (
      res.ok &&
      res.value.type === "not" &&
      res.value.child.type === "string"
    ) {
      expect(res.value.child.value).toBe("ABC");
    } else {
      throw new Error("expected not(string) node");
    }
  });

  it("negates a leaf value with a leading '!'", () => {
    const res = parseValueExpression(tok("!h10"));
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "not" && res.value.child.type === "number") {
      expect(res.value.child.value).toBe(0x10);
    } else {
      throw new Error("expected not(number) node");
    }
  });
});

describe("parseValueExpression precedence", () => {
  // Operands are distinct hex numbers so the tree shape is unambiguous.
  it("binds AND tighter than OR: (h1 or h2 and h3) -> or(h1, and(h2,h3))", () => {
    const res = parseValueExpression(tok("(h1 or h2 and h3)"));
    expect(res.ok).toBe(true);
    if (!res.ok || res.value.type !== "or") throw new Error("expected or");
    expect(res.value.children).toHaveLength(2);
    expect(res.value.children[0].type).toBe("number");
    expect(res.value.children[1].type).toBe("and");
    if (res.value.children[1].type === "and") {
      expect(res.value.children[1].children.map((c) => c.type)).toEqual([
        "number",
        "number",
      ]);
    }
  });

  it("groups each side: (h1 and h2 or h3 and h4) -> or(and,and)", () => {
    const res = parseValueExpression(tok("(h1 and h2 or h3 and h4)"));
    expect(res.ok).toBe(true);
    if (!res.ok || res.value.type !== "or") throw new Error("expected or");
    expect(res.value.children.map((c) => c.type)).toEqual(["and", "and"]);
  });

  it("treats implicit AND at AND precedence: (h1 h2 or h3) -> or(and(h1,h2), h3)", () => {
    const res = parseValueExpression(tok("(h1 h2 or h3)"));
    expect(res.ok).toBe(true);
    if (!res.ok || res.value.type !== "or") throw new Error("expected or");
    expect(res.value.children.map((c) => c.type)).toEqual(["and", "number"]);
  });

  it("flattens a chain of ORs", () => {
    const res = parseValueExpression(tok("(h1 or h2 or h3)"));
    expect(res.ok).toBe(true);
    if (!res.ok || res.value.type !== "or") throw new Error("expected or");
    expect(res.value.children).toHaveLength(3);
  });

  it("is lenient with a dangling operator: (h1 or) -> h1", () => {
    const res = parseValueExpression(tok("(h1 or)"));
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "number") {
      expect(res.value.value).toBe(0x1);
    } else {
      throw new Error("expected a bare number node");
    }
  });
});

describe("createValueExpression", () => {
  it("maps operators to node types", () => {
    expect(createValueExpression("and", []).type).toBe("and");
    expect(createValueExpression("or", []).type).toBe("or");
    expect(createValueExpression("", []).type).toBe("and");
  });

  it("throws for an unknown operator", () => {
    expect(() => createValueExpression("xor", [])).toThrow(
      "Unknown value operator: xor",
    );
  });

  it("requires exactly one operand for NOT", () => {
    expect(() => createValueExpression("not", [])).toThrow(
      "NOT expects exactly one operand",
    );
  });
});

describe("bug-fix regressions", () => {
  it("parses a decimal number to its true value", () => {
    const res = createNumericLiteral(tok("123"), everywhere);
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "number")
      expect(res.value.value).toBe(123);
  });

  it("accumulates binary byte values correctly for bit patterns", () => {
    const res = createNumericLiteral(tok("b1?100000"), everywhere);
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "bitPattern") {
      expect(Array.from(res.value.pattern.values)).toEqual([0xa0]);
      expect(Array.from(res.value.pattern.masks)).toEqual([0xbf]);
    }
  });

  it("slices an addressed quoted string correctly", () => {
    const res = createLiteral(tok('[1]"hi"'));
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "string") {
      expect(res.value.value).toBe("hi");
      expect(res.value.address).toEqual({ address: [1] });
    }
  });

  it("rejects an address-only literal without crashing", () => {
    const res = createLiteral(tok("[0:1]"));
    expect(res.ok).toBe(false);
    if (res.ok === false) expect(res.error.message).toBe("Missing value");
  });

  it("anchors a sub-byte binary bit pattern at the most significant bits", () => {
    const res = createNumericLiteral(tok("b1?1"), everywhere);
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "bitPattern") {
      expect(Array.from(res.value.pattern.values)).toEqual([0b10100000]);
      expect(Array.from(res.value.pattern.masks)).toEqual([0b10100000]);
    }
  });

  it("anchors a trailing hex nibble at the high nibble", () => {
    const res = createNumericLiteral(tok("hA?C"), everywhere);
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "bitPattern") {
      expect(Array.from(res.value.pattern.values)).toEqual([0xa0, 0xc0]);
      expect(Array.from(res.value.pattern.masks)).toEqual([0xf0, 0xf0]);
    }
  });

  it("reads h0?7 as 0x0? then 0x7? (MSB-first nibble fill)", () => {
    const res = createNumericLiteral(tok("h0?7"), everywhere);
    expect(res.ok).toBe(true);
    if (res.ok && res.value.type === "bitPattern") {
      expect(Array.from(res.value.pattern.values)).toEqual([0x00, 0x70]);
      expect(Array.from(res.value.pattern.masks)).toEqual([0xf0, 0xf0]);
    }
  });

  it("rejects a decimal wildcard", () => {
    const res = createNumericLiteral(tok("1?"), everywhere);
    expect(res.ok).toBe(false);
    if (res.ok === false) {
      expect(res.error.message).toBe(
        "Decimal wildcards are not supported; use binary or hex",
      );
      expect(res.error.position).toBe(1);
    }
  });
});
