type SignalSource<T> = {
  readonly signal: Signal<T>;
  readonly trigger: (args: T) => void;
};

export class Signal<T> {
  private readonly listeners = new Set<(param: T) => void>();

  public subscribe(callback: (param: T) => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  private trigger(param: T) {
    for (const listener of this.listeners) {
      listener(param);
    }
  }
  private constructor() {}
  public static create<T>(): SignalSource<T> {
    const signal = new Signal<T>();

    return {
      signal,
      trigger: (args: T) => signal.trigger(args),
    };
  }
}
