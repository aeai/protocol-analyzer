import { AnalyzerPacket, MutableRingBuffer } from "../../../sdk";

export interface UartLinePacket {
  idx: bigint;
  time: bigint;
  receive: boolean;
  payload: string;
}

export class UartData {
  private readonly history: MutableRingBuffer<UartLinePacket>;
  private readonly currentRxLine: UartLinePacket = {
    idx: 0n,
    time: null,
    receive: true,
    payload: "",
  };
  private readonly currentTxLine: UartLinePacket = {
    idx: 0n,
    time: null,
    receive: false,
    payload: "",
  };
  public get count(): number {
    let c = this.history.count;
    if (this.currentRxLine.time != null) {
      c++;
    }
    if (this.currentTxLine.time != null) {
      c++;
    }
    return c;
  }

  constructor(
    public readonly capacity: number = 100,
    private delimiter: string,
    private maxLineLength: number,
    public showDirection: boolean,
  ) {
    if (capacity <= 0) {
      throw new Error("UartData capacity must be greater than zero");
    }
    (this, this.currentRxLine);
    this.history = new MutableRingBuffer<UartLinePacket>(capacity);
  }

  public addCharacter(rawPacket: AnalyzerPacket, rx: boolean) {
    let line = rx ? this.currentRxLine : this.currentTxLine;
    let c: string = String.fromCharCode(rawPacket.payload[3]);
    if (
      c === this.delimiter ||
      (line.payload.length != 0 && line.payload.length === this.maxLineLength)
    ) {
      this.finishLine(line);
    } else {
      if (line.time === null) {
        line.time = rawPacket.time;
      }
      line.payload = line.payload + c;
    }
  }

  private finishLine(line: UartLinePacket) {
    const pckt: UartLinePacket = {
      idx: line.idx,
      receive: line.receive,
      time: line.time,
      payload: line.payload,
    };

    this.history.push(pckt);
    line.idx++;
    line.time = null;
    line.payload = "";
  }

  public get(idx: number): UartLinePacket {
    if (idx < 0 || idx >= this.count) {
      throw new RangeError("UartData index out of range");
    }
    if (idx < this.history.count) {
      return this.history.get(idx);
    }
    if (this.currentRxLine.time != null && this.currentTxLine.time != null) {
      if (idx === this.history.count) {
        if (this.currentRxLine.time < this.currentTxLine.time) {
          return this.currentRxLine;
        } else {
          return this.currentTxLine;
        }
      } else {
        if (this.currentRxLine.time > this.currentTxLine.time) {
          return this.currentRxLine;
        } else {
          return this.currentTxLine;
        }
      }
    }
  }
}
