import {
  AnalyzerPacket,
  decodeTime,
  encodeTime,
  FilteredRingBuffer,
  makeIndicator,
  MutableRingBuffer,
  SerializedRowBase,
  TimeSeries,
} from "../../../sdk";
import { MatchingFilterModel } from "../../../sdk/filter/FilterModel";
import { TriggerEngine } from "../../system";

export interface UartLinePacket {
  idx: number;
  indexList: number[];
  time: bigint;
  style: string;
  receive: boolean;
  payload: string;
}

export interface SerializedUartRow extends SerializedRowBase {
  receive?: boolean;
  payload?: string;
}

export function encodeUartRow(row: UartLinePacket): SerializedUartRow {
  const ts = row as unknown as TimeSeries;
  const base: SerializedUartRow = {
    idx: row.idx,
    indexList: [...row.indexList],
    time: encodeTime(row.time),
    style: row.style,
  };
  if (ts.indicator) {
    base.indicator = ts.indicator;
    return base;
  }
  base.receive = row.receive;
  base.payload = row.payload;
  return base;
}

export function decodeUartRow(row: SerializedUartRow): UartLinePacket {
  if (row.indicator) {
    return {
      idx: row.idx,
      indexList: [...row.indexList],
      time: decodeTime(row.time),
      style: row.style,
      indicator: row.indicator,
    } as unknown as UartLinePacket;
  }
  return {
    idx: row.idx,
    indexList: [...row.indexList],
    time: decodeTime(row.time),
    style: row.style,
    receive: row.receive ?? false,
    payload: row.payload ?? "",
  };
}

export class UartData {
  private readonly history: MutableRingBuffer<UartLinePacket>;
  private readonly filteredBuffer: FilteredRingBuffer<UartLinePacket>;
  public triggerEngine: TriggerEngine<UartLinePacket>;
  private readonly currentRxLine: UartLinePacket = {
    idx: 0,
    indexList: [],
    time: null,
    style: "",
    receive: true,
    payload: "",
  };
  private readonly currentTxLine: UartLinePacket = {
    idx: 0,
    indexList: [],
    time: null,
    style: "",
    receive: false,
    payload: "",
  };
  public get count(): number {
    let c = this.filteredBuffer.count;
    if (this.triggerEngine.status === "disabled") {
      if (this.currentRxLine.time != null) {
        c++;
      }
      if (this.currentTxLine.time != null) {
        c++;
      }
    }
    return c;
  }

  constructor(
    public readonly capacity: number = 100,
    private delimiter: string,
    private maxLineLength: number,
    filterModel: MatchingFilterModel<UartLinePacket>,
    triggerFilter: MatchingFilterModel<UartLinePacket>,
  ) {
    if (capacity <= 0) {
      throw new Error("UartData capacity must be greater than zero");
    }
    (this, this.currentRxLine);
    this.history = new MutableRingBuffer<UartLinePacket>(capacity);
    this.filteredBuffer = new FilteredRingBuffer(1000, filterModel);
    this.filteredBuffer.source = this.history;
    this.triggerEngine = new TriggerEngine(triggerFilter, (x: UartLinePacket) =>
      this.addPackage(x),
    );
  }
  private addPackage(line: UartLinePacket) {
    this.history.push(line);
    this.filteredBuffer.push(line);
  }
  public pushIndicator(message: string, time: bigint) {
    const row = makeIndicator(message, time, "drop") as unknown as UartLinePacket;
    this.history.push(row);
    this.filteredBuffer.push(row);
  }
  public exportRows(): SerializedUartRow[] {
    const rows: SerializedUartRow[] = [];
    for (let i = 0; i < this.history.count; i++) {
      rows.push(encodeUartRow(this.history.get(i)));
    }
    return rows;
  }
  public importRows(rows: SerializedUartRow[]) {
    this.clear();
    for (const row of rows) {
      this.history.push(decodeUartRow(row));
    }
    // filteredBuffer is repopulated when the display filter re-applies (setFilter).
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
        line.idx = rawPacket.idx;
      }
      line.payload = line.payload + c;
      line.indexList.push(rawPacket.idx);
    }
  }
  public clear() {
    this.history.clear();
    this.filteredBuffer.clear();
    this.currentRxLine.idx = 0;
    this.currentRxLine.indexList = [];
    this.currentRxLine.time = null;
    this.currentRxLine.style = "";
    this.currentRxLine.payload = "";
    this.currentTxLine.idx = 0;
    this.currentTxLine.indexList = [];
    this.currentTxLine.time = null;
    this.currentTxLine.style = "";
    this.currentTxLine.payload = "";
  }
  private finishLine(line: UartLinePacket) {
    const pckt: UartLinePacket = {
      idx: line.idx,
      indexList: [...line.indexList],
      receive: line.receive,
      time: line.time,
      style: line.style,
      payload: line.payload,
    };
    this.triggerEngine.onPacket(pckt);
    line.indexList = [];
    line.time = null;
    line.style = "";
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
