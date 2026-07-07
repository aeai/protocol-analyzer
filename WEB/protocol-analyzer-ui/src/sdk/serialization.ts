import { IndicatorInfo } from "./AnalyzerPacket";

export interface SerializedPlugin {
  protocolId: string;
  instanceId: string;
  friendlyName: string;
  settings: unknown;
  filter: string;
  packets: unknown[];
}

export interface SerializedRowBase {
  idx: number;
  indexList: number[];
  time: string;
  style: string;
  indicator?: IndicatorInfo;
}

export function encodeTime(time: bigint): string {
  return time.toString();
}

export function decodeTime(value: string): bigint {
  return BigInt(value);
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) {
    out += b.toString(16).padStart(2, "0");
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : "0" + hex;
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}
