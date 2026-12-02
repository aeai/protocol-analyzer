import { AnalyzerHost } from "../../sdk/AnalyzerHost";
import { AnalyzerPlugin } from "../../sdk/AnalyzerPlugin";
import { Signal } from "../../sdk/Signal";
import { ChannelPort } from "../../sdk/ChannelPort";
import { bytesToLong } from "../hooks/webSocketParser";
import { PluginRepository } from "../plugins/PluginRepository";
import { Probe, ProbeType } from "../probes";
import { ProbeRepository } from "../probes/ProbeRepository";
import type { StandardProbe } from "../probes/standardProbe";
import { CaptureSession, ControlRegister } from "./CaptureSession";

export class AnalyzerRuntime {
  public readonly pluginRepository = new PluginRepository();
  public readonly cmdTranslator: CommandTranslator = new CommandTranslator();
  public readonly probeRepository = new ProbeRepository();
  private readonly onProbeAttachedSource = Signal.create<Probe>();

  public get onProbeAttached(): Signal<Probe> {
    return this.onProbeAttachedSource.signal;
  }
  public readonly session: CaptureSession = new CaptureSession(
    this.cmdTranslator,
  );

  readonly probes: (Probe | null)[] = [null, null, null, null];

  public getChannelPorts(): ChannelPort[] {
    return this.probes.flatMap((probe) => probe?.describePorts() ?? []);
  }

  constructor() {
    this.session.addTab(
      this.pluginRepository.getById("raw").create("raw", "Raw", null),
    );
    this.cmdTranslator.onCommand.subscribe((cr: ComandResponse) => {
      if (cr === null) {
        return false;
      }
      if (cr.type === CommandType.UART_STATUS) {
        for (const probe of this.probes) {
          if (probe?.type === ProbeType.Standard) {
            (probe as StandardProbe).setEstimatedBaud(cr.channel, cr.baud);
          }
        }
        return;
      }
      if (cr.type !== CommandType.PROBE_ATTACHED) {
        return false;
      }
      if (cr.slot < 0 || cr.slot >= this.probes.length) {
        console.warn("Probe attached to an unknown slot:", cr.slot);
        return;
      }
      const factory = this.probeRepository.getByType(cr.probeType);
      if (!factory) {
        console.warn("No probe factory registered for type:", cr.probeType);
        return;
      }
      const probe = factory.create(cr.slot, cr.id, cr.probeData);
      this.probes[cr.slot] = probe;
      this.onProbeAttachedSource.trigger(probe);
    });
  }
}

export function createAnalyzerHost(
  runtime: AnalyzerRuntime,
  requestRender: () => void,
): AnalyzerHost {
  return {
    selection: runtime.session.selection,
    requestRender,
  };
}
//MSG type
export const PING_MSG = 0xa0;
export const PONG_MSG = 0xf0;
export const COMMAND_MSG = 0xcf;
export const DATA_MSG = 0xab;

//Command message subtype
const UCMD_CAPTURE_SET = 1;
const UCMD_GET_CONTROL_REGISTER = 2;
const UCMD_QUERY_PROBES = 3;
export const UCMD_SET_STANDARD_PROBE = 4;

//response type
export enum CommandType {
  UNKNOWN = 0,
  CONTROL_REGISTER = 1,
  PROBE_ATTACHED = 2,
  UART_STATUS = 3,
}
export type ComandResponse =
  | { type: CommandType.CONTROL_REGISTER; register: ControlRegister }
  | {
      type: CommandType.PROBE_ATTACHED;
      slot: number;
      probeType: ProbeType;
      id: string;
      probeData: Uint8Array;
    }
  | { type: CommandType.UART_STATUS; channel: number; baud: number }
  | { type: CommandType.UNKNOWN };

export function bytesToUuid(data: Uint8Array, offset = 0): string {
  if (data.length < offset + 16) {
    throw new Error("Not enough bytes for a UUID");
  }

  const hex = Array.from(data.subarray(offset, offset + 16), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export class CommandTranslator {
  public sendCommand: (data: Uint8Array | ArrayBuffer) => boolean;

  private readonly onCommandSource = Signal.create<ComandResponse>();

  public get onCommand(): Signal<ComandResponse> {
    return this.onCommandSource.signal;
  }

  public enableCapture(enabled: boolean) {
    const data = new Uint8Array(2);
    data[0] = UCMD_CAPTURE_SET;
    data[1] = enabled ? 1 : 0;
    this.sendCommand(data);
  }

  public QueryProbes() {
    const data = new Uint8Array(1);
    data[0] = UCMD_QUERY_PROBES;
    this.sendCommand(data);
    console.log("Query ports");
  }

  public refreshControlRegister() {
    const data = new Uint8Array(1);
    data[0] = UCMD_GET_CONTROL_REGISTER;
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
          register: { captureRunning: (data[5] & 0x01) !== 0 },
        });
        break;
      case CommandType.PROBE_ATTACHED: {
        const len = data[35];
        const rawProbeType = bytesToUuid(data, 3);
        const probeType = (Object.values(ProbeType) as string[]).includes(
          rawProbeType,
        )
          ? (rawProbeType as ProbeType)
          : ProbeType.Unknown;
        this.onCommandSource.trigger({
          type: CommandType.PROBE_ATTACHED,
          slot: data[2],
          probeType: probeType,
          id: bytesToUuid(data, 19),
          probeData: data.subarray(36, 36 + len),
        });
        break;
      }
      case CommandType.UART_STATUS:
        this.onCommandSource.trigger({
          type: CommandType.UART_STATUS,
          channel: data[2],
          baud: Number(bytesToLong(data.slice(3, 7))),
        });
        break;
      default:
        break;
    }
  }
}
