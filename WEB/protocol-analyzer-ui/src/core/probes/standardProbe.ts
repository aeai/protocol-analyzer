import { CommandTranslator, UCMD_SET_STANDARD_PROBE } from "../system";
import { ChannelPort } from "../../sdk/ChannelPort";
import { ProtocolType } from "../../sdk/AnalyzerPacket";
import { I2CChannel, UartChannel, UartParity } from "./channel";
import { Probe, ProbeFactory, ProbeType } from "./probe";

export const UART_RECORD_SIZE = 8;
export const I2C_RECORD_SIZE = 2;
export const STANDARD_PROBE_COMMAND_SIZE =
  2 + 2 * UART_RECORD_SIZE + 2 * I2C_RECORD_SIZE;

export const UART_FLAG_RX_ENABLED = 1 << 0;
export const UART_FLAG_TX_ENABLED = 1 << 1;
export const UART_FLAG_TWO_STOP_BITS = 1 << 2;
export const UART_FLAG_PARITY_ENABLED = 1 << 3;
export const UART_FLAG_MANUAL_BAUD = 1 << 4;
export const I2C_FLAG_ENABLED = 1 << 0;

export const CHANNEL_ABSENT = 0xff;
export const CHANNEL_MAX = 32;

function channelByte(index: number): number {
  return index >= CHANNEL_MAX || index < 0 ? CHANNEL_ABSENT : index;
}

export class StandardProbe implements Probe {
  friendlyName: string = "Standard Probe";
  readonly type: ProbeType = ProbeType.Standard;
  enabled: boolean = true;
  readonly Uart1rx: UartChannel;
  readonly Uart2rx: UartChannel;
  readonly Uart1tx: UartChannel;
  readonly Uart2tx: UartChannel;
  readonly I2c1: I2CChannel;
  readonly I2c2: I2CChannel;
  readonly estimatedBaud = new Map<number, number>();

  constructor(
    public readonly slot: number,
    public readonly id: string,
    uart1RxChannel: number,
    uart1TxChannel: number,
    uart2RxChannel: number,
    uart2TxChannel: number,
    I2c1Channel: number,
    I2c2Channel: number,
  ) {
    this.Uart1rx = new UartChannel(uart1RxChannel);
    this.Uart2rx = new UartChannel(uart2RxChannel);
    this.Uart1tx = new UartChannel(uart1TxChannel);
    this.Uart2tx = new UartChannel(uart2TxChannel);
    this.I2c1 = new I2CChannel(I2c1Channel);
    this.I2c2 = new I2CChannel(I2c2Channel);
    console.log(
      "Standard Probe attached: channels: ",
      uart1RxChannel,
      uart1TxChannel,
      uart2RxChannel,
      uart2TxChannel,
      I2c1Channel,
      I2c2Channel,
    );
  }

  private writeUartPair(
    view: DataView,
    offset: number,
    rx: UartChannel,
    tx: UartChannel,
  ) {
    let flags = 0;
    if (this.enabled && rx.enabled) flags |= UART_FLAG_RX_ENABLED;
    if (this.enabled && tx.enabled) flags |= UART_FLAG_TX_ENABLED;
    if (rx.stopBitCount === 2) flags |= UART_FLAG_TWO_STOP_BITS;
    if (rx.parity !== UartParity.None) flags |= UART_FLAG_PARITY_ENABLED;
    if (rx.baud > 0) flags |= UART_FLAG_MANUAL_BAUD;

    view.setUint8(offset + 0, channelByte(rx.index));
    view.setUint8(offset + 1, channelByte(tx.index));
    view.setUint8(offset + 2, flags);
    view.setUint8(offset + 3, rx.dataBitCount);
    view.setUint32(offset + 4, rx.baud > 0 ? rx.baud : 0);
  }

  private writeI2c(view: DataView, offset: number, channel: I2CChannel) {
    view.setUint8(offset + 0, channelByte(channel.index));
    view.setUint8(
      offset + 1,
      this.enabled && channel.enabled ? I2C_FLAG_ENABLED : 0,
    );
  }

  public describePorts(): ChannelPort[] {
    const prefix = `S${this.slot + 1} ${this.friendlyName}`;
    const valid = (index: number) =>
      index >= 0 && index < CHANNEL_MAX ? index : undefined;

    const uart = (n: number, rx: UartChannel, tx: UartChannel): ChannelPort => ({
      key: `S${this.slot + 1}:uart:${n}`,
      label: `${prefix} · UART ${n}`,
      protocol: ProtocolType.UART,
      channels: { rx: valid(rx.index), tx: valid(tx.index) },
    });
    const i2c = (n: number, channel: I2CChannel): ChannelPort => ({
      key: `S${this.slot + 1}:i2c:${n}`,
      label: `${prefix} · I2C ${n}`,
      protocol: ProtocolType.I2C,
      channels: { bus: valid(channel.index) },
    });

    return [
      uart(1, this.Uart1rx, this.Uart1tx),
      uart(2, this.Uart2rx, this.Uart2tx),
      i2c(1, this.I2c1),
      i2c(2, this.I2c2),
    ].filter(
      (port) =>
        port.channels.rx !== undefined ||
        port.channels.tx !== undefined ||
        port.channels.bus !== undefined,
    );
  }

  public setEstimatedBaud(channel: number, baud: number) {
    if (baud > 0) {
      this.estimatedBaud.set(channel, baud);
    } else {
      this.estimatedBaud.delete(channel);
    }
  }

  public setEnabled(enabled: boolean, translator: CommandTranslator) {
    this.enabled = enabled;
    this.apply(translator);
  }

  public apply(translator: CommandTranslator) {
    const data = new Uint8Array(STANDARD_PROBE_COMMAND_SIZE);
    const view = new DataView(data.buffer);

    view.setUint8(0, UCMD_SET_STANDARD_PROBE);
    view.setUint8(1, this.slot);

    const uart1 = 2;
    const uart2 = uart1 + UART_RECORD_SIZE;
    const i2c1 = uart2 + UART_RECORD_SIZE;
    const i2c2 = i2c1 + I2C_RECORD_SIZE;

    this.writeUartPair(view, uart1, this.Uart1rx, this.Uart1tx);
    this.writeUartPair(view, uart2, this.Uart2rx, this.Uart2tx);
    this.writeI2c(view, i2c1, this.I2c1);
    this.writeI2c(view, i2c2, this.I2c2);

    translator.sendCommand(data);
  }
}

export const StandardProbeFactory: ProbeFactory = {
  type: ProbeType.Standard,
  create: function (slot: number, id: string, data: Uint8Array): Probe {
    return new StandardProbe(
      slot,
      id,
      data[1],
      data[2],
      data[4],
      data[5],
      data[7],
      data[9],
    );
  },
};
