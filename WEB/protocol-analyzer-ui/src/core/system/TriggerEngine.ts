import { makeIndicator, MutableRingBuffer, RingBuffer, TimeSeries } from "../../sdk";
import { FilterModel, MatchingFilterModel } from "../../sdk/filter";
import { Signal } from "../../sdk/Signal";

export type TriggerState = "armed" | "triggered" | "stopped" | "disabled";
export type TriggerMode = "single" | "continuous";

export interface TriggerBufferState {
  state: TriggerState;
  isMaster: boolean;
  continuous: boolean;
  preCount: number;
  preCapacity: number;
  postCount: number;
  postCapacity: number;
}

export interface TriggerConfigurable {
  onTrigger: Signal<number[]>;
  onFlush: Signal<void>;
  filter: FilterModel;
  bufferState: TriggerBufferState;
  Rearm(): void;
  Reset(): void;
  setMode(mode: TriggerMode): void;
  setEnabled(enabled: boolean): void;
  DetachExternalTrigger(): void;
  AttachExternalTrigger(master: TriggerConfigurable);
  Resize(preTriggerSize: number, postTriggerSize: number);
}

export class TriggerEngine<
  T extends TimeSeries,
> implements TriggerConfigurable {
  private preTriggerBuffer: RingBuffer<T> = null;
  private postTriggerBuffer: RingBuffer<T> = null;
  private state: TriggerState = "disabled";
  private continuous: boolean = false;
  public triggerControlLocal: boolean = false;
  private readonly onTriggerSource = Signal.create<number[]>();
  private readonly onFlushSource = Signal.create<void>();
  private triggeredIndexList: number[];
  private unsubscribeTrigger: () => void;
  public get status(): TriggerState {
    return this.state;
  }
  public get onTrigger(): Signal<number[]> {
    return this.onTriggerSource.signal;
  }
  public get onFlush(): Signal<void> {
    return this.onFlushSource.signal;
  }
  public get filter(): FilterModel {
    return this.triggerFilter;
  }
  public get bufferState(): TriggerBufferState {
    return {
      state: this.state,
      isMaster: this.state !== "disabled" && this.triggerControlLocal,
      continuous: this.continuous,
      preCount: this.preTriggerBuffer?.count ?? 0,
      preCapacity: this.preTriggerBuffer?.capacity ?? 0,
      postCount: this.postTriggerBuffer?.count ?? 0,
      postCapacity: this.postTriggerBuffer?.capacity ?? 0,
    };
  }

  public setMode(mode: TriggerMode) {
    this.continuous = mode === "continuous";
  }

  public setEnabled(enabled: boolean) {
    this.state = enabled ? "armed" : "disabled";
    if (this.state === "disabled") {
      this.DetachExternalTrigger();
    }
    this.preTriggerBuffer?.clear();
    this.postTriggerBuffer?.clear();
  }
  public DetachExternalTrigger(): void {
    this.unsubscribeTrigger?.();
    this.unsubscribeTrigger = null;
    this.triggerControlLocal = true;
  }

  public AttachExternalTrigger(master: TriggerConfigurable) {
    this.unsubscribeTrigger?.();
    this.triggerControlLocal = false;
    const unsubTrigger = master.onTrigger.subscribe((indexes) => {
      this.state = "triggered";
      this.triggeredIndexList = [...indexes];
    });
    const unsubFlush = master.onFlush.subscribe(() => {
      if (this.state === "triggered") {
        this.flush();
        this.state = "armed";
      }
    });
    this.unsubscribeTrigger = () => {
      unsubTrigger();
      unsubFlush();
    };
  }

  public Rearm() {
    if (this.continuous) {
      return;
    }
    this.state = "armed";
    this.preTriggerBuffer?.clear();
    this.postTriggerBuffer?.clear();
    this.triggeredIndexList = [];
  }

  // Drop any buffered/in-flight capture and return to a clean armed slate,
  // preserving configuration (mode, master/follower wiring, window sizes).
  // Called on capture stop/start so a session never inherits stale packets.
  public Reset() {
    if (this.state !== "disabled") {
      this.state = "armed";
    }
    this.preTriggerBuffer?.clear();
    this.postTriggerBuffer?.clear();
    this.triggeredIndexList = [];
  }

  public Resize(preTriggerSize: number, postTriggerSize: number) {
    if (
      preTriggerSize != -1 &&
      (this.preTriggerBuffer == null ||
        preTriggerSize != this.preTriggerBuffer.capacity)
    ) {
      this.preTriggerBuffer = new MutableRingBuffer<T>(preTriggerSize);
    }
    if (
      postTriggerSize != -1 &&
      (this.postTriggerBuffer == null ||
        postTriggerSize != this.postTriggerBuffer.capacity)
    ) {
      this.postTriggerBuffer = new MutableRingBuffer<T>(postTriggerSize);
    }
  }
  public onPacket(packet: T) {
    switch (this.state) {
      case "disabled":
        this.addPackage(packet);
        break;
      case "armed":
        this.preTriggerBuffer.push(packet);
        if (this.triggerControlLocal && this.triggerFilter.isMatching(packet)) {
          this.state = "triggered";
          this.triggeredIndexList = packet.indexList;
          //  packet.style = "trigger-row";
          this.onTriggerSource.trigger(packet.indexList);
        }
        break;
      case "triggered":
        if (this.continuous) {
          // "up to N": collect until the post window is full, then freeze the
          // content. Only the master decides when the window closes; followers
          // wait for its onFlush signal (see AttachExternalTrigger).
          if (this.postTriggerBuffer.count < this.postTriggerBuffer.capacity) {
            this.postTriggerBuffer.push(packet);
          }
          if (
            this.triggerControlLocal &&
            this.postTriggerBuffer.count === this.postTriggerBuffer.capacity
          ) {
            this.flush();
            this.state = "armed";
            this.onFlushSource.trigger();
          }
        } else {
          this.postTriggerBuffer.push(packet);
          if (
            this.postTriggerBuffer.count === this.postTriggerBuffer.capacity
          ) {
            this.flush();
            this.state = "stopped";
          }
        }
        break;
    }
  }

  private flush() {
    if (
      this.preTriggerBuffer.count === 0 &&
      this.postTriggerBuffer.count === 0
    ) {
      return;
    }
    const matched =
      this.bufferContainsTrigger(this.preTriggerBuffer) ||
      this.bufferContainsTrigger(this.postTriggerBuffer);
    for (let index = 0; index < this.preTriggerBuffer.count; index++) {
      const p = this.preTriggerBuffer.get(index);
      if (this.isTriggeredRow(p)) {
        p.style = "trigger-row";
      }
      this.addPackage(p);
    }
    if (!matched) {
      this.addPackage(this.makeTriggerIndicator());
    }
    for (let index = 0; index < this.postTriggerBuffer.count; index++) {
      const p = this.postTriggerBuffer.get(index);
      if (this.isTriggeredRow(p)) {
        p.style = "trigger-row";
      }
      this.addPackage(p);
    }
    this.preTriggerBuffer.clear();
    this.postTriggerBuffer.clear();
    this.triggeredIndexList = [];
  }
  private isTriggeredRow(packet: T): boolean {
    return packet.indexList.some((idx) => this.triggeredIndexList.includes(idx));
  }

  private bufferContainsTrigger(buffer: RingBuffer<T>): boolean {
    for (let index = 0; index < buffer.count; index++) {
      if (this.isTriggeredRow(buffer.get(index))) {
        return true;
      }
    }
    return false;
  }

  private makeTriggerIndicator(): T {
    const post = this.postTriggerBuffer;
    const pre = this.preTriggerBuffer;
    const time =
      post.count > 0
        ? post.get(0).time
        : pre.count > 0
          ? pre.get(pre.count - 1).time
          : 0n;
    return makeIndicator("⭑ Trigger", time, "trigger") as unknown as T;
  }

  constructor(
    private triggerFilter: MatchingFilterModel<T>,
    private addPackage: (packet: T) => void,
  ) {}
}
