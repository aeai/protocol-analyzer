export type PayloadFormat = "hex" | "bin" | "ascii" | "hexAscii";

export const PAYLOAD_FORMATS: PayloadFormat[] = [
  "hex",
  "bin",
  "ascii",
  "hexAscii",
];

const LABELS: Record<PayloadFormat, string> = {
  hex: "Hex",
  bin: "Binary",
  ascii: "ASCII",
  hexAscii: "Hex + ASCII",
};

export type PayloadFormatOptions = {
  format: PayloadFormat;
  reversed: boolean;
};

export function payloadFormatLabel(format: PayloadFormat): string {
  return LABELS[format];
}

export function reverseBits(byte: number): number {
  let value = byte & 0xff;
  value = ((value & 0xf0) >> 4) | ((value & 0x0f) << 4);
  value = ((value & 0xcc) >> 2) | ((value & 0x33) << 2);
  value = ((value & 0xaa) >> 1) | ((value & 0x55) << 1);
  return value;
}

export function asciiChar(byte: number): string {
  const value = byte & 0xff;
  return value >= 0x20 && value <= 0x7e ? String.fromCharCode(value) : ".";
}

export function formatByte(
  byte: number,
  format: PayloadFormat,
  reversed: boolean,
): string {
  const value = reversed ? reverseBits(byte) : byte & 0xff;
  switch (format) {
    case "bin":
      return value.toString(2).padStart(8, "0");
    case "ascii":
      return asciiChar(value);
    default:
      return value.toString(16).padStart(2, "0").toUpperCase();
  }
}

export function formatPayload(
  bytes: Iterable<number>,
  opts: PayloadFormatOptions,
): string {
  const list = Array.from(bytes);
  if (list.length === 0) return "";

  if (opts.format === "ascii") {
    return list.map((b) => formatByte(b, "ascii", opts.reversed)).join("");
  }

  const cells = list
    .map((b) => formatByte(b, opts.format, opts.reversed))
    .join(" ");

  if (opts.format !== "hexAscii") return cells;

  const text = list.map((b) => formatByte(b, "ascii", opts.reversed)).join("");
  return `${cells}  |${text}|`;
}

export class PayloadFormatSetting {
  private state: PayloadFormatOptions = { format: "hex", reversed: false };

  get options(): PayloadFormatOptions {
    return this.state;
  }

  get format(): PayloadFormat {
    return this.state.format;
  }

  get reversed(): boolean {
    return this.state.reversed;
  }

  setFormat(format: PayloadFormat): void {
    this.state = { ...this.state, format };
  }

  toggleReversed(): void {
    this.state = { ...this.state, reversed: !this.state.reversed };
  }
}
