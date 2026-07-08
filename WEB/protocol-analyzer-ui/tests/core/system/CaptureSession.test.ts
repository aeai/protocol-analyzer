import { beforeEach, describe, expect, it } from "vitest";
import { CaptureSession } from "../../../src/core/system/CaptureSession";
import { CommandTranslator } from "../../../src/core/system/analyzerRuntime";
import { AnalyzerPacket, ProtocolType } from "../../../src/sdk";
import { AnalyzerPlugin } from "../../../src/sdk/AnalyzerPlugin";

function packet(idx: number): AnalyzerPacket {
  return {
    idx,
    indexList: [idx],
    time: BigInt(idx),
    style: "",
    channel: 1,
    protocol: ProtocolType.I2C,
    payload: new Uint8Array([0, 0, 0, 0]),
  };
}

// Minimal plugin that records what the session forwards to it.
class RecordingPlugin implements AnalyzerPlugin {
  public readonly forwarded: number[] = [];
  public readonly dropped: number[] = [];
  public readonly id = "rec-0";
  public readonly friendlyName = "rec";
  public readonly protocolId = "rec";
  // Fields the session touches but the test does not exercise.
  public trigger = null as unknown as AnalyzerPlugin["trigger"];
  public readonly View = null as unknown as AnalyzerPlugin["View"];

  onPacket(p: AnalyzerPacket): void {
    this.forwarded.push(p.idx);
  }
  onDroppedPackets(count: number): void {
    this.dropped.push(count);
  }
  dispose(): void {}
  onSessionStart(): void {}
  onSessionEnd(): void {}
  onClearData(): void {}
  exportState(): never {
    throw new Error("unused");
  }
  importState(): void {}
}

function makeSession(): { session: CaptureSession; plugin: RecordingPlugin } {
  const session = new CaptureSession(new CommandTranslator());
  const plugin = new RecordingPlugin();
  session.addTab(plugin);
  session.onSessionStart();
  return { session, plugin };
}

// Deliver each packet in its own buffer so the lookahead is exercised across
// buffer boundaries, matching how WebSocket messages arrive.
function feed(session: CaptureSession, idxs: number[]) {
  for (const idx of idxs) {
    session.onPacketsArrived([packet(idx)]);
  }
}

describe("CaptureSession index tracking", () => {
  let session: CaptureSession;
  let plugin: RecordingPlugin;

  beforeEach(() => {
    ({ session, plugin } = makeSession());
  });

  it("forwards a contiguous stream with no drops", () => {
    feed(session, [0, 1, 2, 3]);
    session.onSessionEnd();

    expect(plugin.forwarded).toEqual([0, 1, 2, 3]);
    expect(session.droppedPackages).toBe(0);
    expect(plugin.dropped).toEqual([]);
  });

  it("reports a genuine gap once confirmed by the next packet", () => {
    // 0,1 then 2 is lost; 3,4 continue.
    feed(session, [0, 1, 3, 4]);
    session.onSessionEnd();

    expect(plugin.forwarded).toEqual([0, 1, 3, 4]);
    expect(session.droppedPackages).toBe(1);
    expect(plugin.dropped).toEqual([1]);
  });

  it("reports the full gap for a late-joining client (large but legit)", () => {
    feed(session, [987009, 987010, 987011]);
    session.onSessionEnd();

    expect(plugin.forwarded).toEqual([987009, 987010, 987011]);
    // 0..987008 were genuinely missed before we joined.
    expect(session.droppedPackages).toBe(987009);
  });

  it("discards a corrupt index outlier and recovers the true drop count", () => {
    // Real sequence 987009,987010,[987011 lost as corruption],987012,987013;
    // the corrupt packet carries a garbage index that must not be trusted.
    feed(session, [987009, 987010]);
    session.droppedPackages = 0; // ignore the join gap for this assertion
    feed(session, [16781071, 987012, 987013]);
    session.onSessionEnd();

    expect(plugin.forwarded).toEqual([987009, 987010, 987012, 987013]);
    expect(plugin.forwarded).not.toContain(16781071);
    // Exactly one packet (987011) was really lost.
    expect(session.droppedPackages).toBe(1);
  });

  it("ignores an index that jumps backwards (negative-gap sanity check)", () => {
    feed(session, [100, 101]);
    session.droppedPackages = 0;
    feed(session, [5, 102, 103]); // 5 is backwards garbage
    session.onSessionEnd();

    expect(plugin.forwarded).toEqual([100, 101, 102, 103]);
    expect(plugin.forwarded).not.toContain(5);
    expect(session.droppedPackages).toBe(0);
  });

  it("handles back-to-back genuine drops without losing data", () => {
    // Anchor at 0, then gap, then another gap: 3 -> 5 -> 6.
    feed(session, [0]);
    session.droppedPackages = 0;
    feed(session, [3, 5, 6]);
    session.onSessionEnd();

    expect(plugin.forwarded).toEqual([0, 3, 5, 6]);
    // missing: 1,2 (2) then 4 (1).
    expect(session.droppedPackages).toBe(3);
  });

  it("flushes a still-held packet on session end", () => {
    feed(session, [0, 1]);
    session.droppedPackages = 0;
    feed(session, [5]); // held, never confirmed
    // not yet forwarded
    expect(plugin.forwarded).toEqual([0, 1]);
    session.onSessionEnd();
    expect(plugin.forwarded).toEqual([0, 1, 5]);
  });
});
