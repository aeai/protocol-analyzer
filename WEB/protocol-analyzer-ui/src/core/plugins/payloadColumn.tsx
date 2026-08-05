import { ComponentChildren } from "preact";
import {
  PAYLOAD_FORMATS,
  PayloadFormat,
  PayloadFormatSetting,
  formatByte,
  payloadFormatLabel,
} from "../../sdk";
import { ColumnInfo, ColumnMenuItem } from "../components/scrollTable/types";

export type PayloadCell = {
  data: number;
  className?: string;
  title?: string;
};

export type PayloadColumnOptions<T> = Partial<ColumnInfo<T>> & {
  containerClass?: string;
  maxChars?: number;
};

function limitCells(
  cells: PayloadCell[],
  format: PayloadFormat,
  reversed: boolean,
  maxChars: number | undefined,
): { shown: PayloadCell[]; truncated: boolean } {
  if (maxChars === undefined) return { shown: cells, truncated: false };

  const separator = format === "ascii" ? 0 : 1;
  let used = 0;
  for (let i = 0; i < cells.length; i++) {
    const width = formatByte(cells[i].data, format, reversed).length;
    const next = used + width + (i === 0 ? 0 : separator);
    if (next > maxChars) {
      return { shown: cells.slice(0, i), truncated: true };
    }
    used = next;
  }
  return { shown: cells, truncated: false };
}

function renderGroup(
  cells: PayloadCell[],
  format: PayloadFormat,
  reversed: boolean,
  className: string,
): ComponentChildren {
  return (
    <span className={className}>
      {cells.map((cell, idx) => (
        <span key={idx} className={cell.className} title={cell.title}>
          {formatByte(cell.data, format, reversed)}
        </span>
      ))}
    </span>
  );
}

export function payloadColumn<T>(
  setting: PayloadFormatSetting,
  getCells: (row: T) => PayloadCell[],
  options?: PayloadColumnOptions<T>,
): ColumnInfo<T> {
  const { containerClass, maxChars, ...overrides } = options ?? {};

  return {
    id: "payload",
    title: "Payload",
    width: "1fr",
    defaultVisible: true,
    render: (data: T) => {
      const format = setting.format;
      const reversed = setting.reversed;
      const { shown, truncated } = limitCells(
        getCells(data),
        format,
        reversed,
        maxChars,
      );

      const byteFormat: PayloadFormat = format === "hexAscii" ? "hex" : format;
      const groupClass =
        byteFormat === "ascii" ? "payload-group payload-ascii" : "payload-group";

      return (
        <div className={containerClass ?? "payload-cells"}>
          {renderGroup(shown, byteFormat, reversed, groupClass)}
          {format === "hexAscii" && (
            <span className="payload-combined">
              <span className="payload-gutter">|</span>
              {renderGroup(
                shown,
                "ascii",
                reversed,
                "payload-group payload-ascii",
              )}
              <span className="payload-gutter">|</span>
            </span>
          )}
          {truncated && <span className="payload-gutter">…</span>}
        </div>
      );
    },
    menuItems: (): ColumnMenuItem[] => [
      ...PAYLOAD_FORMATS.map((format) => ({
        label: payloadFormatLabel(format),
        checked: setting.format === format,
        onClick: () => setting.setFormat(format),
      })),
      {
        label: "Reverse bit order",
        checked: setting.reversed,
        separator: true,
        keepOpen: true,
        onClick: () => setting.toggleReversed(),
      },
    ],
    ...overrides,
  };
}
