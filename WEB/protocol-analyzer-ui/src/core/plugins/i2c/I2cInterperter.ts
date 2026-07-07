import {
  AnalyzerPacket,
  FilteredRingBuffer,
  makeIndicator,
  MutableRingBuffer,
} from "../../../sdk";
import { MatchingFilterModel } from "../../../sdk/filter";
import { TriggerEngine } from "../../system";

export type I2cAckState = "ack" | "nack" | "none";

export type I2cDirection = "read" | "write";
export type I2cMessageStatus =
  | "ok"
  | "pending"
  | "brk-start"
  | "brk-stop"
  | "restart"
  | "desync";

export type I2cByte = {
  data: number;
  ack: I2cAckState;
};

export interface I2cMessagePacket {
  idx: number;
  indexList: number[];
  time: bigint;
  read: boolean;
  style: string;
  address: number;
  addressAckState: I2cAckState;
  status: I2cMessageStatus;
  marginal: boolean;
  // Bitwise-OR of every raw flag byte (payload[2]) seen across this message.
  flags: number;
  payload: I2cByte[];
}

const enum I2cFlag {
  Ack = 1 << 0,
  TransactionEnd = 1 << 1,
  InterruptStartCondition = 1 << 2,
  InterruptStopCondition = 1 << 3,
  RepeatStartCondition = 1 << 4,
  AfterStart = 1 << 5,
  StartMarginal = 1 << 6,
  StopMarginal = 1 << 7,
}
function hasFlag(flags: number, flag: I2cFlag): boolean {
  return (flags & flag) !== 0;
}

export class I2cInterpreter {
  private readonly history: MutableRingBuffer<I2cMessagePacket>;
  private readonly filteredBuffer: FilteredRingBuffer<I2cMessagePacket>;
  private currentMessage: I2cMessagePacket = null;
  public triggerEngine: TriggerEngine<I2cMessagePacket>;
  public get count(): number {
    return (
      this.filteredBuffer.count +
      (this.currentMessage != null && this.triggerEngine.status === "disabled"
        ? 1
        : 0)
    );
  }

  constructor(
    public readonly capacity: number = 100,
    filterModel: MatchingFilterModel<I2cMessagePacket>,
    triggerModel: MatchingFilterModel<I2cMessagePacket>,
  ) {
    if (capacity <= 0) {
      throw new Error("I2cInterpreter capacity must be greater than zero");
    }
    this.history = new MutableRingBuffer<I2cMessagePacket>(capacity);
    this.filteredBuffer = new FilteredRingBuffer(1000, filterModel);
    this.filteredBuffer.source = this.history;
    this.triggerEngine = new TriggerEngine(
      triggerModel,
      (p: I2cMessagePacket) => {
        this.addPacketFromTrigger(p);
      },
    );
  }
  public clear() {
    this.history.clear();
    this.filteredBuffer.clear();
    this.currentMessage = null;
  }
  private addPacketFromTrigger(packet: I2cMessagePacket) {
    this.history.push(packet);
    this.filteredBuffer.push(packet);
  }
  public pushIndicator(message: string, time: bigint) {
    const row = makeIndicator(
      message,
      time,
      "drop",
    ) as unknown as I2cMessagePacket;
    this.history.push(row);
    this.filteredBuffer.push(row);
  }
  public addPacket(rawPacket: AnalyzerPacket) {
    const flags = rawPacket.payload[2];

    if (hasFlag(flags, I2cFlag.AfterStart)) {
      this.startMessage(rawPacket, flags);
    } else {
      if (this.currentMessage == null) {
        return;
      }
      this.currentMessage.indexList.push(rawPacket.idx);
      this.currentMessage.payload.push({
        data: rawPacket.payload[3],
        ack: hasFlag(flags, I2cFlag.Ack) ? "ack" : "nack",
      });
    }

    if (this.currentMessage == null) {
      return;
    }

    this.currentMessage.flags |= flags;

    if (hasFlag(flags, I2cFlag.TransactionEnd)) {
      this.finishMessage("ok");
    } else if (hasFlag(flags, I2cFlag.InterruptStartCondition)) {
      this.currentMessage.marginal = hasFlag(flags, I2cFlag.StartMarginal);
      this.finishMessage("brk-start");
    } else if (hasFlag(flags, I2cFlag.RepeatStartCondition)) {
      this.currentMessage.marginal = hasFlag(flags, I2cFlag.StartMarginal);
      this.finishMessage("restart");
    } else if (hasFlag(flags, I2cFlag.InterruptStopCondition)) {
      this.currentMessage.marginal = hasFlag(flags, I2cFlag.StopMarginal);
      this.finishMessage("brk-stop");
    }
  }

  private startMessage(rawPacket: AnalyzerPacket, flags: number) {
    //previous message didn't completed yet, but the fpga didn't flag it so most likely we lost data
    if (this.currentMessage != null) {
      this.finishMessage("desync");
    }
    this.currentMessage = {
      idx: rawPacket.idx,
      indexList: [rawPacket.idx],
      time: rawPacket.time,
      style: "",
      status: "pending",
      marginal: hasFlag(flags, I2cFlag.StartMarginal),
      address: rawPacket.payload[3] >> 1,
      addressAckState: hasFlag(flags, I2cFlag.Ack) ? "ack" : "nack",
      read: (rawPacket.payload[3] & 0x01) === 1,
      flags: flags,
      payload: [],
    };
  }

  private finishMessage(status: I2cMessageStatus) {
    this.currentMessage.status = status;
    //this.history.push(this.currentMessage);
    // this.filteredBuffer.push(this.currentMessage);
    this.triggerEngine.onPacket(this.currentMessage);
    this.currentMessage = null;
  }

  public get(idx: number): I2cMessagePacket {
    if (idx < 0 || idx >= this.count) {
      throw new RangeError("I2cInterpreter index out of range");
    }
    if (idx < this.filteredBuffer.count) {
      return this.filteredBuffer.get(idx);
    }
    return this.currentMessage;
  }
}
