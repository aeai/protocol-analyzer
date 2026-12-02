import { describe, expect, it } from "vitest";
import {
  ALL_CHANNELS_KEY,
  applyUartPort,
  findI2cPort,
  findUartPort,
  i2cNotAttachedLabel,
  i2cSelectionKey,
  NOT_ATTACHED_KEY,
  parseNullableChannel,
  portsFor,
  uartNotAttachedLabel,
  uartSelectionKey,
} from "../../../src/core/plugins/channelPortOptions";
import { ChannelPort, ProtocolType } from "../../../src/sdk";

const PORTS: ChannelPort[] = [
  {
    key: "S1:uart:1",
    label: "S1 Standard Probe · UART 1",
    protocol: ProtocolType.UART,
    channels: { rx: 0, tx: 8 },
  },
  {
    key: "S1:uart:2",
    label: "S1 Standard Probe · UART 2",
    protocol: ProtocolType.UART,
    channels: { rx: 1, tx: 9 },
  },
  {
    key: "S1:i2c:1",
    label: "S1 Standard Probe · I2C 1",
    protocol: ProtocolType.I2C,
    channels: { bus: 16 },
  },
  {
    key: "S1:i2c:2",
    label: "S1 Standard Probe · I2C 2",
    protocol: ProtocolType.I2C,
    channels: { bus: 17 },
  },
];

describe("portsFor", () => {
  it("keeps only the ports of the requested protocol", () => {
    expect(portsFor(PORTS, ProtocolType.UART).map((p) => p.key)).toEqual([
      "S1:uart:1",
      "S1:uart:2",
    ]);
    expect(portsFor(PORTS, ProtocolType.I2C).map((p) => p.key)).toEqual([
      "S1:i2c:1",
      "S1:i2c:2",
    ]);
  });
});

describe("findUartPort", () => {
  it("matches a port by both directions", () => {
    expect(findUartPort(PORTS, 1, 9)?.key).toBe("S1:uart:2");
  });

  it("matches an RX-only selection", () => {
    expect(findUartPort(PORTS, 1, null)?.key).toBe("S1:uart:2");
  });

  it("matches a TX-only selection", () => {
    expect(findUartPort(PORTS, null, 8)?.key).toBe("S1:uart:1");
  });

  it("does not match RX and TX from different ports", () => {
    expect(findUartPort(PORTS, 0, 9)).toBeUndefined();
  });

  it("does not match when nothing is selected", () => {
    expect(findUartPort(PORTS, null, null)).toBeUndefined();
  });

  it("does not match I2C ports", () => {
    expect(findUartPort(PORTS, 16, null)).toBeUndefined();
  });
});

describe("uartSelectionKey", () => {
  it("returns the matching port key", () => {
    expect(uartSelectionKey(PORTS, 0, 8)).toBe("S1:uart:1");
  });

  it("falls back to not attached for unknown channels", () => {
    expect(uartSelectionKey(PORTS, 4, 12)).toBe(NOT_ATTACHED_KEY);
    expect(uartSelectionKey([], 0, 8)).toBe(NOT_ATTACHED_KEY);
  });
});

describe("i2c selection", () => {
  it("matches a port by its bus channel", () => {
    expect(findI2cPort(PORTS, 17)?.key).toBe("S1:i2c:2");
    expect(i2cSelectionKey(PORTS, 16)).toBe("S1:i2c:1");
  });

  it("treats a null channel as all channels", () => {
    expect(findI2cPort(PORTS, null)).toBeUndefined();
    expect(i2cSelectionKey(PORTS, null)).toBe(ALL_CHANNELS_KEY);
  });

  it("falls back to not attached for an unknown channel", () => {
    expect(i2cSelectionKey(PORTS, 21)).toBe(NOT_ATTACHED_KEY);
  });
});

describe("applyUartPort", () => {
  it("fills both directions when both are enabled", () => {
    expect(applyUartPort(PORTS[1], true, true)).toEqual({
      rxChannel: 1,
      txChannel: 9,
    });
  });

  it("clears a disabled direction", () => {
    expect(applyUartPort(PORTS[1], true, false)).toEqual({
      rxChannel: 1,
      txChannel: null,
    });
    expect(applyUartPort(PORTS[1], false, true)).toEqual({
      rxChannel: null,
      txChannel: 9,
    });
  });

  it("leaves a direction the port lacks empty", () => {
    const rxOnly: ChannelPort = { ...PORTS[0], channels: { rx: 3 } };
    expect(applyUartPort(rxOnly, true, true)).toEqual({
      rxChannel: 3,
      txChannel: null,
    });
  });
});

describe("labels", () => {
  it("describes unattached UART channels", () => {
    expect(uartNotAttachedLabel(4, 12)).toBe(
      "Channel RX 4 / TX 12 (not attached)",
    );
    expect(uartNotAttachedLabel(null, 12)).toBe("Channel TX 12 (not attached)");
    expect(uartNotAttachedLabel(null, null)).toBe("No channel selected");
  });

  it("describes an unattached I2C channel", () => {
    expect(i2cNotAttachedLabel(21)).toBe("Channel 21 (not attached)");
  });
});

describe("parseNullableChannel", () => {
  it("parses non-negative integers and rejects the rest", () => {
    expect(parseNullableChannel("17")).toBe(17);
    expect(parseNullableChannel(" ")).toBeNull();
    expect(parseNullableChannel("-1")).toBeNull();
    expect(parseNullableChannel("1.5")).toBeNull();
  });
});
