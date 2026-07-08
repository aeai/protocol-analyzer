import { describe, expect, it, vi } from "vitest";
import { CommandTranslator } from "../../src/core/system/analyzerRuntime";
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
