import { AnalyzerPacket } from "./AnalyzerPacket";
import { RingBuffer } from "./RingBuffer";
import { Signal } from "./Signal";

export interface SelectionChannel {
  readonly onChanged: Signal<number[]>;
  readonly selected: number[];
  select(indexList: number[]): void;
}

export interface AnalyzerHost {
  readonly packets: RingBuffer<AnalyzerPacket>;
  readonly selection: SelectionChannel;
  requestRender(): void;
}
