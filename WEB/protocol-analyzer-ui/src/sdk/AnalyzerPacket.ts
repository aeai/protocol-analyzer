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

export type IndicatorVariant = "drop" | "info" | "milestone";

export interface IndicatorInfo {
  message: string;
  variant?: IndicatorVariant;
}

export interface TimeSeries {
  idx: number;
  indexList: number[];
  time: bigint;
  style: string;
  indicator?: IndicatorInfo;
}

export interface IndicatorRow extends TimeSeries {
  indicator: IndicatorInfo;
}

export function makeIndicator(
  message: string,
  time: bigint,
  variant: IndicatorVariant = "info",
): IndicatorRow {
  return {
    idx: 0,
    indexList: [],
    time,
    style: "",
    indicator: { message, variant },
  };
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
