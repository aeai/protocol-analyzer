import { MutableRingBuffer, RingBuffer } from "../../sdk";
import { FilterModel, MatchingFilterModel } from "../../sdk/filter";
import { Signal } from "../../sdk/Signal";

export type TriggerState = "armed" | "triggered" | "stopped" | "disabled";

export interface TriggerConfigurable {
  onTrigger: Signal<void>;
  filter: FilterModel;
  Rearm(): void;
  setEnabled(enabled: boolean): void;
  DetachExternalTrigger(): void;
  AttachExternalTrigger(signal: Signal<void>);
  Resize(preTriggerSize: number, postTriggerSize: number);
}

export class TriggerEngine<T> implements TriggerConfigurable {
  private preTriggerBuffer: RingBuffer<T> = null;
  private postTriggerBuffer: RingBuffer<T> = null;
  private state: TriggerState = "disabled";
  public triggerControlLocal: boolean = false;
  private readonly onTriggerSource = Signal.create<void>();
  private unsubscribeTrigger: () => void;
  public get status(): TriggerState {
    return this.state;
  }
  public get onTrigger(): Signal<void> {
    return this.onTriggerSource.signal;
  }
  public get filter(): FilterModel {
    return this.triggerFilter;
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

  public AttachExternalTrigger(signal: Signal<void>) {
    this.unsubscribeTrigger?.();
    this.triggerControlLocal = false;
    this.unsubscribeTrigger = signal.subscribe(() => {
      this.state = "triggered";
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
          this.onTriggerSource.trigger();
        }
        break;
      case "triggered":
        this.postTriggerBuffer.push(packet);
        if (this.postTriggerBuffer.count === this.postTriggerBuffer.capacity) {
          for (let index = 0; index < this.preTriggerBuffer.count; index++) {
            this.addPackage(this.preTriggerBuffer.get(index));
          }
          for (let index = 0; index < this.postTriggerBuffer.count; index++) {
            this.addPackage(this.postTriggerBuffer.get(index));
          }
          this.preTriggerBuffer.clear();
          this.postTriggerBuffer.clear();
          this.state = "stopped";
        }
        break;
    }
  }
  constructor(
    private triggerFilter: MatchingFilterModel<T>,
    private addPackage: (packet: T) => void,
  ) {}
}
