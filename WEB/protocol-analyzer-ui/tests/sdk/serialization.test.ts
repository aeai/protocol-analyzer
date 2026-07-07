import { describe, expect, it } from "vitest";
import {
  bytesToHex,
  decodeTime,
  encodeTime,
  hexToBytes,
} from "../../src/sdk/serialization";

describe("time encoding", () => {
  it("round-trips a bigint through a string", () => {
    const t = 281474976710655n; // 2**48 - 1
    expect(decodeTime(encodeTime(t))).toBe(t);
  });

  it("round-trips zero", () => {
    expect(decodeTime(encodeTime(0n))).toBe(0n);
  });
});

describe("byte encoding", () => {
  it("round-trips a byte array through hex", () => {
    const bytes = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0x00, 0x0f]);
    expect(Array.from(hexToBytes(bytesToHex(bytes)))).toEqual(
      Array.from(bytes),
    );
  });

  it("encodes each byte as two lowercase hex digits", () => {
    expect(bytesToHex(new Uint8Array([0x00, 0x0a, 0xff]))).toBe("000aff");
  });

  it("round-trips an empty array", () => {
    expect(hexToBytes(bytesToHex(new Uint8Array([])))).toEqual(
      new Uint8Array([]),
    );
  });
});
