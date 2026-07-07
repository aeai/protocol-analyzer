import {
  AnalyzerPacket,
  AnalyzerPlugin,
  AnalyzerPluginFactory,
  AnalyzerPluginFactoryCreationSettingsProp,
  AnalyzerPluginViewProps,
  FilteredRingBuffer,
  ProtocolType,
} from "../../../sdk";
import {
  FilterEngine,
  FilterModel,
  MatchingFilterModel,
  ParseError,
} from "../../../sdk/filter";
import { Signal } from "../../../sdk/Signal";
import { ColumnInfo } from "../../components/scrollTable/types";
import { RawTermFactory } from "../RawTermFactory";
import { FilterBar } from "../../components/FilterBar";
import { ScrollTable } from "../../components/ScrollTable";
import { useRowSelection } from "../../components/scrollTable/useRowSelection";
import { I2cByte, I2cInterpreter, I2cMessagePacket } from "./I2cInterperter";
import { timeColumn } from "../timeColumn";
import { I2cTermFactory } from "./I2cTermFactory";
import { TriggerConfigurable } from "../../system";

class I2cFilterModel implements MatchingFilterModel<I2cMessagePacket> {
  private ast: FilterEngine<I2cMessagePacket>;
  filterTerms: { readonly name: string; readonly kind: string }[] = [
    { name: "idx", kind: "column" },
    { name: "time", kind: "column" },
    { name: "status", kind: "column" },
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
  isMatching(value: I2cMessagePacket): boolean {
    return this.ast.isMatching(value);
  }
  private readonly filterChangedSource = Signal.create<void>();

  public get onFilterChanged(): Signal<void> {
    return this.filterChangedSource.signal;
  }

  constructor() {
    this.ast = new FilterEngine<I2cMessagePacket>(I2cTermFactory);
  }
}

export class I2cPlugin implements AnalyzerPlugin {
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

  private readonly allColumns: ColumnInfo<I2cMessagePacket>[] = [
    {
      id: "index",
      title: "Index",
      width: "90px",
      render: (data: I2cMessagePacket) => <div>{data.idx.toString()}</div>,
      defaultVisible: true,
    },
    timeColumn<I2cMessagePacket>({ width: "90px" }),
    {
      id: "address",
      title: "Address",
      width: "90px",
      render: (data: I2cMessagePacket) => (
        <div>{data.address.toString(16).padStart(2, "0").toUpperCase()}</div>
      ),
      defaultVisible: true,
    },
    {
      id: "direction",
      title: "Direction",
      width: "90px",
      render: (data: I2cMessagePacket) => (
        <div>{data.read ? "read" : "write"}</div>
      ),
      defaultVisible: true,
    },
    {
      id: "event",
      title: "Event",
      width: "100px",
      render: (data: I2cMessagePacket) => (
        <div className={`mono ${data.marginal ? "i2c-status-marginal" : ""}`}>
          {data.status.toUpperCase()}
        </div>
      ),
      defaultVisible: true,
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
        <FilterBar model={this.filterModel} />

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
