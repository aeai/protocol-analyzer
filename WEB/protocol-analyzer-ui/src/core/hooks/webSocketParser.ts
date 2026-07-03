import { AnalyzerPacket, protocolTypeFromNumber } from "../../sdk";

// Wire format — single source of truth shared with the FPGA event struct
// (analyzer_pkg.sv) and the ESP32 packetizer. Each event is 12 bytes, MSB-first:
//   byte 0    : analyzer type (bits 7:5) + payload_length (bits 4:0)
//   byte 1    : channel
//   bytes 2-7 : timestamp (48-bit, big-endian)
//   bytes 8-11: payload (4 bytes)
export const EVENT_SIZE = 12;

export function bytesToLong(bytes: Uint8Array): bigint {
  let value = 0n;

  for (const b of bytes) {
    value = (value << 8n) | BigInt(b);
  }

  return value;
}

export function parseEventChunk(
  chunk: Uint8Array,
  idx: bigint,
): AnalyzerPacket {
  const protocolNum = (chunk[0] >> 5) & 0x07;
  const channel = chunk[1];
  const timestamp = bytesToLong(chunk.slice(2, 8));
  const payload = chunk.slice(8, 12);

  return {
    idx,
    time: timestamp,
    channel,
    protocol: protocolTypeFromNumber(protocolNum),
    payload,
  };
}

export function parseEventBuffer(
  data: Uint8Array,
  startIdx: bigint,
): AnalyzerPacket[] {
  const packets: AnalyzerPacket[] = [];
  let idx = startIdx;

  for (let i = 1; i < data.length; i += EVENT_SIZE) {
    packets.push(parseEventChunk(data.slice(i, i + EVENT_SIZE), idx));
    idx++;
  }

  return packets;
}
