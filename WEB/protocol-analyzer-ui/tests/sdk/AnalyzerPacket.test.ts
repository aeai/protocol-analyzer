import { describe, expect, it } from "vitest";
import {
  makeIndicator,
  ProtocolType,
  protocolTypeFromNumber,
} from "../../src/sdk/AnalyzerPacket";

describe("protocolTypeFromNumber", () => {
  it("maps each known protocol value to itself", () => {
    expect(protocolTypeFromNumber(0)).toBe(ProtocolType.UNKNOWN);
    expect(protocolTypeFromNumber(1)).toBe(ProtocolType.UART);
    expect(protocolTypeFromNumber(2)).toBe(ProtocolType.I2C);
    expect(protocolTypeFromNumber(3)).toBe(ProtocolType.CAN);
    expect(protocolTypeFromNumber(128)).toBe(ProtocolType.RAW);
  });

  it("falls back to UNKNOWN for unmapped numbers", () => {
    expect(protocolTypeFromNumber(4)).toBe(ProtocolType.UNKNOWN);
    expect(protocolTypeFromNumber(5)).toBe(ProtocolType.UNKNOWN);
    expect(protocolTypeFromNumber(127)).toBe(ProtocolType.UNKNOWN);
    expect(protocolTypeFromNumber(129)).toBe(ProtocolType.UNKNOWN);
    expect(protocolTypeFromNumber(255)).toBe(ProtocolType.UNKNOWN);
  });

  it("falls back to UNKNOWN for negative and non-integer values", () => {
    expect(protocolTypeFromNumber(-1)).toBe(ProtocolType.UNKNOWN);
    expect(protocolTypeFromNumber(1.5)).toBe(ProtocolType.UNKNOWN);
  });
});

describe("makeIndicator", () => {
  it("builds a selection-inert row carrying the message and variant", () => {
    const row = makeIndicator("3 packets dropped", 42n, "drop");

    expect(row.indicator).toEqual({
      message: "3 packets dropped",
      variant: "drop",
    });
    expect(row.time).toBe(42n);
    expect(row.indexList).toEqual([]);
    expect(row.style).toBe("");
  });

  it("defaults the variant to info", () => {
    expect(makeIndicator("hi", 0n).indicator.variant).toBe("info");
  });
});
