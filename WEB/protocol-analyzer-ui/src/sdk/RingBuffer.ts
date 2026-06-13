export class RingBuffer<T> {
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

  public get(idx: number): T {
    if (idx < 0 || idx >= this.count) {
      throw new RangeError("RingBuffer index out of range");
    }
    const start = this.count < this.capacity ? 0 : this.head;
    return this.buffer[(start + idx) % this.capacity]!;
  }
}
