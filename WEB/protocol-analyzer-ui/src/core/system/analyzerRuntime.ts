import {
  RingBuffer,
  AnalyzerPacket,
  MutableRingBuffer,
  ReadOnlyRingBufferView,
} from "../../sdk";
import { AnalyzerHost } from "../../sdk/AnalyzerHost";
import { AnalyzerPlugin } from "../../sdk/AnalyzerPlugin";
import { Signal } from "../../sdk/Signal";
import { PluginRepository } from "../plugins/PluginRepository";
import { CaptureSession } from "./CaptureSession";

export class AnalyzerRuntime {
  public readonly packets: RingBuffer<AnalyzerPacket> =
    new MutableRingBuffer<AnalyzerPacket>(10_000);
  public readonly pluginRepository = new PluginRepository();
  public readonly cmdTranslator: CommandTranslator = new CommandTranslator();
  public readonly session: CaptureSession = new CaptureSession(
    this.cmdTranslator,
  );
  constructor() {
    this.session.addTab(
      this.pluginRepository.getById("raw").create("raw", "Raw", null),
    );
  }
}

export function createAnalyzerHost(
  runtime: AnalyzerRuntime,
  requestRender: () => void,
): AnalyzerHost {
  return {
    packets: new ReadOnlyRingBufferView(runtime.packets),
    requestRender,
  };
}

export const PING_MSG = 0xa0;
export const PONG_MSG = 0xf0;
export const COMMAND_MSG = 0xcf;
export const DATA_MSG = 0xab;

export enum CommandType {
  UNKNOWN = 0,
  CONTROL_REGISTER = 1,
}
export type ComandResponse =
  | { type: CommandType.CONTROL_REGISTER; captureRunning: boolean }
  | { type: CommandType.UNKNOWN };

export class CommandTranslator {
  public sendCommand: (data: Uint8Array | ArrayBuffer) => boolean;

  private readonly onCommandSource = Signal.create<ComandResponse>();

  public get onCommand(): Signal<ComandResponse> {
    return this.onCommandSource.signal;
  }

  public enableCapture(enabled: boolean) {
    const data = new Uint8Array(2);
    data[0] = 1;
    data[1] = enabled ? 1 : 0;
    this.sendCommand(data);
  }
  public refreshControlRegister() {
    const data = new Uint8Array(1);
    data[0] = 2;
    this.sendCommand(data);
    console.log("Refresh control register");
  }
  public sendPong() {
    const data = new Uint8Array(1);
    data[0] = PONG_MSG;
    this.sendCommand(data);
  }
  public parseCommandEvent(data: Uint8Array) {
    const type = data[1];
    switch (type) {
      case CommandType.CONTROL_REGISTER:
        this.onCommandSource.trigger({
          type: CommandType.CONTROL_REGISTER,
          captureRunning: (data[5] & 0x01) !== 0,
        });
        break;
      default:
        break;
    }
  }
}
