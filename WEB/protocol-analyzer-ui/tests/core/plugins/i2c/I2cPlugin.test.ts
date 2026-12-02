import { afterEach, describe, expect, it, vi } from "vitest";
import {
  I2cPlugin,
  I2cPluginFactory,
} from "../../../../src/core/plugins/i2c/I2cPlugin";
import { I2cInterpreter } from "../../../../src/core/plugins/i2c/I2cInterperter";
import {
  AnalyzerPacket,
  ProtocolType,
} from "../../../../src/sdk/AnalyzerPacket";

function packet(
  channel: number,
  protocol: ProtocolType = ProtocolType.I2C,
): AnalyzerPacket {
  return {
    idx: 0,
    indexList: [0],
    time: 0n,
    style: "",
    channel,
    protocol,
    payload: new Uint8Array(4),
  };
}

describe("I2cPlugin.onPacket", () => {
  afterEach(() => vi.restoreAllMocks());

  it("accepts I2C packets on the configured channel", () => {
    const spy = vi.spyOn(I2cInterpreter.prototype, "addPacket");
    const plugin = new I2cPlugin("i", "I", { channel: 17 });

    plugin.onPacket(packet(17));

    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("ignores I2C packets from other channels", () => {
    const spy = vi.spyOn(I2cInterpreter.prototype, "addPacket");
    const plugin = new I2cPlugin("i", "I", { channel: 17 });

    plugin.onPacket(packet(16));
    plugin.onPacket(packet(18));

    expect(spy).not.toHaveBeenCalled();
  });

  it("ignores non-I2C packets even on the configured channel", () => {
    const spy = vi.spyOn(I2cInterpreter.prototype, "addPacket");
    const plugin = new I2cPlugin("i", "I", { channel: 0 });

    plugin.onPacket(packet(0, ProtocolType.UART));

    expect(spy).not.toHaveBeenCalled();
  });

  it("accepts every I2C channel when no channel is set", () => {
    const spy = vi.spyOn(I2cInterpreter.prototype, "addPacket");
    const plugin = new I2cPlugin("i", "I", { channel: null });

    plugin.onPacket(packet(16));
    plugin.onPacket(packet(23));

    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("treats missing settings from an older session file as all channels", () => {
    const spy = vi.spyOn(I2cInterpreter.prototype, "addPacket");
    const plugin = new I2cPlugin("i", "I", null);

    plugin.onPacket(packet(20));

    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("I2cPlugin settings", () => {
  it("defaults to the first I2C decoder channel", () => {
    expect(I2cPluginFactory.createDefaultSettings()).toEqual({ channel: 16 });
  });

  it("exports its settings so a restored session keeps the channel", () => {
    const plugin = new I2cPlugin("i", "I", { channel: 19 });

    expect(plugin.exportState().settings).toEqual({ channel: 19 });
  });
});
