import { makeIndicator, MutableRingBuffer, RingBuffer, TimeSeries } from "../../sdk";
import { FilterModel, MatchingFilterModel } from "../../sdk/filter";
import { Signal } from "../../sdk/Signal";

export type TriggerState = "armed" | "triggered" | "stopped" | "disabled";

export interface TriggerBufferState {
  state: TriggerState;
  isMaster: boolean;
  preCount: number;
  preCapacity: number;
  postCount: number;
  postCapacity: number;
}

export interface TriggerConfigurable {
  onTrigger: Signal<number[]>;
  filter: FilterModel;
  bufferState: TriggerBufferState;
  Rearm(): void;
  setEnabled(enabled: boolean): void;
  DetachExternalTrigger(): void;
  AttachExternalTrigger(signal: Signal<number[]>);
  Resize(preTriggerSize: number, postTriggerSize: number);
}

export class TriggerEngine<
  T extends TimeSeries,
> implements TriggerConfigurable {
  private preTriggerBuffer: RingBuffer<T> = null;
  private postTriggerBuffer: RingBuffer<T> = null;
  private state: TriggerState = "disabled";
  public triggerControlLocal: boolean = false;
  private readonly onTriggerSource = Signal.create<number[]>();
  private triggeredIndexList: number[];
  private unsubscribeTrigger: () => void;
  public get status(): TriggerState {
    return this.state;
  }
  public get onTrigger(): Signal<number[]> {
    return this.onTriggerSource.signal;
  }
  public get filter(): FilterModel {
    return this.triggerFilter;
  }
  public get bufferState(): TriggerBufferState {
    return {
      state: this.state,
      isMaster: this.state !== "disabled" && this.triggerControlLocal,
      preCount: this.preTriggerBuffer?.count ?? 0,
      preCapacity: this.preTriggerBuffer?.capacity ?? 0,
      postCount: this.postTriggerBuffer?.count ?? 0,
      postCapacity: this.postTriggerBuffer?.capacity ?? 0,
    };
  }

  public setEnabled(enabled: boolean) {
    this.state = enabled ? "armed" : "disabled";
    if (this.state === "disabled") {
      this.DetachExternalTrigger();
    }
    this.preTriggerBuffer.clear();
    this.postTriggerBuffer.clear();
  }
  public DetachExternalTrigger(): void {
    this.unsubscribeTrigger?.();
    this.unsubscribeTrigger = null;
    this.triggerControlLocal = true;
  }

  public AttachExternalTrigger(signal: Signal<number[]>) {
    this.unsubscribeTrigger?.();
    this.triggerControlLocal = false;
    this.unsubscribeTrigger = signal.subscribe((indexes) => {
      this.state = "triggered";
      this.triggeredIndexList = [...indexes];
      console.log("triggering");
    });
  }

  public Rearm() {
    this.state = "armed";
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
        this.postTriggerBuffer.push(packet);
        if (this.postTriggerBuffer.count === this.postTriggerBuffer.capacity) {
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
          this.state = "stopped";
        }
        break;
    }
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
