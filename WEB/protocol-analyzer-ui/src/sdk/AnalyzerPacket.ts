export enum ProtocolType {
  UNKNOWN = 0,
  UART = 1,
  I2C = 2,
  CAN = 3,

  //keep this at the end
  RAW = 128,
}

export function protocolTypeFromNumber(value: number): ProtocolType {
  return ProtocolType[value] !== undefined
    ? (value as ProtocolType)
    : ProtocolType.UNKNOWN;
}

export interface TimeSeries {
  idx: number;
  indexList: number[];
  time: bigint;
  style: string;
}

export interface AnalyzerPacket {
  idx: number;
  indexList: number[];
  time: bigint;
  style: string;
  channel: number;
  protocol: ProtocolType;
  payload: Uint8Array;
}
