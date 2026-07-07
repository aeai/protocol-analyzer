import {
  AnalyzerPacket,
  AnalyzerPlugin,
  MutableRingBuffer,
  RingBuffer,
} from "../../sdk";
import {
  ComandResponse,
  CommandTranslator,
  CommandType,
} from "./analyzerRuntime";
import { SelectionBus } from "./SelectionBus";

export class CaptureSession {
  private readonly pluginMap = new Map<string, AnalyzerPlugin>();
  public readonly packets: RingBuffer<AnalyzerPacket> =
    new MutableRingBuffer<AnalyzerPacket>(10_000);
  public readonly selection = new SelectionBus();
  private pluginArray: AnalyzerPlugin[] = [];
  private nextPluginIdx: number = 0;
  public packageCount: number = 0;
  private eventIndexTracker: number = 0;
  public droppedPackages: number = 0;
  public triggerSource: AnalyzerPlugin;
  public startTimestamp: bigint = 0n;

  public get captureEnabled(): boolean {
    const reg = this.lastCommandResponse;

    if (reg === null) {
      return false;
    }

    if (reg.type !== CommandType.CONTROL_REGISTER) {
      return false;
    }
    return reg.captureRunning;
  }

  private lastCommandResponse: ComandResponse = null;
  public getAll(): readonly AnalyzerPlugin[] {
    return this.pluginArray;
  }

  public get(viewId: string): AnalyzerPlugin | undefined {
    return this.pluginMap.get(viewId);
  }

  public addTab(plugin: AnalyzerPlugin) {
    this.pluginMap.set(plugin.id, plugin);
    this.pluginArray = Array.from(this.pluginMap.values());
  }

  public removeTab(id: string) {
    this.pluginMap.delete(id);
    this.pluginArray = Array.from(this.pluginMap.values());
  }

  public get activePluginCount(): number {
    return this.pluginMap.size;
  }

  public generatePluginId(prefix: string): string {
    return `${prefix}-${this.nextPluginIdx++}`;
  }

  public onSessionStart() {
    this.packageCount = 0;
    this.droppedPackages = 0;
    this.eventIndexTracker = 0;
    this.startTimestamp = 0n;
    this.selection.clear();
    this.pluginArray.forEach((plugin) => {
      plugin.onSessionStart();
    });
  }
  public onSessionEnd() {
    this.pluginArray.forEach((plugin) => {
      plugin.onSessionEnd();
    });
  }
  public onPacketsArrived(packets: AnalyzerPacket[]) {
    this.packageCount += packets.length;
    for (const packet of packets) {
      if (this.eventIndexTracker != packet.idx) {
        this.droppedPackages += packet.idx - this.eventIndexTracker;
        this.eventIndexTracker = packet.idx + 1;
      } else {
        this.eventIndexTracker++;
      }
      this.packets.push(packet);
      this.triggerSource?.onPacket(packet);
      this.pluginArray.forEach((plugin) => {
        if (plugin != this.triggerSource) {
          plugin.onPacket(packet);
        }
      });
    }
  }

  public ClearData() {
    this.packageCount = 0;
    this.selection.clear();
    this.pluginArray.forEach((plugin) => {
      plugin.onClearData();
    });
  }
  constructor(translator: CommandTranslator) {
    translator.onCommand.subscribe((cr: ComandResponse) => {
      this.lastCommandResponse = cr;
    });
  }
}
