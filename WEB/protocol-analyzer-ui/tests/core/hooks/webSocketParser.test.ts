import { describe, expect, it } from "vitest";
import {
  bytesToLong,
  parseEventBuffer,
  parseEventChunk,
} from "../../../src/core/hooks/webSocketParser";
import { ProtocolType } from "../../../src/sdk/AnalyzerPacket";

describe("bytesToLong", () => {
  it("returns 0n for an empty array", () => {
    expect(bytesToLong(new Uint8Array([]))).toBe(0n);
  });

  it("reads a single byte", () => {
    expect(bytesToLong(new Uint8Array([0x2a]))).toBe(42n);
  });

  it("reads multi-byte values big-endian (most significant byte first)", () => {
    expect(bytesToLong(new Uint8Array([0x01, 0x00]))).toBe(256n);
    expect(bytesToLong(new Uint8Array([0xff, 0xff]))).toBe(65535n);
  });

  it("reads the full 48-bit (6-byte) timestamp range exactly", () => {
    const bytes = new Uint8Array([0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
    expect(bytesToLong(bytes)).toBe(281474976710655n); // 2**48 - 1
  });
});

// Builds a 16-byte event: byte0 = protocol<<5, byte1 = channel,
// bytes 2-5 = 32-bit big-endian index, bytes 6-11 = 48-bit big-endian
// timestamp, bytes 12-15 = payload.
function buildChunk(opts: {
  protocol: number;
  channel: number;
  index: number[]; // 4 bytes, MSB first
  timestamp: number[]; // 6 bytes, MSB first
  payload: number[]; // 4 bytes
}): Uint8Array {
  const chunk = new Uint8Array(16);
  chunk[0] = (opts.protocol & 0x07) << 5;
  chunk[1] = opts.channel;
  chunk.set(opts.index, 2);
  chunk.set(opts.timestamp, 6);
  chunk.set(opts.payload, 12);
  return chunk;
}

describe("parseEventChunk", () => {
  it("decodes protocol, channel, index, timestamp and payload at the right offsets", () => {
    const chunk = buildChunk({
      protocol: 1, // UART
      channel: 7,
      index: [0x00, 0x00, 0x00, 0x2a], // 42
      timestamp: [0x00, 0x00, 0x00, 0x00, 0x01, 0x00], // 256
      payload: [0xde, 0xad, 0xbe, 0xef],
    });

    const { event, time } = parseEventChunk(chunk, 0n);

    expect(event.protocol).toBe(ProtocolType.UART);
    expect(event.channel).toBe(7);
    expect(event.idx).toBe(42);
    expect(event.indexList).toEqual([42]);
    expect(time).toBe(2560n); // absolute timestamp: 256 ticks * 10ns
    expect(Array.from(event.payload)).toEqual([0xde, 0xad, 0xbe, 0xef]);
  });

  it("reads a full 32-bit index without sign overflow", () => {
    // Regression guard: bit 31 set must stay positive (was broken by <<).
    const chunk = buildChunk({
      protocol: 0,
      channel: 0,
      index: [0xff, 0xff, 0xff, 0xff], // 2**32 - 1
      timestamp: [0, 0, 0, 0, 0, 0],
      payload: [0, 0, 0, 0],
    });

    expect(parseEventChunk(chunk, 0n).event.idx).toBe(4294967295);
  });

  it("reads all 6 timestamp bytes including the least-significant byte", () => {
    const chunk = buildChunk({
      protocol: 0,
      channel: 0,
      index: [0, 0, 0, 0],
      timestamp: [0x00, 0x00, 0x00, 0x00, 0x01, 0xab], // 0x1AB = 427
      payload: [0, 0, 0, 0],
    });

    expect(parseEventChunk(chunk, 0n).time).toBe(0x1abn * 10n); // ticks * 10ns
  });

  it("derives the protocol from the top 3 bits of byte 0", () => {
    const chunk = buildChunk({
      protocol: 2, // I2C
      channel: 3,
      index: [0, 0, 0, 0],
      timestamp: [0, 0, 0, 0, 0, 0],
      payload: [0, 0, 0, 0],
    });

    expect(parseEventChunk(chunk, 0n).event.protocol).toBe(ProtocolType.I2C);
  });
});

describe("parseEventBuffer", () => {
  it("splits a marker-prefixed buffer into 16-byte events", () => {
    const a = buildChunk({
      protocol: 1,
      channel: 1,
      index: [0, 0, 0, 100],
      timestamp: [0, 0, 0, 0, 0, 1],
      payload: [0, 0, 0, 0],
    });
    const b = buildChunk({
      protocol: 2,
      channel: 2,
      index: [0, 0, 0, 101],
      timestamp: [0, 0, 0, 0, 0, 2],
      payload: [0, 0, 0, 0],
    });
    // First byte is the bundle marker (0xAB), skipped by the parser.
    const buffer = new Uint8Array([0xab, ...a, ...b]);

    const { events } = parseEventBuffer(buffer, 0n);

    expect(events).toHaveLength(2);
    expect(events[0].idx).toBe(100);
    expect(events[0].channel).toBe(1);
    expect(events[1].idx).toBe(101);
    expect(events[1].channel).toBe(2);
  });

  it("returns an empty array for an empty buffer", () => {
    expect(parseEventBuffer(new Uint8Array([]), 0n).events).toEqual([]);
  });
});
