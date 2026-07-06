import { ComponentType } from "preact";
import {
  AnalyzerPacket,
  FilteredRingBuffer,
  ProtocolType,
  ReadOnlyRingBufferView,
} from "../../sdk";
import {
  AnalyzerPlugin,
  AnalyzerPluginFactory,
  AnalyzerPluginFactoryCreationSettingsProp,
  AnalyzerPluginViewProps,
} from "../../sdk/AnalyzerPlugin";
import { useRef, useState } from "preact/hooks";
import { ScrollTable } from "../components/ScrollTable";
import { ColumnInfo } from "../components/scrollTable/types";
import { FilterBar } from "../components/FilterBar";
import {
  FilterEngine,
  FilterModel,
  MatchingFilterModel,
  ParseError,
} from "../../sdk/filter/FilterModel";
import { RawTermFactory } from "./RawTermFactory";
import { Signal } from "../../sdk/Signal";
import { TriggerConfigurable, TriggerEngine } from "../system";

class RawFilterModel implements MatchingFilterModel<AnalyzerPacket> {
  private ast: FilterEngine<AnalyzerPacket>;
  filterTerms: { readonly name: string; readonly kind: string }[] = [
    { name: "idx", kind: "column" },
    { name: "time", kind: "column" },
    { name: "channel", kind: "column" },
    { name: "protocol", kind: "column" },
    { name: "payload", kind: "column" },
  ];
  setFilter(filterExpression: string): ParseError | null {
    console.log("Set Filter", filterExpression);
    let s = this.ast.parse(filterExpression);
    this.filterChangedSource.trigger();

    if (s.ok === true) {
      return null;
    } else {
      return s.error;
    }
  }
  isMatching(value: AnalyzerPacket): boolean {
    return this.ast.isMatching(value);
  }
  private readonly filterChangedSource = Signal.create<void>();

  public get onFilterChanged(): Signal<void> {
    return this.filterChangedSource.signal;
  }

  constructor() {
    this.ast = new FilterEngine<AnalyzerPacket>(RawTermFactory);
  }
}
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

  private filterModel: RawFilterModel;
  private filteredBuffer: FilteredRingBuffer<AnalyzerPacket>;
  private triggerEngine: TriggerEngine<AnalyzerPacket>;

  public get trigger(): TriggerConfigurable {
    return this.triggerEngine;
  }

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
    if (this.filteredBuffer.source == null) {
      this.filteredBuffer.source = runtime.packets;
    }
    return (
      <div className="plugin-table-layout">
        <FilterBar model={this.filterModel} />

        <div className="plugin-table-content">
          <ScrollTable
            allColumns={this.allColumns}
            version={packetVersion}
            getCount={() => this.filteredBuffer.count}
            getItem={(idx: number) => this.filteredBuffer.get(idx)}
            selectedFrameId={selectedFrameId}
            onSelectFrame={setSelectedFrameId}
          />
        </div>
      </div>
    );
  };

  dispose(): void {
    throw new Error("Method not implemented.");
  }
  onPacket(packet: AnalyzerPacket): void {
    //  console.log("Plugin: packet arrived");
    this.triggerEngine.onPacket(packet);
  }

  constructor(
    public id: string,
    public friendlyName: string,
  ) {
    this.filterModel = new RawFilterModel();
    this.filteredBuffer = new FilteredRingBuffer(10000, this.filterModel);
    this.triggerEngine = new TriggerEngine(
      new RawFilterModel(),
      (p: AnalyzerPacket) => this.filteredBuffer.push(p),
    );
  }

  onSessionStart(): void {
    this.onClearData();
  }
  onSessionEnd(): void {}
  onClearData(): void {
    this.filteredBuffer.clear();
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
