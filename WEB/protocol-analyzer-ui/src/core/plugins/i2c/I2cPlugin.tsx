import {
  AnalyzerPacket,
  AnalyzerPlugin,
  AnalyzerPluginFactory,
  AnalyzerPluginFactoryCreationSettingsProp,
  AnalyzerPluginViewProps,
  FilteredRingBuffer,
  ProtocolType,
  SerializedPlugin,
} from "../../../sdk";
import {
  ASTFilterModel,
  FilterEngine,
  FilterModel,
  FilterTerm,
  MatchingFilterModel,
  ParseError,
} from "../../../sdk/filter";
import { Signal } from "../../../sdk/Signal";
import { ColumnInfo } from "../../components/scrollTable/types";
import { RawTermFactory } from "../RawTermFactory";
import { FilterBar } from "../../components/FilterBar";
import { ScrollTable } from "../../components/ScrollTable";
import { useRowSelection } from "../../components/scrollTable/useRowSelection";
import {
  I2cAckState,
  I2cByte,
  I2cInterpreter,
  I2cMessagePacket,
  SerializedI2cRow,
} from "./I2cInterperter";
import { timeColumn } from "../timeColumn";
import { I2cTermFactory } from "./I2cTermFactory";
import { TriggerConfigurable } from "../../system";

class I2cFilterModel extends ASTFilterModel<I2cMessagePacket> {
  filterTerms: FilterTerm[] = [
    { name: "idx", type: "num" },
    { name: "time", type: "time" },
    { name: "indexList", type: "list" },
    { name: "direction", type: "text", example: "read, write" },
    { name: "address", type: "num" },
    { name: "addressAck", type: "text", example: "ack, nack" },
    { name: "status", type: "text", example: "ok, brk-*, restart" },
    { name: "marginal", type: "text", example: '"true", "false"' },
    { name: "flags", type: "bytes", example: "hE0, b1???????" },
    { name: "payload", type: "bytes" },
  ];
  constructor() {
    super(I2cTermFactory);
  }
}

export class I2cPlugin implements AnalyzerPlugin {
  public readonly protocolId = "i2c";
  private readonly interpreter: I2cInterpreter;
  private renderI2cPayload(data: I2cByte[]) {
    return (
      <span className="i2c-payload">
        {data.map((b, idx) => (
          <span
            key={idx}
            className={`i2c-byte i2c-byte-${b.ack}`}
            title={
              b.ack === "ack" ? "ACK" : b.ack === "nack" ? "NACK" : "No ACK"
            }
          >
            {b.data.toString(16).padStart(2, "0").toUpperCase()}
          </span>
        ))}
      </span>
    );
  }

  private renderAckBadge(state: I2cAckState, text: string) {
    return (
      <span className="i2c-payload">
        <span
          className={`i2c-byte i2c-byte-${state}`}
          title={state === "ack" ? "ACK" : state === "nack" ? "NACK" : "No ACK"}
        >
          {text}
        </span>
      </span>
    );
  }

  private readonly allColumns: ColumnInfo<I2cMessagePacket>[] = [
    {
      id: "idx",
      title: "Index",
      width: "150px",
      render: (data: I2cMessagePacket) => <div>{data.idx.toString()}</div>,
      defaultVisible: true,
    },
    {
      id: "indexList",
      title: "Index List",
      width: "160px",
      render: (data: I2cMessagePacket) => (
        <div className="mono">{data.indexList.join(", ")}</div>
      ),
      defaultVisible: false,
    },
    timeColumn<I2cMessagePacket>({ width: "150px" }),
    {
      id: "address",
      title: "Address",
      width: "150px",
      render: (data: I2cMessagePacket) =>
        this.renderAckBadge(
          data.addressAckState,
          data.address.toString(16).padStart(2, "0").toUpperCase(),
        ),
      defaultVisible: true,
    },
    {
      id: "addressAck",
      title: "Address ACK",
      width: "150px",
      render: (data: I2cMessagePacket) =>
        this.renderAckBadge(
          data.addressAckState,
          data.addressAckState.toUpperCase(),
        ),
      defaultVisible: false,
    },
    {
      id: "direction",
      title: "Direction",
      width: "150px",
      render: (data: I2cMessagePacket) => (
        <div>{data.read ? "read" : "write"}</div>
      ),
      defaultVisible: true,
    },
    {
      id: "status",
      title: "Status",
      width: "150px",
      render: (data: I2cMessagePacket) => (
        <div className={`mono ${data.marginal ? "i2c-status-marginal" : ""}`}>
          {data.status.toUpperCase()}
        </div>
      ),
      defaultVisible: true,
    },
    {
      id: "marginal",
      title: "Marginal",
      width: "150px",
      render: (data: I2cMessagePacket) => (
        <div className={data.marginal ? "i2c-status-marginal" : ""}>
          {data.marginal ? "yes" : "—"}
        </div>
      ),
      defaultVisible: false,
    },
    {
      id: "flags",
      title: "Flags",
      width: "150px",
      render: (data: I2cMessagePacket) => (
        <div className="mono" title={data.flags.toString(2).padStart(8, "0")}>
          {data.flags.toString(16).padStart(2, "0").toUpperCase()}
        </div>
      ),
      defaultVisible: false,
    },
    {
      id: "payload",
      title: "Payload",
      width: "1fr",
      render: (data: I2cMessagePacket) => (
        <div>{this.renderI2cPayload(data.payload)}</div>
      ),
      defaultVisible: true,
    },
  ];

  private filterModel: I2cFilterModel;

  private truncate(text, maxLen) {
    if (!text) return "";
    return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text;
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
            getCount={() => this.interpreter.count}
            getItem={(idx: number) => this.interpreter.get(idx)}
            selectedSet={selectedSet}
            onSelectRow={onSelectRow}
          />
        </div>
      </div>
    );
  };

  dispose(): void {
    // this is a no-op
  }
  onPacket(packet: AnalyzerPacket): void {
    if (packet.protocol === ProtocolType.I2C) {
      this.interpreter.addPacket(packet);
    }
  }

  onDroppedPackets(count: number, time: bigint): void {
    this.interpreter.pushIndicator(
      `⚠ ${count} packet${count === 1 ? "" : "s"} dropped`,
      time,
    );
  }

  onSessionStart(): void {
    this.onClearData();
  }
  onClearData(): void {
    this.interpreter.clear();
  }
  onSessionEnd(): void {}

  exportState(): SerializedPlugin {
    return {
      protocolId: this.protocolId,
      instanceId: this.id,
      friendlyName: this.friendlyName,
      settings: null,
      filter: this.filterModel.currentFilter,
      packets: this.interpreter.exportRows(),
    };
  }

  importState(data: SerializedPlugin): void {
    this.interpreter.importRows(data.packets as SerializedI2cRow[]);
    this.filterModel.setFilter(data.filter ?? "");
  }

  constructor(
    public id: string,
    public friendlyName: string,
  ) {
    this.filterModel = new I2cFilterModel();
    this.interpreter = new I2cInterpreter(
      10000,
      this.filterModel,
      new I2cFilterModel(),
    );
  }
  public get trigger(): TriggerConfigurable {
    return this.interpreter.triggerEngine;
  }
}

export const I2cPluginFactory: AnalyzerPluginFactory = {
  baseName: "I2c",
  id: "i2c",
  protocol: ProtocolType.I2C,
  description: "I2c packet table",
  create: function (
    id: string,
    friendlyName: string,
    settings: unknown,
  ): AnalyzerPlugin {
    return new I2cPlugin(id, friendlyName);
  },
  CreationSettingsView({}: AnalyzerPluginFactoryCreationSettingsProp) {
    return <div>No settings</div>;
  },
  createDefaultSettings: function (): unknown {
    return null;
  },
};
