import { ComponentType } from "preact";
import { AnalyzerPacket, ProtocolType } from "../../sdk";
import {
  AnalyzerPlugin,
  AnalyzerPluginFactory,
  AnalyzerPluginFactoryCreationSettingsProp,
  AnalyzerPluginViewProps,
} from "../../sdk/AnalyzerPlugin";
import { useState } from "preact/hooks";
import { ScrollTable } from "../components/ScrollTable";
import { ColumnInfo } from "../components/TableUtils";

export class RawPlugin implements AnalyzerPlugin {
  private readonly allColumns: ColumnInfo<AnalyzerPacket>[] = [
    {
      id: "index",
      title: "Index",
      width: "90px",
      render: (data: AnalyzerPacket) => <div>{data.idx.toString()}</div>,
      defaultVisible: true,
    },
    {
      id: "time",
      title: "Time",
      width: "90px",
      render: (data: AnalyzerPacket) => <div>{data.time.toString()}</div>,
      defaultVisible: true,
    },
    {
      id: "channel",
      title: "Channel",
      width: "120px",
      render: (data: AnalyzerPacket) => <div>{data.channel}</div>,
      defaultVisible: true,
    },
    {
      id: "protocol",
      title: "Protocol",
      width: "130px",
      render: (data: AnalyzerPacket) => (
        <div>{ProtocolType[data.protocol]}</div>
      ),
      defaultVisible: true,
    },
    {
      id: "raw",
      title: "Raw Data",
      width: "1fr",
      render: (data: AnalyzerPacket) => (
        <div className="mono">
          {this.truncate(this.uint8ArrayToHex(data.payload), 42)}
        </div>
      ),
      defaultVisible: true,
    },
  ];

  public visibleColumns: string[];

  private uint8ArrayToHex(bytes: Uint8Array) {
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
      .join(" ");
  }

  private truncate(text, maxLen) {
    if (!text) return "";
    return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text;
  }

  View = ({ runtime, packetVersion }: AnalyzerPluginViewProps) => {
    const [selectedFrameId, setSelectedFrameId] = useState(null);
    return (
      <ScrollTable
        allColumns={this.allColumns}
        visibleColumns={this.visibleColumns}
        version={packetVersion}
        getCount={() => runtime.packets.count}
        getItem={(idx: number) => runtime.packets.get(idx)}
        selectedFrameId={selectedFrameId}
        onSelectFrame={setSelectedFrameId}
      />
    );
  };

  dispose(): void {
    throw new Error("Method not implemented.");
  }
  onPacket(packet: AnalyzerPacket): void {
    //  console.log("Plugin: packet arrived");
  }

  constructor(
    public id: string,
    public friendlyName: string,
  ) {
    this.visibleColumns = ["index", "time", "channel", "protocol", "raw"];
  }
}

export const RawPluginFactory: AnalyzerPluginFactory = {
  baseName: "Raw",
  id: "raw",
  protocol: ProtocolType.RAW,
  description: "Raw packet table",
  create: function (
    id: string,
    friendlyName: string,
    settings: unknown,
  ): AnalyzerPlugin {
    return new RawPlugin(id, friendlyName);
  },
  CreationSettingsView({}: AnalyzerPluginFactoryCreationSettingsProp) {
    return <div>No settings</div>;
  },
  createDefaultSettings: function (): unknown {
    return null;
  },
};
