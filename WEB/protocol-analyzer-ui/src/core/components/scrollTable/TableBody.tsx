import { RefObject } from "preact";
import { TimeSeries } from "../../../sdk/index.js";
import { ColumnInfo } from "./types.js";

type TableBodyProps<T extends TimeSeries> = {
  parentRef: RefObject<HTMLDivElement | null>;
  isEmpty: boolean;
  totalSize: number;
  virtualRows: { index: number; key: any; start: number; size: number }[];
  orderedColumns: ColumnInfo<T>[];
  gridTemplateColumns: string;
  getItem: (idx: number) => T;
  selectedFrameId: number | null;
  onSelectFrame: (id: number) => void;
  onScroll: () => void;
  dragActive: boolean;
};

export function TableBody<T extends TimeSeries>({
  parentRef,
  isEmpty,
  totalSize,
  virtualRows,
  orderedColumns,
  gridTemplateColumns,
  getItem,
  selectedFrameId,
  onSelectFrame,
  onScroll,
  dragActive,
}: TableBodyProps<T>) {
  if (isEmpty) {
    return <div className="empty-cell">No rows yet</div>;
  }

  return (
    <div
      ref={parentRef}
      onScroll={onScroll}
      className={
        dragActive
          ? "virtual-table-scroll column-drag-active"
          : "virtual-table-scroll"
      }
    >
      <div
        className="virtual-table-inner"
        style={{
          height: `${totalSize}px`,
          position: "relative",
        }}
      >
        {virtualRows.map((row) => {
          const rowItem = getItem(row.index);

          if (!rowItem) {
            return null;
          }

          const classes = ["virtual-table-row"];
          if (rowItem.idx === selectedFrameId) {
            classes.push("selected");
          }
          if (rowItem.style) {
            classes.push(rowItem.style);
          }

          return (
            <div
              key={row.key}
              className={classes.join(" ")}
              onClick={() => onSelectFrame(rowItem.idx)}
              style={{
                position: "absolute",
                top: `${row.start}px`,
                left: 0,
                width: "100%",
                height: `${row.size}px`,
                gridTemplateColumns,
              }}
            >
              {orderedColumns.map((column) => (
                <div data-column-id={column.id}>{column.render(rowItem)}</div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
