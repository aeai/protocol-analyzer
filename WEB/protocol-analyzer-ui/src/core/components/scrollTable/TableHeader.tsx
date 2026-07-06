import { RefObject, TargetedDragEvent, TargetedPointerEvent } from "preact";
import { ColumnMenu } from "./ColumnMenu.js";
import { ColumnMenuMode } from "./useColumnMenu.js";
import { ColumnInfo, ColumnMenuItem } from "./types.js";

type TableHeaderProps<T> = {
  headerRef: RefObject<HTMLDivElement | null>;
  orderedColumns: ColumnInfo<T>[];
  gridTemplateColumns: string;
  allColumns: ColumnInfo<T>[];
  visibleColumns: string[];
  dragColumnId: string | null;
  dragOverColumnId: string | null;
  openColumnMenuId: string | null;
  columnMenuMode: ColumnMenuMode;
  onCellDragStart: (
    columnId: string,
    e: TargetedDragEvent<HTMLDivElement>,
  ) => void;
  onHandleDragStart: (
    columnId: string,
    e: TargetedDragEvent<HTMLSpanElement>,
  ) => void;
  onHandleDragEnd: () => void;
  onDragOver: (e: TargetedDragEvent<HTMLDivElement>) => void;
  onDrop: (e: TargetedDragEvent<HTMLDivElement>) => void;
  onToggleMenu: (columnId: string) => void;
  onStartResize: (
    e: TargetedPointerEvent<HTMLDivElement>,
    columnId: string,
    minWidth: number,
  ) => void;
  onSetMenuMode: (mode: ColumnMenuMode) => void;
  onHideColumn: (columnId: string) => void;
  onResetWidth: (columnId: string) => void;
  onAddColumn: (columnId: string) => void;
  onCustomItem: (item: ColumnMenuItem) => void;
};

export function TableHeader<T>(props: TableHeaderProps<T>) {
  const { dragColumnId, dragOverColumnId, openColumnMenuId } = props;

  return (
    <div
      ref={props.headerRef}
      className="virtual-table-header"
      style={{ gridTemplateColumns: props.gridTemplateColumns }}
    >
      {props.orderedColumns.map((column, columnIndex) => (
        <div
          key={column.id}
          data-column-id={column.id}
          className={[
            "table-header-cell",
            dragColumnId === column.id ? "dragging" : "",
            dragOverColumnId === column.id ? "drag-over" : "",
          ].join(" ")}
          onDragStart={(e) => props.onCellDragStart(column.id, e)}
          onDragOver={props.onDragOver}
          onDrop={props.onDrop}
        >
          <span className="table-header-title">{column.title}</span>
          <span
            className="column-drag-handle"
            draggable
            onDragStart={(e) => props.onHandleDragStart(column.id, e)}
            onDragEnd={props.onHandleDragEnd}
            title="Drag to reorder column"
          >
            ⠿
          </span>

          <button
            className="column-menu-button"
            onClick={(e) => {
              e.stopPropagation();
              props.onToggleMenu(column.id);
            }}
          >
            ▾
          </button>
          <div
            className="column-resize-handle"
            onPointerDown={(e) =>
              props.onStartResize(e, column.id, column.minWidth ?? 48)
            }
          />
          {openColumnMenuId === column.id && (
            <ColumnMenu
              column={column}
              columnIndex={columnIndex}
              allColumns={props.allColumns}
              visibleColumns={props.visibleColumns}
              mode={props.columnMenuMode}
              onSetMode={props.onSetMenuMode}
              onHideColumn={props.onHideColumn}
              onResetWidth={props.onResetWidth}
              onAddColumn={props.onAddColumn}
              onCustomItem={props.onCustomItem}
            />
          )}
        </div>
      ))}
    </div>
  );
}
