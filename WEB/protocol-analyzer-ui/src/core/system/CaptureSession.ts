import { AnalyzerPacket, AnalyzerPlugin } from "../../sdk";
import {
  ComandResponse,
  CommandTranslator,
  CommandType,
} from "./analyzerRuntime";
import { SelectionBus } from "./SelectionBus";

export type ControlRegister = { captureRunning: boolean };

export class CaptureSession {
  private readonly pluginMap = new Map<string, AnalyzerPlugin>();
  public readonly selection = new SelectionBus();
  private pluginArray: AnalyzerPlugin[] = [];
  private nextPluginIdx: number = 0;
  public packageCount: number = 0;
  private eventIndexTracker: number = 0;
  private pending: AnalyzerPacket | null = null;
  public droppedPackages: number = 0;
  public triggerSource: AnalyzerPlugin;
  public startTimestamp: bigint = 0n;

  public get captureEnabled(): boolean {
    if (this.controlRegister === null) {
      return false;
    }

    return this.controlRegister.captureRunning;
  }

  private controlRegister: ControlRegister = null;
  public getAll(): readonly AnalyzerPlugin[] {
    return this.pluginArray;
  }

  public get(viewId: string): AnalyzerPlugin | undefined {
    return this.pluginMap.get(viewId);
  }

  public addTab(plugin: AnalyzerPlugin) {
    this.attachToActiveTrigger(plugin);
    this.pluginMap.set(plugin.id, plugin);
    this.pluginArray = Array.from(this.pluginMap.values());
  }

  private attachToActiveTrigger(plugin: AnalyzerPlugin) {
    if (plugin.trigger == null) {
      return;
    }
    const master = this.pluginArray.find(
      (p) => p !== plugin && p.trigger?.bufferState.isMaster,
    );
    if (master == null) {
      return;
    }
    const window = master.trigger.bufferState;
    plugin.trigger.Resize(window.preCapacity, window.postCapacity);
    plugin.trigger.setMode(window.continuous ? "continuous" : "single");
    plugin.trigger.AttachExternalTrigger(master.trigger);
    plugin.trigger.setEnabled(true);
  }

  public removeTab(id: string) {
    this.pluginMap.delete(id);
    this.pluginArray = Array.from(this.pluginMap.values());
  }

  public clearAllTabs() {
    this.pluginMap.clear();
    this.pluginArray = [];
    this.triggerSource = undefined;
    this.selection.clear();
  }

  public reservePluginId(id: string) {
    const dash = id.lastIndexOf("-");
    if (dash < 0) {
      return;
    }
    const suffix = Number(id.slice(dash + 1));
    if (Number.isInteger(suffix) && suffix >= this.nextPluginIdx) {
      this.nextPluginIdx = suffix + 1;
    }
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
    this.pending = null;
    this.startTimestamp = 0n;
    this.selection.clear();
    this.pluginArray.forEach((plugin) => {
      plugin.trigger?.Reset();
      plugin.onSessionStart();
    });
  }
  public onSessionEnd() {
    if (this.pending != null) {
      this.commitPacket(this.pending);
      this.pending = null;
    }
    this.pluginArray.forEach((plugin) => {
      plugin.trigger?.Reset();
      plugin.onSessionEnd();
    });
  }
  public onPacketsArrived(packets: AnalyzerPacket[]) {
    this.packageCount += packets.length;
    for (const packet of packets) {
      this.ingestPacket(packet);
    }
  }

  private ingestPacket(packet: AnalyzerPacket) {
    if (this.pending != null) {
      const pending = this.pending;
      this.pending = null;
      if (packet.idx > pending.idx) {
        this.commitPacket(pending);
      }
    }

    if (packet.idx === this.eventIndexTracker) {
      this.forwardPacket(packet);
      this.eventIndexTracker = packet.idx + 1;
    } else if (packet.idx > this.eventIndexTracker) {
      // possible drop
      this.pending = packet;
    }
  }

  private commitPacket(packet: AnalyzerPacket) {
    const gap = packet.idx - this.eventIndexTracker;
    if (gap > 0) {
      this.droppedPackages += gap;
      this.pluginArray.forEach((plugin) => {
        plugin.onDroppedPackets?.(gap, packet.time);
      });
    }
    this.forwardPacket(packet);
    this.eventIndexTracker = packet.idx + 1;
  }

  private forwardPacket(packet: AnalyzerPacket) {
    this.triggerSource?.onPacket(packet);
    this.pluginArray.forEach((plugin) => {
      if (plugin != this.triggerSource) {
        plugin.onPacket(packet);
      }
    });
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
      if (cr === null || cr.type !== CommandType.CONTROL_REGISTER) {
        return false;
      }
      this.controlRegister = cr.register;
    });
  }
}
