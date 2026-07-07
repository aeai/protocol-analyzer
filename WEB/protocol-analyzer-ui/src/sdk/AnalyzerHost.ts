import { Signal } from "./Signal";

export interface SelectionChannel {
  readonly onChanged: Signal<number[]>;
  readonly selected: number[];
  select(indexList: number[]): void;
}

export interface AnalyzerHost {
  readonly selection: SelectionChannel;
  requestRender(): void;
}
