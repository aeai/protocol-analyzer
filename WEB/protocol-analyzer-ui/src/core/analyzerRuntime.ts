import {
  RingBuffer,
  AnalyzerPacket,
  MutableRingBuffer,
  ReadOnlyRingBufferView,
} from "../sdk";
import { AnalyzerHost } from "../sdk/AnalyzerHost";
import { AnalyzerPlugin } from "../sdk/AnalyzerPlugin";
import { PluginRepository } from "./plugins/PluginRepository";

export class AnalyzerRuntime {
  public readonly packets: RingBuffer<AnalyzerPacket> =
    new MutableRingBuffer<AnalyzerPacket>(10_000);
  public readonly pluginRepository = new PluginRepository();
  public readonly session: CaptureSession = new CaptureSession();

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

export class CaptureSession {
  private readonly pluginMap = new Map<string, AnalyzerPlugin>();
  private pluginArray: AnalyzerPlugin[] = [];
  private nextPluginIdx: number = 0;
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
  public onPacketArrive(packet: AnalyzerPacket) {
    this.pluginArray.forEach((plugin) => {
      plugin.onPacket(packet);
    });
  }
  constructor() {}
}
