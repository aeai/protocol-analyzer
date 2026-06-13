export enum ProtocolType {
  UNKNOWN = 0,
  UART = 1,
  I2C = 2,
  CAN = 3,
}

export function protocolTypeFromNumber(value: number): ProtocolType {
  return ProtocolType[value] !== undefined
    ? (value as ProtocolType)
    : ProtocolType.UNKNOWN;
}

export interface AnalyzerPacket {
  id: string;
  idx: bigint;
  time: bigint;
  channel: number;
  protocol: ProtocolType;
  payload: Uint8Array;
}
