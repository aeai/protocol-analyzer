import { ProtocolType } from "../../sdk";

export interface ProbeChannel {
  index: number;
  type: ProtocolType;
  enabled: boolean;
}

export class I2CChannel implements ProbeChannel {
  readonly type: ProtocolType = ProtocolType.I2C;
  enabled: boolean = false;
  constructor(public readonly index: number) {}
}

export enum UartParity {
  None,
  Odd,
  Even,
}

export class UartChannel implements ProbeChannel {
  readonly type: ProtocolType = ProtocolType.UART;
  baud: number = 0;
  stopBitCount: 1 | 2 = 1;
  dataBitCount: 5 | 6 | 7 | 8 | 9 = 8;
  parity: UartParity = UartParity.None;
  enabled: boolean = false;
  constructor(public readonly index: number) {}
}
