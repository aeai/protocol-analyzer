import { Signal } from "../../sdk/Signal";

export class SelectionBus {
  private readonly src = Signal.create<number[]>();
  private _selected: number[] = [];

  public get onChanged(): Signal<number[]> {
    return this.src.signal;
  }

  public get selected(): number[] {
    return this._selected;
  }

  public select(indexList: number[]) {
    this._selected = indexList;
    this.src.trigger(indexList);
  }

  public clear() {
    this.select([]);
  }
}
