import {
  AnalyzerPacket,
  AnalyzerPlugin,
  AnalyzerPluginFactory,
  AnalyzerPluginFactoryCreationSettingsProp,
  AnalyzerPluginViewProps,
  FilteredRingBuffer,
  PayloadFormatSetting,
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
import { createSettingsUpdater } from "../../../sdk/AnalyzerPlugin";
import { useState } from "preact/hooks";
import {
  ALL_CHANNELS_KEY,
  CUSTOM_CHANNEL_KEY,
  findI2cPort,
  i2cNotAttachedLabel,
  i2cSelectionKey,
  NOT_ATTACHED_KEY,
  parseNullableChannel,
  portsFor,
} from "../channelPortOptions";
import { ColumnInfo } from "../../components/scrollTable/types";
import { RawTermFactory } from "../RawTermFactory";
import { FilterBar } from "../../components/FilterBar";
import { ScrollTable } from "../../components/ScrollTable";
import { useRowSelection } from "../../components/scrollTable/useRowSelection";
import {
  I2cAckState,
  I2cInterpreter,
  I2cMessagePacket,
  SerializedI2cRow,
} from "./I2cInterperter";
import { timeColumn } from "../timeColumn";
import { payloadColumn } from "../payloadColumn";
import { I2cTermFactory } from "./I2cTermFactory";
import { TriggerConfigurable } from "../../system";

function ackTitle(state: I2cAckState): string {
  return state === "ack" ? "ACK" : state === "nack" ? "NACK" : "No ACK";
}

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
  private readonly payloadFormat = new PayloadFormatSetting();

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
    payloadColumn<I2cMessagePacket>(
      this.payloadFormat,
      (data) =>
        data.payload.map((b) => ({
          data: b.data,
          className: `i2c-byte i2c-byte-${b.ack}`,
          title: ackTitle(b.ack),
        })),
      { containerClass: "i2c-payload" },
    ),
  ];

  private filterModel: I2cFilterModel;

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
    if (
      packet.protocol === ProtocolType.I2C &&
      (this.settings.channel === null ||
        packet.channel === this.settings.channel)
    ) {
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
      settings: this.settings,
      filter: this.filterModel.currentFilter,
      packets: this.interpreter.exportRows(),
    };
  }

  importState(data: SerializedPlugin): void {
    this.interpreter.importRows(data.packets as SerializedI2cRow[]);
    this.filterModel.setFilter(data.filter ?? "");
  }

  private readonly settings: I2cPluginSettings;

  constructor(
    public id: string,
    public friendlyName: string,
    settings: I2cPluginSettings | null,
  ) {
    this.settings = settings ?? { channel: null };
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

export type I2cPluginSettings = {
  channel: number | null;
};

export const I2cPluginFactory: AnalyzerPluginFactory<I2cPluginSettings> = {
  baseName: "I2c",
  id: "i2c",
  protocol: ProtocolType.I2C,
  description: "I2c packet table",
  create: function (
    id: string,
    friendlyName: string,
    settings: I2cPluginSettings | null,
  ): AnalyzerPlugin {
    return new I2cPlugin(id, friendlyName, settings);
  },
  CreationSettingsView({
    settings,
    onChange,
    ports,
  }: AnalyzerPluginFactoryCreationSettingsProp<I2cPluginSettings>) {
    const update = createSettingsUpdater<I2cPluginSettings>(onChange);
    const [customMode, setCustomMode] = useState(false);

    const i2cPorts = portsFor(ports, ProtocolType.I2C);
    const selectedPort = findI2cPort(ports, settings.channel);
    const selectionKey = customMode
      ? CUSTOM_CHANNEL_KEY
      : i2cSelectionKey(ports, settings.channel);

    function selectPort(key: string) {
      if (key === CUSTOM_CHANNEL_KEY) {
        setCustomMode(true);
        return;
      }
      setCustomMode(false);
      if (key === ALL_CHANNELS_KEY) {
        update({ channel: null });
        return;
      }
      const port = i2cPorts.find((p) => p.key === key);
      if (port && port.channels.bus !== undefined) {
        update({ channel: port.channels.bus });
      }
    }

    return (
      <div className="plugin-settings-form">
        <div className="settings-grid">
          <label className="field-label">
            Channel
            <select
              className="select-input"
              value={selectionKey}
              onInput={(e) => selectPort(e.currentTarget.value)}
            >
              {i2cPorts.map((port) => (
                <option key={port.key} value={port.key}>
                  {port.label}
                </option>
              ))}
              <option value={ALL_CHANNELS_KEY}>All channels</option>
              {!customMode && !selectedPort && settings.channel !== null && (
                <option value={NOT_ATTACHED_KEY}>
                  {i2cNotAttachedLabel(settings.channel)}
                </option>
              )}
              <option value={CUSTOM_CHANNEL_KEY}>Custom channel…</option>
            </select>
          </label>

          {customMode && (
            <label className="field-label">
              Channel number
              <input
                className="text-input"
                type="number"
                min="0"
                placeholder="all channels"
                value={settings.channel ?? ""}
                onInput={(e) =>
                  update({
                    channel: parseNullableChannel(e.currentTarget.value),
                  })
                }
              />
            </label>
          )}
        </div>
      </div>
    );
  },
  createDefaultSettings: function (): I2cPluginSettings {
    return { channel: 16 };
  },
};
