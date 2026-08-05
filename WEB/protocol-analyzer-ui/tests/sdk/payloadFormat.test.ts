import { describe, expect, it } from "vitest";
import {
  PayloadFormatSetting,
  asciiChar,
  formatByte,
  formatPayload,
  reverseBits,
} from "../../src/sdk/payloadFormat";

describe("reverseBits", () => {
  it("mirrors the bits of a byte", () => {
    expect(reverseBits(0x01)).toBe(0x80);
    expect(reverseBits(0x80)).toBe(0x01);
    expect(reverseBits(0xf0)).toBe(0x0f);
    expect(reverseBits(0x48)).toBe(0x12);
  });

  it("leaves symmetric values untouched", () => {
    expect(reverseBits(0x00)).toBe(0x00);
    expect(reverseBits(0xff)).toBe(0xff);
  });
});

describe("asciiChar", () => {
  it("passes printable characters through", () => {
    expect(asciiChar(0x20)).toBe(" ");
    expect(asciiChar(0x48)).toBe("H");
    expect(asciiChar(0x7e)).toBe("~");
  });

  it("replaces non-printable characters with a dot", () => {
    expect(asciiChar(0x00)).toBe(".");
    expect(asciiChar(0x0a)).toBe(".");
    expect(asciiChar(0x7f)).toBe(".");
    expect(asciiChar(0xff)).toBe(".");
  });
});

describe("formatByte", () => {
  it("renders hex as two uppercase digits", () => {
    expect(formatByte(0x0a, "hex", false)).toBe("0A");
    expect(formatByte(0xde, "hex", false)).toBe("DE");
  });

  it("renders binary as eight digits", () => {
    expect(formatByte(0x48, "bin", false)).toBe("01001000");
    expect(formatByte(0x00, "bin", false)).toBe("00000000");
  });

  it("renders ascii", () => {
    expect(formatByte(0x48, "ascii", false)).toBe("H");
    expect(formatByte(0x00, "ascii", false)).toBe(".");
  });

  it("treats the combined format as hex per byte", () => {
    expect(formatByte(0x48, "hexAscii", false)).toBe("48");
  });

  it("applies bit reversal in every format", () => {
    expect(formatByte(0x48, "hex", true)).toBe("12");
    expect(formatByte(0x48, "bin", true)).toBe("00010010");
    expect(formatByte(0x01, "ascii", true)).toBe(".");
    expect(formatByte(0x0a, "ascii", true)).toBe("P");
  });
});

describe("formatPayload", () => {
  const hello = [0x48, 0x65, 0x6c];

  it("joins hex bytes with spaces", () => {
    expect(formatPayload(hello, { format: "hex", reversed: false })).toBe(
      "48 65 6C",
    );
  });

  it("joins binary bytes with spaces", () => {
    expect(formatPayload([0x48, 0x00], { format: "bin", reversed: false })).toBe(
      "01001000 00000000",
    );
  });

  it("renders ascii contiguously", () => {
    expect(formatPayload(hello, { format: "ascii", reversed: false })).toBe(
      "Hel",
    );
  });

  it("renders the combined hex + ascii layout", () => {
    expect(formatPayload(hello, { format: "hexAscii", reversed: false })).toBe(
      "48 65 6C  |Hel|",
    );
  });

  it("applies bit reversal", () => {
    expect(formatPayload(hello, { format: "hex", reversed: true })).toBe(
      "12 A6 36",
    );
  });

  it("returns an empty string for an empty payload", () => {
    expect(formatPayload([], { format: "hexAscii", reversed: false })).toBe("");
  });

  it("accepts a Uint8Array", () => {
    expect(
      formatPayload(new Uint8Array([0xde, 0xad]), {
        format: "hex",
        reversed: false,
      }),
    ).toBe("DE AD");
  });
});

describe("PayloadFormatSetting", () => {
  it("defaults to hex without bit reversal", () => {
    const setting = new PayloadFormatSetting();
    expect(setting.format).toBe("hex");
    expect(setting.reversed).toBe(false);
    expect(setting.options).toEqual({ format: "hex", reversed: false });
  });

  it("changes the format", () => {
    const setting = new PayloadFormatSetting();
    setting.setFormat("ascii");
    expect(setting.format).toBe("ascii");
    expect(setting.reversed).toBe(false);
  });

  it("toggles bit reversal without losing the format", () => {
    const setting = new PayloadFormatSetting();
    setting.setFormat("bin");
    setting.toggleReversed();
    expect(setting.options).toEqual({ format: "bin", reversed: true });
    setting.toggleReversed();
    expect(setting.options).toEqual({ format: "bin", reversed: false });
  });

  it("keeps instances independent", () => {
    const a = new PayloadFormatSetting();
    const b = new PayloadFormatSetting();
    a.setFormat("hexAscii");
    expect(b.format).toBe("hex");
  });
});
