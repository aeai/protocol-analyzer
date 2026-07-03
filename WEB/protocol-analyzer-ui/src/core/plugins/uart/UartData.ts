import {
  AnalyzerPacket,
  FilteredRingBuffer,
  MutableRingBuffer,
} from "../../../sdk";
import { FilterModel } from "../../../sdk/filter/FilterModel";

export interface UartLinePacket {
  idx: bigint;
  time: bigint;
  receive: boolean;
  payload: string;
}

export class UartData {
  private readonly history: MutableRingBuffer<UartLinePacket>;
  private readonly filteredBuffer: FilteredRingBuffer<UartLinePacket>;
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
    let c = this.filteredBuffer.count;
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
    filterModel: FilterModel<UartLinePacket>,
  ) {
    if (capacity <= 0) {
      throw new Error("UartData capacity must be greater than zero");
    }
    (this, this.currentRxLine);
    this.history = new MutableRingBuffer<UartLinePacket>(capacity);
    this.filteredBuffer = new FilteredRingBuffer(1000, filterModel);
    this.filteredBuffer.source = this.history;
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
  public clear() {
    this.history.clear();
    this.filteredBuffer.clear();
  }
  private finishLine(line: UartLinePacket) {
    const pckt: UartLinePacket = {
      idx: line.idx,
      receive: line.receive,
      time: line.time,
      payload: line.payload,
    };
    this.history.push(pckt);
    this.filteredBuffer.push(pckt);
    line.idx++;
    line.time = null;
    line.payload = "";
  }

  public get(idx: number): UartLinePacket {
    if (idx < 0 || idx >= this.count) {
      throw new RangeError("UartData index out of range");
    }
    if (idx < this.filteredBuffer.count) {
      return this.filteredBuffer.get(idx);
    }

    const pending: UartLinePacket[] = [];
    if (this.currentRxLine.time != null) {
      pending.push(this.currentRxLine);
    }
    if (this.currentTxLine.time != null) {
      pending.push(this.currentTxLine);
    }
    pending.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
    return pending[idx - this.filteredBuffer.count];
  }
}
