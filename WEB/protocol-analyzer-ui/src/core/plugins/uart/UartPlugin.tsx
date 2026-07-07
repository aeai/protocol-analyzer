import { ComponentChildren, ComponentType } from "preact";
import {
  AnalyzerPacket,
  MutableRingBuffer,
  ProtocolType,
  SerializedPlugin,
} from "../../../sdk";
import {
  AnalyzerPlugin,
  AnalyzerPluginFactory,
  AnalyzerPluginFactoryCreationSettingsProp,
  AnalyzerPluginViewProps,
  createSettingsUpdater,
} from "../../../sdk/AnalyzerPlugin";
import { SerializedUartRow, UartData, UartLinePacket } from "./UartData";
import { ScrollTable } from "../../components/ScrollTable";
import { useRowSelection } from "../../components/scrollTable/useRowSelection";
import { ColumnInfo } from "../../components/scrollTable/types";
import { FilterBar } from "../../components/FilterBar";
import {
  ASTFilterModel,
  FilterEngine,
  FilterModel,
  FilterTerm,
  MatchingFilterModel,
  ParseError,
} from "../../../sdk/filter/FilterModel";
import { Signal } from "../../../sdk/Signal";
import { timeColumn } from "../timeColumn";
import { UartTermFactory } from "./UartTermFactory";
import { TriggerConfigurable, TriggerEngine } from "../../system";

class UartFilterModel extends ASTFilterModel<UartLinePacket> {
  filterTerms: FilterTerm[] = [
    { name: "idx", type: "num" },
    { name: "time", type: "time" },
    { name: "indexList", type: "list" },
    { name: "direction", type: "text", example: "rx, tx" },
    { name: "text", type: "text" },
  ];

  constructor() {
    super(UartTermFactory);
  }
}

export class UartPlugin implements AnalyzerPlugin {
  public readonly protocolId = "uart";
  private readonly data: UartData;
  private filterModel: UartFilterModel;
  private readonly allColumns: ColumnInfo<UartLinePacket>[] = [
    {
      id: "idx",
      title: "Index",
      width: "150px",
      render: (data: UartLinePacket) => <div>{data.idx.toString()}</div>,
      defaultVisible: true,
    },
    {
      id: "indexList",
      title: "Index List",
      width: "160px",
      render: (data: UartLinePacket) => (
        <div className="mono">{data.indexList.join(", ")}</div>
      ),
      defaultVisible: false,
    },
    timeColumn<UartLinePacket>({ width: "150px" }),
    {
      id: "direction",
      title: "Direction",
      width: "150px",
      render: (data: UartLinePacket) => (
        <div className="mono">{data.receive ? "Rx" : "Tx"}</div>
      ),
      defaultVisible: true,
    },
    {
      id: "text",
      title: "Text",
      width: "1fr",
      render: (data: UartLinePacket) => (
        <div className="mono">{data.payload}</div>
      ),
      defaultVisible: true,
    },
  ];
  public get trigger(): TriggerConfigurable {
    return this.data.triggerEngine;
  }
  View = ({ runtime, packetVersion }: AnalyzerPluginViewProps) => {
    const { selectedSet, onSelectRow } = useRowSelection(runtime);
    return (
      <div className="plugin-table-layout">
        <FilterBar model={this.filterModel} host={runtime} />

        <ScrollTable
          version={packetVersion}
          allColumns={this.allColumns}
          getCount={() => this.data.count}
          getItem={(idx: number) => this.data.get(idx)}
          selectedSet={selectedSet}
          onSelectRow={onSelectRow}
        />
      </div>
    );
  };

  dispose(): void {
    throw new Error("Method not implemented.");
  }
  onSessionStart(): void {
    this.onClearData();
  }
  onClearData(): void {
    this.data.clear();
  }
  onSessionEnd(): void {}

  onPacket(packet: AnalyzerPacket): void {
    if (packet.channel == this.settings.rxChannel) {
      this.data.addCharacter(packet, true);
    } else if (packet.channel == this.settings.txChannel) {
      this.data.addCharacter(packet, false);
    }
  }

  onDroppedPackets(count: number, time: bigint): void {
    this.data.pushIndicator(
      `⚠ ${count} packet${count === 1 ? "" : "s"} dropped`,
      time,
    );
  }

  exportState(): SerializedPlugin {
    return {
      protocolId: this.protocolId,
      instanceId: this.id,
      friendlyName: this.friendlyName,
      settings: this.settings,
      filter: this.filterModel.currentFilter,
      packets: this.data.exportRows(),
    };
  }

  importState(data: SerializedPlugin): void {
    this.data.importRows(data.packets as SerializedUartRow[]);
    this.filterModel.setFilter(data.filter ?? "");
  }

  private getLineDelimiter(): string {
    return lineDelimiterFor(
      this.settings.delimiterMode,
      this.settings.customDelimiter,
    );
  }

  constructor(
    public id: string,
    public friendlyName: string,
    private settings: UartTextPluginSettings,
  ) {
    this.filterModel = new UartFilterModel();
    this.data = new UartData(
      1000,
      this.getLineDelimiter(),
      settings.maxLineLength,
      this.filterModel,
      new UartFilterModel(),
    );
  }
}

export type LineDelimiterMode = "lf" | "cr" | "crlf" | "lfcr" | "custom";

export function lineDelimiterFor(
  mode: LineDelimiterMode,
  customDelimiter: string,
): string {
  switch (mode) {
    case "lf":
      return "\n";

    case "cr":
      return "\r";

    case "crlf":
      return "\r\n";

    case "lfcr":
      return "\n\r";

    case "custom":
      return customDelimiter;

    default:
      return "\n";
  }
}

export type UartTextPluginSettings = {
  rxChannel: number | null;
  txChannel: number | null;

  delimiterMode: LineDelimiterMode;
  customDelimiter: string;

  maxLineLength: number;
};

export const UartPluginFactory: AnalyzerPluginFactory<UartTextPluginSettings> =
  {
    baseName: "Uart",
    id: "uart",
    protocol: ProtocolType.UART,
    description: "Uart string stream",
    create: function (
      id: string,
      friendlyName: string,
      settings: UartTextPluginSettings,
    ): AnalyzerPlugin {
      return new UartPlugin(id, friendlyName, settings);
    },

    CreationSettingsView({
      settings,
      onChange,
    }: AnalyzerPluginFactoryCreationSettingsProp<UartTextPluginSettings>) {
      const update = createSettingsUpdater<UartTextPluginSettings>(onChange);

      function parseNullableChannel(value: string): number | null {
        const trimmed = value.trim();

        if (trimmed === "") {
          return null;
        }

        const parsed = Number(trimmed);

        if (!Number.isInteger(parsed) || parsed < 0) {
          return null;
        }

        return parsed;
      }
      return (
        <div className="plugin-settings-form">
          <div className="settings-grid">
            <label className="field-label">
              RX channel
              <input
                className="text-input"
                type="number"
                min="0"
                placeholder="not set"
                value={settings.rxChannel ?? ""}
                onInput={(e) =>
                  update({
                    rxChannel: parseNullableChannel(e.currentTarget.value),
                  })
                }
              />
            </label>
            <label className="field-label">
              TX channel
              <input
                className="text-input"
                type="number"
                min="0"
                placeholder="not set"
                value={settings.txChannel ?? ""}
                onInput={(e) =>
                  update({
                    txChannel: parseNullableChannel(e.currentTarget.value),
                  })
                }
              />
            </label>
            <label className="field-label">
              Line delimiter
              <select
                className="select-input"
                value={settings.delimiterMode}
                onInput={(e) =>
                  update({
                    delimiterMode: e.currentTarget.value as LineDelimiterMode,
                  })
                }
              >
                <option value="lf">LF (\n)</option>
                <option value="cr">CR (\r)</option>
                <option value="crlf">CR LF (\r\n)</option>
                <option value="lfcr">LF CR (\n\r)</option>
                <option value="custom">Custom character</option>
              </select>
            </label>

            {settings.delimiterMode === "custom" && (
              <label className="field-label">
                Custom delimiter character
                <input
                  className="text-input mono"
                  maxLength={1}
                  value={settings.customDelimiter}
                  onInput={(e) =>
                    update({
                      customDelimiter: e.currentTarget.value.slice(0, 1),
                    })
                  }
                />
              </label>
            )}

            <label className="field-label">
              Max line length
              <input
                className="text-input"
                type="number"
                min="1"
                max="4096"
                value={settings.maxLineLength}
                onInput={(e) =>
                  update({
                    maxLineLength: Math.max(
                      1,
                      Number(e.currentTarget.value) || 256,
                    ),
                  })
                }
              />
            </label>
          </div>
        </div>
      );
    },
    createDefaultSettings: function (): UartTextPluginSettings {
      const settings: UartTextPluginSettings = {
        rxChannel: 1,
        txChannel: null,
        delimiterMode: "lf",
        customDelimiter: "",
        maxLineLength: 128,
      };

      return settings;
    },
  };
