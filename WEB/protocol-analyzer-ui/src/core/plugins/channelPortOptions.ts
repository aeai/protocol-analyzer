import { ChannelPort, ProtocolType } from "../../sdk";

export const CUSTOM_CHANNEL_KEY = "__custom";
export const NOT_ATTACHED_KEY = "__not_attached";
export const ALL_CHANNELS_KEY = "__all";

export function portsFor(
  ports: readonly ChannelPort[],
  protocol: ProtocolType,
): ChannelPort[] {
  return ports.filter((port) => port.protocol === protocol);
}

export function findUartPort(
  ports: readonly ChannelPort[],
  rx: number | null,
  tx: number | null,
): ChannelPort | undefined {
  if (rx === null && tx === null) {
    return undefined;
  }
  const uartPorts = portsFor(ports, ProtocolType.UART);
  const exact = uartPorts.find(
    (port) =>
      (rx === null || port.channels.rx === rx) &&
      (tx === null || port.channels.tx === tx),
  );
  return exact;
}

export function findI2cPort(
  ports: readonly ChannelPort[],
  channel: number | null,
): ChannelPort | undefined {
  if (channel === null) {
    return undefined;
  }
  return portsFor(ports, ProtocolType.I2C).find(
    (port) => port.channels.bus === channel,
  );
}

export function uartSelectionKey(
  ports: readonly ChannelPort[],
  rx: number | null,
  tx: number | null,
): string {
  return findUartPort(ports, rx, tx)?.key ?? NOT_ATTACHED_KEY;
}

export function i2cSelectionKey(
  ports: readonly ChannelPort[],
  channel: number | null,
): string {
  if (channel === null) {
    return ALL_CHANNELS_KEY;
  }
  return findI2cPort(ports, channel)?.key ?? NOT_ATTACHED_KEY;
}

export function uartNotAttachedLabel(
  rx: number | null,
  tx: number | null,
): string {
  if (rx === null && tx === null) {
    return "No channel selected";
  }
  const parts: string[] = [];
  if (rx !== null) parts.push(`RX ${rx}`);
  if (tx !== null) parts.push(`TX ${tx}`);
  return `Channel ${parts.join(" / ")} (not attached)`;
}

export function i2cNotAttachedLabel(channel: number): string {
  return `Channel ${channel} (not attached)`;
}

export function applyUartPort(
  port: ChannelPort,
  rxEnabled: boolean,
  txEnabled: boolean,
): { rxChannel: number | null; txChannel: number | null } {
  return {
    rxChannel: rxEnabled ? (port.channels.rx ?? null) : null,
    txChannel: txEnabled ? (port.channels.tx ?? null) : null,
  };
}

export function parseNullableChannel(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return null;
  }
  return parsed;
}
