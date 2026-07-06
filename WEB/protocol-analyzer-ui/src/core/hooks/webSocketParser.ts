import { AnalyzerPacket, protocolTypeFromNumber } from "../../sdk";

// Wire format — single source of truth shared with the FPGA event struct
// (analyzer_pkg.sv) and the ESP32 packetizer. Each event is 16 bytes, MSB-first:
//   byte 0     : analyzer type (bits 7:5) + payload_length (bits 4:0)
//   byte 1     : channel
//   bytes 2-5  : index (32-bit, big-endian)
//   bytes 6-11 : timestamp (48-bit, big-endian)
//   bytes 12-15: payload (4 bytes)
export const EVENT_SIZE = 16;

export function bytesToLong(bytes: Uint8Array): bigint {
  let value = 0n;

  for (const b of bytes) {
    value = (value << 8n) | BigInt(b);
  }

  return value;
}

export function parseEventChunk(
  chunk: Uint8Array,
  timeOffset: bigint,
): AnalyzerPacket {
  const protocolNum = (chunk[0] >> 5) & 0x07;
  const channel = chunk[1];
  const index = Number(bytesToLong(chunk.slice(2, 6)));
  let timestamp: bigint = bytesToLong(chunk.slice(6, 12)) * 10n; //value is in ns
  if (timeOffset != 0n) {
    timestamp = timestamp - timeOffset;
    if (timestamp < 0n) {
      console.log(timestamp);
    }
  }
  const payload = chunk.slice(12, 16);

  return {
    idx: index,
    time: timestamp,
    channel,
    protocol: protocolTypeFromNumber(protocolNum),
    payload,
  };
}

export function parseEventBuffer(
  data: Uint8Array,
  timeOffset: bigint,
): AnalyzerPacket[] {
  const packets: AnalyzerPacket[] = [];
  for (let i = 1; i < data.length; i += EVENT_SIZE) {
    const evt = parseEventChunk(data.slice(i, i + EVENT_SIZE), timeOffset);
    if (timeOffset === 0n) {
      timeOffset = evt.time;
    }
    packets.push(evt);
  }

  return packets;
}
