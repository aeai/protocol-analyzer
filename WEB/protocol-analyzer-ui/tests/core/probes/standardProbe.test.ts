import { describe, expect, it } from "vitest";
import { UartParity } from "../../../src/core/probes/channel";
import {
  CHANNEL_ABSENT,
  I2C_FLAG_ENABLED,
  I2C_RECORD_SIZE,
  STANDARD_PROBE_COMMAND_SIZE,
  StandardProbe,
  UART_FLAG_MANUAL_BAUD,
  UART_FLAG_PARITY_ENABLED,
  UART_FLAG_RX_ENABLED,
  UART_FLAG_TWO_STOP_BITS,
  UART_FLAG_TX_ENABLED,
  UART_RECORD_SIZE,
} from "../../../src/core/probes/standardProbe";
import { CommandTranslator } from "../../../src/core/system/analyzerRuntime";

const UART1_OFFSET = 2;
const UART2_OFFSET = UART1_OFFSET + UART_RECORD_SIZE;
const I2C1_OFFSET = UART2_OFFSET + UART_RECORD_SIZE;
const I2C2_OFFSET = I2C1_OFFSET + I2C_RECORD_SIZE;

function capture(probe: StandardProbe): DataView {
  const translator = new CommandTranslator();
  let sent: Uint8Array | null = null;

  translator.sendCommand = (data) => {
    sent = data as Uint8Array;
    return true;
  };

  probe.apply(translator);

  if (sent === null) {
    throw new Error("apply() did not send a command");
  }

  const bytes = sent as Uint8Array;
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function fullProbe(): StandardProbe {
  return new StandardProbe(1, "probe-a", 0, 1, 2, 3, 4, 5);
}

function allChannelsOn(): StandardProbe {
  const probe = fullProbe();
  probe.Uart1rx.enabled = true;
  probe.Uart1tx.enabled = true;
  probe.Uart2rx.enabled = true;
  probe.Uart2tx.enabled = true;
  probe.I2c1.enabled = true;
  probe.I2c2.enabled = true;
  return probe;
}

describe("StandardProbe.apply", () => {
  it("emits a fixed size command carrying the opcode and slot", () => {
    const view = capture(fullProbe());

    expect(view.byteLength).toBe(STANDARD_PROBE_COMMAND_SIZE);
    expect(view.byteLength).toBe(22);
    expect(view.getUint8(0)).toBe(4);
    expect(view.getUint8(1)).toBe(1);
  });

  it("writes channel indexes in probe field order", () => {
    const view = capture(fullProbe());

    expect(view.getUint8(UART1_OFFSET + 0)).toBe(0);
    expect(view.getUint8(UART1_OFFSET + 1)).toBe(1);
    expect(view.getUint8(UART2_OFFSET + 0)).toBe(2);
    expect(view.getUint8(UART2_OFFSET + 1)).toBe(3);
    expect(view.getUint8(I2C1_OFFSET)).toBe(4);
    expect(view.getUint8(I2C2_OFFSET)).toBe(5);
  });

  it("packs uart settings from the rx channel and enables per direction", () => {
    const probe = fullProbe();
    probe.Uart1rx.enabled = true;
    probe.Uart1tx.enabled = false;
    probe.Uart1rx.baud = 115200;
    probe.Uart1rx.dataBitCount = 7;
    probe.Uart1rx.stopBitCount = 2;
    probe.Uart1rx.parity = UartParity.Even;

    const view = capture(probe);

    expect(view.getUint8(UART1_OFFSET + 2)).toBe(
      UART_FLAG_RX_ENABLED |
        UART_FLAG_TWO_STOP_BITS |
        UART_FLAG_PARITY_ENABLED |
        UART_FLAG_MANUAL_BAUD,
    );
    expect(view.getUint8(UART1_OFFSET + 3)).toBe(7);
    expect(view.getUint32(UART1_OFFSET + 4)).toBe(115200);
  });

  it("sets only the tx bit when rx is disabled", () => {
    const probe = fullProbe();
    probe.Uart1rx.enabled = false;
    probe.Uart1tx.enabled = true;

    const view = capture(probe);

    expect(view.getUint8(UART1_OFFSET + 2) & UART_FLAG_RX_ENABLED).toBe(0);
    expect(view.getUint8(UART1_OFFSET + 2) & UART_FLAG_TX_ENABLED).toBe(
      UART_FLAG_TX_ENABLED,
    );
  });

  it("reports automatic baud as a zero baud with the manual flag cleared", () => {
    const probe = fullProbe();
    probe.Uart1rx.baud = 0;

    const view = capture(probe);

    expect(view.getUint8(UART1_OFFSET + 2) & UART_FLAG_MANUAL_BAUD).toBe(0);
    expect(view.getUint32(UART1_OFFSET + 4)).toBe(0);
  });

  it("marks parity disabled only when the parity type is none", () => {
    const probe = fullProbe();
    probe.Uart1rx.parity = UartParity.None;
    probe.Uart2rx.parity = UartParity.Odd;

    const view = capture(probe);

    expect(view.getUint8(UART1_OFFSET + 2) & UART_FLAG_PARITY_ENABLED).toBe(0);
    expect(view.getUint8(UART2_OFFSET + 2) & UART_FLAG_PARITY_ENABLED).toBe(
      UART_FLAG_PARITY_ENABLED,
    );
  });

  it("collapses out of range channel indexes to the absent marker", () => {
    const probe = new StandardProbe(0, "probe-c", 0, 0xff, 32, 200, 0xff, 31);

    const view = capture(probe);

    expect(view.getUint8(UART1_OFFSET + 0)).toBe(0);
    expect(view.getUint8(UART1_OFFSET + 1)).toBe(CHANNEL_ABSENT);
    expect(view.getUint8(UART2_OFFSET + 0)).toBe(CHANNEL_ABSENT);
    expect(view.getUint8(UART2_OFFSET + 1)).toBe(CHANNEL_ABSENT);
    expect(view.getUint8(I2C1_OFFSET)).toBe(CHANNEL_ABSENT);
    expect(view.getUint8(I2C2_OFFSET)).toBe(31);
  });

  it("still serializes settings for channels the hardware cannot reach", () => {
    const probe = new StandardProbe(0, "probe-d", 0xff, 0xff, 0xff, 0xff, 4, 5);
    probe.Uart2rx.baud = 9600;
    probe.Uart2rx.dataBitCount = 5;
    probe.I2c2.enabled = true;

    const view = capture(probe);

    expect(view.getUint32(UART2_OFFSET + 4)).toBe(9600);
    expect(view.getUint8(UART2_OFFSET + 3)).toBe(5);
    expect(view.getUint8(I2C2_OFFSET + 1)).toBe(I2C_FLAG_ENABLED);
  });

  it("encodes i2c enable state per channel", () => {
    const probe = fullProbe();
    probe.I2c1.enabled = true;
    probe.I2c2.enabled = false;

    const view = capture(probe);

    expect(view.getUint8(I2C1_OFFSET + 1)).toBe(I2C_FLAG_ENABLED);
    expect(view.getUint8(I2C2_OFFSET + 1)).toBe(0);
  });

  it("is enabled by default", () => {
    expect(fullProbe().enabled).toBe(true);
  });

  it("clears every channel enable bit while the probe is disabled", () => {
    const probe = allChannelsOn();
    probe.enabled = false;

    const view = capture(probe);

    const enableBits = UART_FLAG_RX_ENABLED | UART_FLAG_TX_ENABLED;
    expect(view.getUint8(UART1_OFFSET + 2) & enableBits).toBe(0);
    expect(view.getUint8(UART2_OFFSET + 2) & enableBits).toBe(0);
    expect(view.getUint8(I2C1_OFFSET + 1)).toBe(0);
    expect(view.getUint8(I2C2_OFFSET + 1)).toBe(0);
  });

  it("keeps decoder settings intact while the probe is disabled", () => {
    const probe = allChannelsOn();
    probe.Uart1rx.baud = 115200;
    probe.Uart1rx.dataBitCount = 7;
    probe.Uart1rx.stopBitCount = 2;
    probe.Uart1rx.parity = UartParity.Even;
    probe.enabled = false;

    const view = capture(probe);
    const settingBits =
      UART_FLAG_TWO_STOP_BITS | UART_FLAG_PARITY_ENABLED | UART_FLAG_MANUAL_BAUD;

    expect(view.getUint8(UART1_OFFSET + 2) & settingBits).toBe(settingBits);
    expect(view.getUint8(UART1_OFFSET + 3)).toBe(7);
    expect(view.getUint32(UART1_OFFSET + 4)).toBe(115200);
  });

  it("restores the channel enable bits when the probe is enabled again", () => {
    const probe = allChannelsOn();
    probe.Uart1tx.enabled = false;
    probe.I2c2.enabled = false;

    probe.enabled = false;
    capture(probe);
    probe.enabled = true;

    const view = capture(probe);

    expect(view.getUint8(UART1_OFFSET + 2) & UART_FLAG_RX_ENABLED).toBe(
      UART_FLAG_RX_ENABLED,
    );
    expect(view.getUint8(UART1_OFFSET + 2) & UART_FLAG_TX_ENABLED).toBe(0);
    expect(view.getUint8(I2C1_OFFSET + 1)).toBe(I2C_FLAG_ENABLED);
    expect(view.getUint8(I2C2_OFFSET + 1)).toBe(0);
  });
});

describe("StandardProbe.setEnabled", () => {
  it("stores the flag and sends a single standard probe command", () => {
    const probe = allChannelsOn();
    const translator = new CommandTranslator();
    const sent: Uint8Array[] = [];

    translator.sendCommand = (data) => {
      sent.push(data as Uint8Array);
      return true;
    };

    probe.setEnabled(false, translator);

    expect(probe.enabled).toBe(false);
    expect(sent).toHaveLength(1);
    expect(sent[0][0]).toBe(4);
    expect(sent[0][UART1_OFFSET + 2] & UART_FLAG_RX_ENABLED).toBe(0);
  });
});
