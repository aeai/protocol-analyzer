import { MatchingFilterModel } from "./filter/FilterModel";
import { TimeSeries } from "./AnalyzerPacket";

export interface RingBuffer<T> {
  count: number;
  capacity: number;
  push(item: T);
  get(idx: number): T;
  clear(): void;
  dispose(): void;
}

export class ReadOnlyRingBufferView<T> implements RingBuffer<T> {
  constructor(private readonly owner: RingBuffer<T>) {}
  clear(): void {
    throw new Error("Can't clear a read only ring buffer!");
  }
  dispose(): void {}

  public get count(): number {
    return this.owner.count;
  }
  public get capacity(): number {
    return this.owner.capacity;
  }
  public push(_item: T) {
    throw new Error("Can't push item to a read only ring buffer!");
  }

  public get(idx: number): T {
    return this.owner.get(idx);
  }
}

export class FilteredRingBuffer<T> implements RingBuffer<T> {
  private readonly buffer: MutableRingBuffer<T>;
  private readonly unsubscribeFilter: () => void;
  private baseSource: RingBuffer<T> = null;
  public set source(bs: RingBuffer<T>) {
    this.baseSource = bs;
    this.repopulate();
  }
  public get source(): RingBuffer<T> {
    return this.baseSource;
  }
  constructor(
    public readonly capacity: number = 100,
    public filter: MatchingFilterModel<T>,
  ) {
    this.buffer = new MutableRingBuffer<T>(capacity);
    this.repopulate();
    this.unsubscribeFilter = this.filter.onFilterChanged.subscribe(() => {
      this.repopulate();
    });
  }
  clear(): void {
    this.buffer.clear();
  }

  private repopulate() {
    this.buffer.clear();
    if (this.baseSource != null) {
      for (let index = 0; index < this.baseSource.count; index++) {
        this.push(this.baseSource.get(index));
      }
    }
  }
  public get count(): number {
    return this.buffer.count;
  }

  public push(item: T) {
    if ((item as unknown as TimeSeries).indicator || this.filter.isMatching(item)) {
      this.buffer.push(item);
    }
  }

  public get(idx: number): T {
    return this.buffer.get(idx);
  }

  public dispose() {
    this.unsubscribeFilter();
  }
}

export class MutableRingBuffer<T> implements RingBuffer<T> {
  private readonly buffer: Array<T | undefined>;
  private head: number = 0;
  public count: number = 0;

  constructor(public readonly capacity: number = 100) {
    if (capacity <= 0) {
      throw new Error("RingBuffer capacity must be greater than zero");
    }

    this.buffer = new Array<T | undefined>(capacity);
  }

  public push(item: T) {
    if (this.count < this.capacity) {
      this.count++;
    }
    this.buffer[this.head] = item;
    this.head = (this.head + 1) % this.capacity;
  }
  public clear() {
    this.head = 0;
    this.count = 0;
    this.buffer.fill(undefined);
  }
  public get(idx: number): T {
    if (idx < 0 || idx >= this.count) {
      throw new RangeError("RingBuffer index out of range");
    }
    const start = this.count < this.capacity ? 0 : this.head;
    return this.buffer[(start + idx) % this.capacity]!;
  }
  public dispose() {}
}
