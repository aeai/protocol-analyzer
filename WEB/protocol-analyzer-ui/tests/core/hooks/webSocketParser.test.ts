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

// Builds a 12-byte event: byte0 = protocol<<5, byte1 = channel,
// bytes 2-7 = 48-bit big-endian timestamp, bytes 8-11 = payload.
function buildChunk(opts: {
  protocol: number;
  channel: number;
  timestamp: number[]; // 6 bytes, MSB first
  payload: number[]; // 4 bytes
}): Uint8Array {
  const chunk = new Uint8Array(12);
  chunk[0] = (opts.protocol & 0x07) << 5;
  chunk[1] = opts.channel;
  chunk.set(opts.timestamp, 2);
  chunk.set(opts.payload, 8);
  return chunk;
}

describe("parseEventChunk", () => {
  it("decodes protocol, channel, timestamp and payload at the right offsets", () => {
    const chunk = buildChunk({
      protocol: 1, // UART
      channel: 7,
      timestamp: [0x00, 0x00, 0x00, 0x00, 0x01, 0x00], // 256
      payload: [0xde, 0xad, 0xbe, 0xef],
    });

    const packet = parseEventChunk(chunk, 42n);

    expect(packet.protocol).toBe(ProtocolType.UART);
    expect(packet.channel).toBe(7);
    expect(packet.time).toBe(256n);
    expect(Array.from(packet.payload)).toEqual([0xde, 0xad, 0xbe, 0xef]);
    expect(packet.idx).toBe(42n);
  });

  it("reads all 6 timestamp bytes including the least-significant byte (byte 7)", () => {
    // Regression guard for the off-by-one that dropped byte 7 (slice 2,7).
    const chunk = buildChunk({
      protocol: 0,
      channel: 0,
      timestamp: [0x00, 0x00, 0x00, 0x00, 0x01, 0xab], // 0x1AB = 427
      payload: [0, 0, 0, 0],
    });

    expect(parseEventChunk(chunk, 0n).time).toBe(0x1abn);
  });

  it("derives the protocol from the top 3 bits of byte 0", () => {
    const chunk = buildChunk({
      protocol: 2, // I2C
      channel: 3,
      timestamp: [0, 0, 0, 0, 0, 0],
      payload: [0, 0, 0, 0],
    });

    expect(parseEventChunk(chunk, 0n).protocol).toBe(ProtocolType.I2C);
  });
});

describe("parseEventBuffer", () => {
  it("splits a buffer into 12-byte events with incrementing idx", () => {
    const a = buildChunk({
      protocol: 1,
      channel: 1,
      timestamp: [0, 0, 0, 0, 0, 1],
      payload: [0, 0, 0, 0],
    });
    const b = buildChunk({
      protocol: 2,
      channel: 2,
      timestamp: [0, 0, 0, 0, 0, 2],
      payload: [0, 0, 0, 0],
    });
    const buffer = new Uint8Array([...a, ...b]);

    const packets = parseEventBuffer(buffer, 100n);

    expect(packets).toHaveLength(2);
    expect(packets[0].idx).toBe(100n);
    expect(packets[0].channel).toBe(1);
    expect(packets[1].idx).toBe(101n);
    expect(packets[1].channel).toBe(2);
  });

  it("returns an empty array for an empty buffer", () => {
    expect(parseEventBuffer(new Uint8Array([]), 0n)).toEqual([]);
  });
});
