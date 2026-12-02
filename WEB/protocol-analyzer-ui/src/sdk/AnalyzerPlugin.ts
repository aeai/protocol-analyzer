import { ComponentType } from "preact";
import { AnalyzerPacket, ProtocolType } from "./AnalyzerPacket";
import { AnalyzerHost } from "./AnalyzerHost";
import { FilterModel } from "./filter";
import { Signal } from "./Signal";
import { TriggerConfigurable } from "../core/system";
import { SerializedPlugin } from "./serialization";
import { ChannelPort } from "./ChannelPort";

export interface AnalyzerPluginViewProps {
  runtime: AnalyzerHost;
  packetVersion: number;
}

export interface AnalyzerPluginFactoryCreationSettingsProp<
  TSettings = unknown,
> {
  settings: TSettings;
  onChange: (updater: (previous: TSettings) => TSettings) => void;
  ports: readonly ChannelPort[];
}

export interface AnalyzerPlugin {
  dispose(): void;
  onSessionStart(): void;
  onSessionEnd(): void;
  onClearData(): void;
  onPacket(packet: AnalyzerPacket): void;
  onDroppedPackets?(count: number, time: bigint): void;
  trigger: TriggerConfigurable;
  id: string;
  friendlyName: string;
  readonly protocolId: string;
  exportState(): SerializedPlugin;
  importState(data: SerializedPlugin): void;
  readonly View: ComponentType<AnalyzerPluginViewProps>;
}
export function createSettingsUpdater<TSettings extends object>(
  onChange: (updater: (previous: TSettings) => TSettings) => void,
) {
  return (patch: Partial<TSettings>) => {
    onChange((previous) => ({
      ...previous,
      ...patch,
    }));
  };
}

export interface AnalyzerPluginFactory<TSettings = unknown> {
  readonly id: string;
  readonly baseName: string;
  readonly protocol: ProtocolType;
  readonly description: string;
  readonly CreationSettingsView: ComponentType<
    AnalyzerPluginFactoryCreationSettingsProp<TSettings>
  >;
  createDefaultSettings(): TSettings;
  create(id: string, friendlyName: string, settings: TSettings): AnalyzerPlugin;
}
