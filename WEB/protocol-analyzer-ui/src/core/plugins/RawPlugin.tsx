import { ComponentType } from "preact";
import {
  AnalyzerPacket,
  bytesToHex,
  decodeTime,
  encodeTime,
  FilteredRingBuffer,
  hexToBytes,
  makeIndicator,
  MutableRingBuffer,
  PayloadFormatSetting,
  ProtocolType,
  SerializedPlugin,
  SerializedRowBase,
  TimeSeries,
} from "../../sdk";
import {
  AnalyzerPlugin,
  AnalyzerPluginFactory,
  AnalyzerPluginFactoryCreationSettingsProp,
  AnalyzerPluginViewProps,
} from "../../sdk/AnalyzerPlugin";
import { ScrollTable } from "../components/ScrollTable";
import { ColumnInfo } from "../components/scrollTable/types";
import { FilterBar } from "../components/FilterBar";
import {
  ASTFilterModel,
  FilterEngine,
  FilterModel,
  FilterTerm,
  MatchingFilterModel,
  ParseError,
} from "../../sdk/filter/FilterModel";
import { RawTermFactory } from "./RawTermFactory";
import { useRowSelection } from "../components/scrollTable/useRowSelection";
import { timeColumn } from "./timeColumn";
import { payloadColumn } from "./payloadColumn";
import { Signal } from "../../sdk/Signal";
import { TriggerConfigurable, TriggerEngine } from "../system";

interface SerializedRawRow extends SerializedRowBase {
  channel?: number;
  protocol?: number;
  payload?: string;
}

function encodeRawRow(row: AnalyzerPacket): SerializedRawRow {
  const ts = row as unknown as TimeSeries;
  const base: SerializedRawRow = {
    idx: row.idx,
    indexList: [...row.indexList],
    time: encodeTime(row.time),
    style: row.style,
  };
  if (ts.indicator) {
    base.indicator = ts.indicator;
    return base;
  }
  base.channel = row.channel;
  base.protocol = row.protocol;
  base.payload = bytesToHex(row.payload);
  return base;
}

function decodeRawRow(row: SerializedRawRow): AnalyzerPacket {
  if (row.indicator) {
    return {
      idx: row.idx,
      indexList: [...row.indexList],
      time: decodeTime(row.time),
      style: row.style,
      indicator: row.indicator,
    } as unknown as AnalyzerPacket;
  }
  return {
    idx: row.idx,
    indexList: [...row.indexList],
    time: decodeTime(row.time),
    style: row.style,
    channel: row.channel ?? 0,
    protocol: row.protocol ?? ProtocolType.UNKNOWN,
    payload: hexToBytes(row.payload ?? ""),
  };
}

class RawFilterModel extends ASTFilterModel<AnalyzerPacket> {
  filterTerms: FilterTerm[] = [
    { name: "idx", type: "num" },
    { name: "time", type: "time" },
    { name: "channel", type: "num" },
    { name: "indexList", type: "list" },
    { name: "protocol", type: "text", example: "uart, i2c" },
    { name: "payload", type: "bytes" },
  ];

  constructor() {
    super(RawTermFactory);
  }
}

export class RawPlugin implements AnalyzerPlugin {
  public readonly protocolId = "raw";
  private readonly payloadFormat = new PayloadFormatSetting();
  private readonly allColumns: ColumnInfo<AnalyzerPacket>[] = [
    {
      id: "idx",
      title: "Index",
      width: "150px",
      render: (data: AnalyzerPacket) => <div>{data.idx.toString()}</div>,
      defaultVisible: true,
    },
    {
      id: "indexList",
      title: "Index List",
      width: "160px",
      render: (data: AnalyzerPacket) => (
        <div className="mono">{data.indexList.join(", ")}</div>
      ),
      defaultVisible: false,
    },
    timeColumn<AnalyzerPacket>({ width: "150px" }),
    {
      id: "channel",
      title: "Channel",
      width: "150px",
      render: (data: AnalyzerPacket) => <div>{data.channel}</div>,
      defaultVisible: true,
    },
    {
      id: "protocol",
      title: "Protocol",
      width: "150px",
      render: (data: AnalyzerPacket) => (
        <div>{ProtocolType[data.protocol]}</div>
      ),
      defaultVisible: true,
    },
    payloadColumn<AnalyzerPacket>(
      this.payloadFormat,
      (data) => Array.from(data.payload ?? [], (byte) => ({ data: byte })),
      { maxChars: 96 },
    ),
  ];

  private filterModel: RawFilterModel;
  private history: MutableRingBuffer<AnalyzerPacket>;
  private filteredBuffer: FilteredRingBuffer<AnalyzerPacket>;
  private triggerEngine: TriggerEngine<AnalyzerPacket>;

  public get trigger(): TriggerConfigurable {
    return this.triggerEngine;
  }

  View = ({ runtime, packetVersion }: AnalyzerPluginViewProps) => {
    const { selectedSet, onSelectRow } = useRowSelection(runtime);
    return (
      <div className="plugin-table-layout">
        <FilterBar model={this.filterModel} host={runtime} />

        <div className="plugin-table-content">
          <ScrollTable
            allColumns={this.allColumns}
            version={packetVersion}
            getCount={() => this.filteredBuffer.count}
            getItem={(idx: number) => this.filteredBuffer.get(idx)}
            selectedSet={selectedSet}
            onSelectRow={onSelectRow}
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

  onDroppedPackets(count: number, time: bigint): void {
    const row = makeIndicator(
      `⚠ ${count} packet${count === 1 ? "" : "s"} dropped`,
      time,
      "drop",
    ) as unknown as AnalyzerPacket;
    this.history.push(row);
    this.filteredBuffer.push(row);
  }

  constructor(
    public id: string,
    public friendlyName: string,
  ) {
    this.filterModel = new RawFilterModel();
    this.history = new MutableRingBuffer<AnalyzerPacket>(10000);
    this.filteredBuffer = new FilteredRingBuffer(10000, this.filterModel);
    this.filteredBuffer.source = this.history;
    this.triggerEngine = new TriggerEngine(
      new RawFilterModel(),
      (p: AnalyzerPacket) => {
        this.history.push(p);
        this.filteredBuffer.push(p);
      },
    );
  }

  onSessionStart(): void {
    this.onClearData();
  }
  onSessionEnd(): void {}
  onClearData(): void {
    this.history.clear();
    this.filteredBuffer.clear();
  }

  exportState(): SerializedPlugin {
    const packets: SerializedRawRow[] = [];
    for (let i = 0; i < this.history.count; i++) {
      packets.push(encodeRawRow(this.history.get(i)));
    }
    return {
      protocolId: this.protocolId,
      instanceId: this.id,
      friendlyName: this.friendlyName,
      settings: null,
      filter: this.filterModel.currentFilter,
      packets,
    };
  }

  importState(data: SerializedPlugin): void {
    this.history.clear();
    for (const raw of data.packets as SerializedRawRow[]) {
      this.history.push(decodeRawRow(raw));
    }
    // setFilter fires onFilterChanged, which repopulates filteredBuffer from history.
    this.filterModel.setFilter(data.filter ?? "");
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
