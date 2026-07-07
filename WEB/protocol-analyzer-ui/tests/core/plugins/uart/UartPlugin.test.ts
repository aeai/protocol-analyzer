import { afterEach, describe, expect, it, vi } from "vitest";
import {
  UartPlugin,
  UartTextPluginSettings,
  lineDelimiterFor,
} from "../../../../src/core/plugins/uart/UartPlugin";
import { UartData } from "../../../../src/core/plugins/uart/UartData";
import {
  AnalyzerPacket,
  ProtocolType,
} from "../../../../src/sdk/AnalyzerPacket";

describe("lineDelimiterFor", () => {
  it("maps each delimiter mode to its character sequence", () => {
    expect(lineDelimiterFor("lf", "")).toBe("\n");
    expect(lineDelimiterFor("cr", "")).toBe("\r");
    expect(lineDelimiterFor("crlf", "")).toBe("\r\n");
    expect(lineDelimiterFor("lfcr", "")).toBe("\n\r");
  });

  it("returns the custom delimiter in custom mode", () => {
    expect(lineDelimiterFor("custom", "#")).toBe("#");
  });

  it("falls back to LF for an unknown mode", () => {
    expect(lineDelimiterFor("bogus" as never, "#")).toBe("\n");
  });
});

describe("UartPlugin.onPacket", () => {
  afterEach(() => vi.restoreAllMocks());

  function settings(
    overrides: Partial<UartTextPluginSettings> = {},
  ): UartTextPluginSettings {
    return {
      rxChannel: 1,
      txChannel: 2,
      delimiterMode: "lf",
      customDelimiter: "",
      maxLineLength: 128,
      ...overrides,
    };
  }

  function packet(channel: number): AnalyzerPacket {
    return {
      idx: 0,
      indexList: [0],
      time: 0n,
      style: "",
      channel,
      protocol: ProtocolType.UART,
      payload: new Uint8Array(4),
    };
  }

  it("routes a packet on the RX channel as a receive character", () => {
    const spy = vi.spyOn(UartData.prototype, "addCharacter");
    const plugin = new UartPlugin("u", "U", settings());
    const p = packet(1);

    plugin.onPacket(p);

    expect(spy).toHaveBeenCalledWith(p, true);
  });

  it("routes a packet on the TX channel as a transmit character", () => {
    const spy = vi.spyOn(UartData.prototype, "addCharacter");
    const plugin = new UartPlugin("u", "U", settings());
    const p = packet(2);

    plugin.onPacket(p);

    expect(spy).toHaveBeenCalledWith(p, false);
  });

  it("ignores packets on unrelated channels", () => {
    const spy = vi.spyOn(UartData.prototype, "addCharacter");
    const plugin = new UartPlugin("u", "U", settings());

    plugin.onPacket(packet(9));

    expect(spy).not.toHaveBeenCalled();
  });
});
