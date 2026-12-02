import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { AnalyzerRuntime } from "../../../src/core/system/analyzerRuntime";
import {
  deserializeSession,
  importSession,
  restoreTrigger,
  serializeSession,
  snapshotTrigger,
  SerializedTrigger,
} from "../../../src/core/system/sessionSerializer";
import { AnalyzerPacket, ProtocolType } from "../../../src/sdk/AnalyzerPacket";

function pkt(
  idx: number,
  protocol: ProtocolType,
  channel: number,
  payload: number[],
): AnalyzerPacket {
  const bytes = new Uint8Array(4);
  bytes.set(payload.slice(0, 4));
  return {
    idx,
    indexList: [idx],
    time: BigInt(idx * 10),
    style: "",
    channel,
    protocol,
    payload: bytes,
  };
}

// A UART character rides in payload[3]; an I2C message carries flags in
// payload[2] (AfterStart | TransactionEnd | Ack = 0x23) and its address in
// payload[3].
function populate(runtime: AnalyzerRuntime) {
  runtime.session.onPacketsArrived([
    pkt(0, ProtocolType.UART, 0, [0, 0, 0, 0x48]), // 'H'
    pkt(1, ProtocolType.UART, 0, [0, 0, 0, 0x69]), // 'i'
    pkt(2, ProtocolType.UART, 0, [0, 0, 0, 0x0a]), // '\n' -> "Hi"
    pkt(3, ProtocolType.I2C, 16, [0, 0, 0x23, 0x50]), // one I2C message
    // idx 4 is skipped -> a dropped-packet indicator row on every plugin
    pkt(5, ProtocolType.UART, 0, [0, 0, 0, 0x41]), // 'A'
    pkt(6, ProtocolType.UART, 0, [0, 0, 0, 0x0a]), // '\n' -> "A"
  ]);
}

function buildRuntime(): AnalyzerRuntime {
  const runtime = new AnalyzerRuntime();
  runtime.session.addTab(
    runtime.pluginRepository
      .getById("uart")!
      .create(
        runtime.session.generatePluginId("uart"),
        "UART A",
        runtime.pluginRepository.getById("uart")!.createDefaultSettings(),
      ),
  );
  runtime.session.addTab(
    runtime.pluginRepository
      .getById("i2c")!
      .create(runtime.session.generatePluginId("i2c"), "I2C A", null),
  );
  return runtime;
}

const triggerConfig: SerializedTrigger = {
  masterPluginId: "raw",
  mode: "single",
  condition: "channel == 1",
  windows: {
    raw: { pre: 50, post: 50 },
    "uart-0": { pre: 25, post: 75 },
    "i2c-1": { pre: 10, post: 10 },
  },
};

describe("session serializer round-trip", () => {
  it("preserves every tab's data through serialize -> deserialize -> import", () => {
    const source = buildRuntime();
    populate(source);
    // Configure the trigger after populating so history stays filled.
    restoreTrigger(source, triggerConfig);

    const beforePlugins = source.session.getAll().map((p) => p.exportState());
    const beforeTrigger = snapshotTrigger(source);

    const bytes = serializeSession(source);
    const parsed = deserializeSession(bytes);

    const target = new AnalyzerRuntime();
    const firstId = importSession(target, parsed);

    const afterPlugins = target.session.getAll().map((p) => p.exportState());

    expect(target.session.getAll().map((p) => p.id)).toEqual([
      "raw",
      "uart-0",
      "i2c-1",
    ]);
    expect(firstId).toBe("raw");
    expect(afterPlugins).toEqual(beforePlugins);
    expect(snapshotTrigger(target)).toEqual(beforeTrigger);
  });

  it("keeps a restored payload with data (I2C message + UART line survive)", () => {
    const source = buildRuntime();
    populate(source);

    const bytes = serializeSession(source);
    const target = new AnalyzerRuntime();
    importSession(target, deserializeSession(bytes));

    const uart = target.session
      .get("uart-0")!
      .exportState()
      .packets.filter((p: any) => !p.indicator);
    expect(uart.map((p: any) => p.payload)).toEqual(["Hi", "A"]);

    const i2c = target.session
      .get("i2c-1")!
      .exportState()
      .packets.filter((p: any) => !p.indicator);
    expect(i2c).toHaveLength(1);
    expect((i2c[0] as any).address).toBe(0x28); // 0x50 >> 1
  });

  it("does not re-issue an imported plugin id from generatePluginId", () => {
    const source = buildRuntime();
    const bytes = serializeSession(source);
    const target = new AnalyzerRuntime();
    importSession(target, deserializeSession(bytes));

    // Highest imported suffix was uart-0 / i2c-1, so the next id must be >= 2.
    expect(target.session.generatePluginId("uart")).toBe("uart-2");
  });

  it("rejects an unknown format version", () => {
    const bytes = zipSync({
      "manifest.json": strToU8(
        JSON.stringify({ formatVersion: 999, exportedAt: "", tabOrder: [] }),
      ),
    });
    expect(() => deserializeSession(bytes)).toThrow(/version/i);
  });

  it("rejects an archive with no manifest", () => {
    const bytes = zipSync({ "trigger.json": strToU8("{}") });
    expect(() => deserializeSession(bytes)).toThrow(/manifest/i);
  });
});
