import { describe, expect, it, vi } from "vitest";
import {
  AnalyzerRuntime,
  COMMAND_MSG,
  CommandTranslator,
  CommandType,
} from "../../src/core/system/analyzerRuntime";
import { Probe, ProbeType } from "../../src/core/probes/probe";
import { StandardProbe } from "../../src/core/probes/standardProbe";
import { CaptureSession } from "../../src/core/system/CaptureSession";
import { AnalyzerPlugin } from "../../src/sdk/AnalyzerPlugin";
import { AnalyzerPacket, ProtocolType } from "../../src/sdk/AnalyzerPacket";

function stubPlugin(id: string): AnalyzerPlugin {
  return {
    id,
    friendlyName: id,
    protocolId: "stub",
    dispose: vi.fn(),
    onSessionStart: vi.fn(),
    onSessionEnd: vi.fn(),
    onClearData: vi.fn(),
    onPacket: vi.fn(),
    onDroppedPackets: vi.fn(),
    exportState: vi.fn(),
    importState: vi.fn(),
    trigger: {
      bufferState: {
        state: "disabled",
        isMaster: false,
        continuous: false,
        preCount: 0,
        preCapacity: 0,
        postCount: 0,
        postCapacity: 0,
      },
    } as AnalyzerPlugin["trigger"],
    View: (() => null) as unknown as AnalyzerPlugin["View"],
  };
}

function newSession(): CaptureSession {
  return new CaptureSession(new CommandTranslator());
}

function samplePacket(): AnalyzerPacket {
  return {
    idx: 0,
    indexList: [0],
    time: 0n,
    style: "",
    channel: 0,
    protocol: ProtocolType.UART,
    payload: new Uint8Array(4),
  };
}

const UNREGISTERED_PROBE_TYPE = "00112233-4455-6677-8899-aabbccddeeff";
const STANDARD_DECODER_DATA = [0x00, 0, 8, 0x00, 1, 9, 0x01, 16, 0x01, 17];
const PROBE_ATTACHED_HEADER_SIZE = 36;

function uuidToBytes(uuid: string): number[] {
  const hex = uuid.replace(/-/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < 32; i += 2) {
    bytes.push(parseInt(hex.slice(i, i + 2), 16));
  }
  return bytes;
}

function probeAttachedFrame(
  slot: number,
  type: string,
  uuidByte: number,
  decoderData: number[] = STANDARD_DECODER_DATA,
): Uint8Array {
  const data = new Uint8Array(PROBE_ATTACHED_HEADER_SIZE + decoderData.length);
  data[0] = COMMAND_MSG;
  data[1] = CommandType.PROBE_ATTACHED;
  data[2] = slot;
  data.set(uuidToBytes(type), 3);
  data.fill(uuidByte, 19, 35);
  data[35] = decoderData.length;
  data.set(decoderData, PROBE_ATTACHED_HEADER_SIZE);
  return data;
}

describe("AnalyzerRuntime probe slots", () => {
  it("fills the addressed slot and announces the probe", () => {
    const runtime = new AnalyzerRuntime();
    const attached: Probe[] = [];
    runtime.onProbeAttached.subscribe((probe) => attached.push(probe));

    runtime.cmdTranslator.parseCommandEvent(
      probeAttachedFrame(0, ProbeType.Standard, 0xaa),
    );
    runtime.cmdTranslator.parseCommandEvent(
      probeAttachedFrame(2, ProbeType.Standard, 0xbb),
    );

    expect(attached).toHaveLength(2);
    expect(runtime.probes[1]).toBeNull();
    expect(runtime.probes[3]).toBeNull();
    expect(runtime.probes[0].slot).toBe(0);
    expect(runtime.probes[2].slot).toBe(2);
    expect(runtime.probes[0].id).not.toBe(runtime.probes[2].id);
  });

  it("decodes the type and unique id uuids", () => {
    const runtime = new AnalyzerRuntime();

    runtime.cmdTranslator.parseCommandEvent(
      probeAttachedFrame(1, ProbeType.Standard, 0xab),
    );

    expect(runtime.probes[1].type).toBe(ProbeType.Standard);
    expect(runtime.probes[1].id).toBe("abababab-abab-abab-abab-abababababab");
  });

  it("maps the decoder data onto the standard probe channels", () => {
    const runtime = new AnalyzerRuntime();

    runtime.cmdTranslator.parseCommandEvent(
      probeAttachedFrame(0, ProbeType.Standard, 0xaa, [
        0x00, 2, 10, 0x00, 3, 11, 0x01, 18, 0x01, 19,
      ]),
    );

    const probe = runtime.probes[0] as StandardProbe;
    expect(probe.Uart1rx.index).toBe(2);
    expect(probe.Uart1tx.index).toBe(10);
    expect(probe.Uart2rx.index).toBe(3);
    expect(probe.Uart2tx.index).toBe(11);
    expect(probe.I2c1.index).toBe(18);
    expect(probe.I2c2.index).toBe(19);
  });

  it("lists the ports of every attached probe in slot order", () => {
    const runtime = new AnalyzerRuntime();
    expect(runtime.getChannelPorts()).toEqual([]);

    runtime.cmdTranslator.parseCommandEvent(
      probeAttachedFrame(2, ProbeType.Standard, 0xbb, [
        0x00, 2, 10, 0x00, 3, 11, 0x01, 18, 0x01, 19,
      ]),
    );
    runtime.cmdTranslator.parseCommandEvent(
      probeAttachedFrame(0, ProbeType.Standard, 0xaa),
    );

    expect(runtime.getChannelPorts().map((p) => p.key)).toEqual([
      "S1:uart:1",
      "S1:uart:2",
      "S1:i2c:1",
      "S1:i2c:2",
      "S3:uart:1",
      "S3:uart:2",
      "S3:i2c:1",
      "S3:i2c:2",
    ]);
  });

  it("ignores an unknown probe type instead of throwing", () => {
    const runtime = new AnalyzerRuntime();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(() =>
      runtime.cmdTranslator.parseCommandEvent(
        probeAttachedFrame(0, UNREGISTERED_PROBE_TYPE, 0xcc),
      ),
    ).not.toThrow();
    expect(runtime.probes[0]).toBeNull();

    warn.mockRestore();
  });

  it("ignores a slot outside the probe array", () => {
    const runtime = new AnalyzerRuntime();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(() =>
      runtime.cmdTranslator.parseCommandEvent(
        probeAttachedFrame(7, ProbeType.Standard, 0xdd),
      ),
    ).not.toThrow();
    expect(runtime.probes).toHaveLength(4);

    warn.mockRestore();
  });
});

function uartStatusFrame(channel: number, baud: number): Uint8Array {
  const data = new Uint8Array(7);
  data[0] = COMMAND_MSG;
  data[1] = CommandType.UART_STATUS;
  data[2] = channel;
  new DataView(data.buffer).setUint32(3, baud);
  return data;
}

describe("AnalyzerRuntime uart status", () => {
  function attachedRuntime(): AnalyzerRuntime {
    const runtime = new AnalyzerRuntime();
    runtime.cmdTranslator.parseCommandEvent(
      probeAttachedFrame(0, ProbeType.Standard, 0xaa),
    );
    return runtime;
  }

  function probeOf(runtime: AnalyzerRuntime): StandardProbe {
    return runtime.probes[0] as StandardProbe;
  }

  it("decodes the channel and the big endian baud into the probe", () => {
    const runtime = attachedRuntime();

    runtime.cmdTranslator.parseCommandEvent(uartStatusFrame(1, 115200));

    expect(probeOf(runtime).estimatedBaud.get(1)).toBe(115200);
  });

  it("treats a zero baud as no estimate", () => {
    const runtime = attachedRuntime();

    runtime.cmdTranslator.parseCommandEvent(uartStatusFrame(1, 115200));
    runtime.cmdTranslator.parseCommandEvent(uartStatusFrame(1, 0));

    expect(probeOf(runtime).estimatedBaud.has(1)).toBe(false);
  });

  it("keeps estimates for other channels independent", () => {
    const runtime = attachedRuntime();

    runtime.cmdTranslator.parseCommandEvent(uartStatusFrame(1, 9600));
    runtime.cmdTranslator.parseCommandEvent(uartStatusFrame(3, 115200));

    expect(probeOf(runtime).estimatedBaud.get(1)).toBe(9600);
    expect(probeOf(runtime).estimatedBaud.get(3)).toBe(115200);
  });

  it("does not throw when no probe is attached", () => {
    const runtime = new AnalyzerRuntime();

    expect(() =>
      runtime.cmdTranslator.parseCommandEvent(uartStatusFrame(1, 115200)),
    ).not.toThrow();
  });
});

describe("CaptureSession", () => {
  it("registers a tab so it is retrievable and counted", () => {
    const session = newSession();
    const plugin = stubPlugin("a");

    session.addTab(plugin);

    expect(session.get("a")).toBe(plugin);
    expect(session.getAll()).toContain(plugin);
    expect(session.activePluginCount).toBe(1);
  });

  it("replaces a tab with a duplicate id without duplicating the array", () => {
    const session = newSession();
    const first = stubPlugin("a");
    const second = stubPlugin("a");

    session.addTab(first);
    session.addTab(second);

    expect(session.activePluginCount).toBe(1);
    expect(session.getAll()).toHaveLength(1);
    expect(session.get("a")).toBe(second);
  });

  it("removes a tab from both the map and the array", () => {
    const session = newSession();
    session.addTab(stubPlugin("a"));

    session.removeTab("a");

    expect(session.get("a")).toBeUndefined();
    expect(session.getAll()).toHaveLength(0);
    expect(session.activePluginCount).toBe(0);
  });

  it("generates monotonically increasing ids per prefix", () => {
    const session = newSession();

    expect(session.generatePluginId("uart")).toBe("uart-0");
    expect(session.generatePluginId("uart")).toBe("uart-1");
    expect(session.generatePluginId("raw")).toBe("raw-2");
  });

  it("fans an arriving packet out to every registered plugin", () => {
    const session = newSession();
    const a = stubPlugin("a");
    const b = stubPlugin("b");
    session.addTab(a);
    session.addTab(b);
    const packet = samplePacket();

    session.onPacketsArrived([packet]);

    expect(a.onPacket).toHaveBeenCalledWith(packet);
    expect(b.onPacket).toHaveBeenCalledWith(packet);
  });

  it("is a no-op when no tabs are registered", () => {
    const session = newSession();
    expect(() => session.onPacketsArrived([samplePacket()])).not.toThrow();
  });

  it("notifies plugins of a gap once the next packet confirms it", () => {
    const session = newSession();
    const a = stubPlugin("a");
    session.addTab(a);

    // One-packet lookahead: the gap at idx 3 is held until a following packet
    // confirms the sequence really jumped forward (vs. a corrupt outlier index).
    const first = { ...samplePacket(), idx: 0 };
    const afterGap = { ...samplePacket(), idx: 3, time: 99n };
    const confirm = { ...samplePacket(), idx: 4 };
    session.onPacketsArrived([first, afterGap, confirm]);

    expect(a.onDroppedPackets).toHaveBeenCalledTimes(1);
    expect(a.onDroppedPackets).toHaveBeenCalledWith(2, 99n);
    expect(session.droppedPackages).toBe(2);
  });

  it("does not report drops for a contiguous sequence", () => {
    const session = newSession();
    const a = stubPlugin("a");
    session.addTab(a);

    session.onPacketsArrived([
      { ...samplePacket(), idx: 0 },
      { ...samplePacket(), idx: 1 },
      { ...samplePacket(), idx: 2 },
    ]);

    expect(a.onDroppedPackets).not.toHaveBeenCalled();
    expect(session.droppedPackages).toBe(0);
  });
});
