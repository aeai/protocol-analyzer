import { ComponentChildren, ComponentType } from "preact";
import { AnalyzerPacket, MutableRingBuffer, ProtocolType } from "../../../sdk";
import {
  AnalyzerPlugin,
  AnalyzerPluginFactory,
  AnalyzerPluginFactoryCreationSettingsProp,
  AnalyzerPluginViewProps,
  createSettingsUpdater,
} from "../../../sdk/AnalyzerPlugin";
import { useRef, useState } from "preact/hooks";
import { UartData, UartLinePacket } from "./UartData";
import { ColumnInfo } from "../../components/TableUtils";
import { ScrollTable } from "../../components/ScrollTable";

export class UartPlugin implements AnalyzerPlugin {
  private readonly data: UartData;
  private readonly allColumns: ColumnInfo<UartLinePacket>[] = [
    {
      id: "time",
      title: "Time",
      width: "120px",
      render: (data: UartLinePacket) => (
        <div className="mono">{data.time.toString()}</div>
      ),
    },
    {
      id: "direction",
      title: "Direction",
      width: "90px",
      render: (data: UartLinePacket) => (
        <div className="mono">{data.receive ? "Rx" : "Tx"}</div>
      ),
    },
    {
      id: "text",
      title: "Text",
      width: "1fr",
      render: (data: UartLinePacket) => (
        <div className="mono">{data.payload}</div>
      ),
    },
  ];

  public visibleColumns: string[];

  View = ({ runtime, packetVersion }: AnalyzerPluginViewProps) => {
    const [selectedFrameId, setSelectedFrameId] = useState(null);
    return (
      <ScrollTable
        version={packetVersion}
        allColumns={this.allColumns}
        visibleColumns={this.visibleColumns}
        getCount={() => this.data.count}
        getItem={(idx: number) => this.data.get(idx)}
        selectedFrameId={selectedFrameId}
        onSelectFrame={setSelectedFrameId}
      />
    );
  };

  dispose(): void {
    throw new Error("Method not implemented.");
  }
  onPacket(packet: AnalyzerPacket): void {
    if (packet.channel == this.settings.rxChannel) {
      this.data.addCharacter(packet, true);
    } else if (packet.channel == this.settings.txChannel) {
      this.data.addCharacter(packet, false);
    }
  }

  private getLineDelimiter(): string {
    switch (this.settings.delimiterMode) {
      case "lf":
        return "\n";

      case "cr":
        return "\r";

      case "crlf":
        return "\r\n";

      case "lfcr":
        return "\n\r";

      case "custom":
        return this.settings.customDelimiter;

      default:
        return "\n";
    }
  }

  constructor(
    public id: string,
    public friendlyName: string,
    private settings: UartTextPluginSettings,
  ) {
    this.data = new UartData(
      1000,
      this.getLineDelimiter(),
      settings.maxLineLength,
      settings.showDirection,
    );
    this.visibleColumns = ["time", "direction", "text"];
  }
}

export type LineDelimiterMode = "lf" | "cr" | "crlf" | "lfcr" | "custom";

export type UartTextPluginSettings = {
  rxChannel: number | null;
  txChannel: number | null;

  delimiterMode: LineDelimiterMode;
  customDelimiter: string;

  showDirection: boolean;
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

            <label className="checkbox-field">
              <span>Show RX/TX direction</span>
              <span className="checkbox-control">
                <input
                  type="checkbox"
                  checked={settings.showDirection}
                  onChange={(e) =>
                    update({
                      showDirection: e.currentTarget.checked,
                    })
                  }
                />
              </span>
            </label>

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
        showDirection: false,
        maxLineLength: 128,
      };

      return settings;
    },
  };
