import { Card } from "./Card.js";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef, useEffect, useState } from "preact/hooks";
import {
  AnalyzerPacket,
  ProtocolType,
  RingBuffer,
  TimeSeries,
} from "../../sdk/index.js";
import { UartData } from "../plugins/uart/UartData.js";
import { ColumnInfo } from "./TableUtils.js";
import { TargetedDragEvent } from "preact";
type ScrollTableProps<T extends TimeSeries> = {
  version: number;
  allColumns: ColumnInfo<T>[];
  getCount: () => number;
  getItem: (idx: number) => T;
  selectedFrameId: bigint | null;
  onSelectFrame: (id: bigint) => void;
};
type DropPreview = {
  left: number;
  width: number;
  mouseOffset: number;
  start: number;
  insertX: number;
} | null;
type DropIndicator = {
  left: number;
} | null;
export function ScrollTable<T extends TimeSeries>({
  version,
  allColumns,
  getCount,
  getItem,
  selectedFrameId,
  onSelectFrame,
}: ScrollTableProps<T>) {
  const parentRef = useRef(null);
  const autoScrollRef = useRef(true);
  const [openColumnMenuId, setOpenColumnMenuId] = useState<string | null>(null);
  const [dragColumnId, setDragColumnId] = useState<string | null>(null);
  const [dragOverColumnId, setDragOverColumnId] = useState<string | null>(null);
  const [columnMenuMode, setColumnMenuMode] = useState<"main" | "add">("main");
  const [visibleColumns, setVisibleColumns] = useState<string[]>(
    allColumns.map((c) => c.id),
  );
  const rowVirtualizer = useVirtualizer({
    count: getCount(),
    getScrollElement: () => parentRef.current,
    estimateSize: () => 28,
    overscan: 20,
    getItemKey: (index) => index,
    measureElement: undefined,
  });
  useEffect(() => {
    if (!autoScrollRef.current) {
      return;
    }

    if (getCount() === 0) {
      return;
    }
    rowVirtualizer.scrollToIndex(getCount() - 1, {
      align: "end",
    });
  }, [version]);

  function handleScroll() {
    const el = parentRef.current;

    if (!el) {
      return;
    }

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;

    autoScrollRef.current = distanceFromBottom < 50;
  }

  function jumpToEnd() {
    autoScrollRef.current = true;

    if (getCount() === 0) {
      return;
    }

    rowVirtualizer.scrollToIndex(getCount() - 1, {
      align: "end",
    });
  }
  function hideColumn(columnId: string) {
    setOpenColumnMenuId(null);
    setVisibleColumns((previous) => previous.filter((id) => id !== columnId));
  }
  function resetWidth(columnId: string) {
    setOpenColumnMenuId(null);
    setColumnWidths((previous) => ({
      ...previous,
      [columnId]: undefined,
    }));
  }
  function showColumn(columnId: string) {
    setVisibleColumns((previous) => [...previous, columnId]);
  }
  const columns = allColumns.filter((c) => visibleColumns.includes(c.id));
  const [columnOrder, setColumnOrder] = useState(columns.map((c) => c.id));

  const orderedColumns = columnOrder
    .map((id) => columns.find((c) => c.id === id))
    .filter((c): c is ColumnInfo<T> => c !== undefined);
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});
  const gridTemplateColumns = orderedColumns
    .map((c) =>
      columnWidths[c.id] !== undefined ? `${columnWidths[c.id]}px` : c.width,
    )
    .join(" ");
  const headerRef = useRef<HTMLDivElement | null>(null);
  const [dropPreview, setDropPreview] = useState<DropPreview>(null);

  const [dropIndicator, setDropIndicator] = useState<DropIndicator>(null);
  const pendingDropPreviewRef = useRef<DropPreview>(null);
  const dropPreviewRafRef = useRef<number | null>(null);
  function scheduleDropPreview(next: DropPreview) {
    pendingDropPreviewRef.current = next;
    if (dropPreviewRafRef.current !== null) {
      return;
    }

    dropPreviewRafRef.current = requestAnimationFrame(() => {
      dropPreviewRafRef.current = null;
      setDropPreview(pendingDropPreviewRef.current);
      setDropIndicator({ left: pendingDropPreviewRef.current.insertX });
    });
  }

  function clearColumnDrag() {
    setDragColumnId(null);
    setDragOverColumnId(null);
    setDropPreview(null);
    setDropIndicator(null);
    pendingDropPreviewRef.current = null;

    if (dropPreviewRafRef.current !== null) {
      cancelAnimationFrame(dropPreviewRafRef.current);
      dropPreviewRafRef.current = null;
    }
  }
  function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
    console.log(from, to);
    const result = [...items];
    const [removed] = result.splice(from, 1);
    result.splice(to, 0, removed);
    return result;
  }
  function dropColumn(e: TargetedDragEvent<HTMLDivElement>) {
    console.log("on drop");
    e.preventDefault();
    if (!dragColumnId) {
      clearColumnDrag();
      return;
    }
    const cell = getHeaderCellAtX(e.clientX);
    if (!cell) {
      return;
    }
    const cellRect = cell.getBoundingClientRect();
    const columnId = cell.dataset.columnId;
    const isAfter = e.clientX > cellRect.left + cellRect.width / 2;

    const from = columnOrder.indexOf(dragColumnId);
    let to = columnOrder.indexOf(columnId);
    if (!isAfter) {
      to -= 1;
    }
    const adjustedTo = from < to ? to : to + 1;
    console.log(dragColumnId, columnId);
    setColumnOrder(moveItem(columnOrder, from, adjustedTo));

    clearColumnDrag();
  }
  function dragOver(e: TargetedDragEvent<HTMLDivElement>) {
    if (!dragColumnId) return;
    e.preventDefault();
    const previous = pendingDropPreviewRef.current;

    if (!previous) {
      return;
    }
    const header = headerRef.current;
    const cell = getHeaderCellAtX(e.clientX);
    if (!header || !cell) {
      return;
    }
    const headerRect = header.getBoundingClientRect();
    const cellRect = cell.getBoundingClientRect();
    const isAfter = e.clientX > cellRect.left + cellRect.width / 2;

    const insertX = isAfter
      ? cellRect.right - headerRect.left
      : cellRect.left - headerRect.left;
    scheduleDropPreview({
      ...previous,
      left: previous.start + e.clientX - previous.mouseOffset,
      insertX: insertX,
    });
  }
  function getHeaderCellAtX(clientX: number): HTMLElement | null {
    const header = headerRef.current;
    if (!header) {
      return null;
    }

    const cells = Array.from(
      header.querySelectorAll<HTMLElement>(".table-header-cell"),
    );

    for (const cell of cells) {
      const rect = cell.getBoundingClientRect();

      if (clientX >= rect.left && clientX <= rect.right) {
        return cell;
      }
    }

    return null;
  }

  return (
    <Card bodyClassName="table-card-body">
      <div className="virtual-table" onDragOver={dragOver} onDrop={dropColumn}>
        {dropPreview && (
          <div
            className="column-drop-preview"
            style={{
              left: `${dropPreview.left}px`,
              width: `${dropPreview.width}px`,
            }}
          />
        )}
        {dropIndicator && (
          <div
            className="column-drop-indicator"
            style={{
              left: `${dropIndicator.left}px`,
            }}
          />
        )}
        <div
          ref={headerRef}
          className="virtual-table-header"
          style={{ gridTemplateColumns }}
        >
          {orderedColumns.map((column, columnIndex) => (
            <div
              key={column.id}
              data-column-id={column.id}
              className={[
                "table-header-cell",
                dragColumnId === column.id ? "dragging" : "",
                dragOverColumnId === column.id ? "drag-over" : "",
              ].join(" ")}
              onDragStart={(e) => {
                const header = headerRef.current;
                const cell = e.currentTarget;
                if (!header) {
                  return;
                }
                const headerRect = header.getBoundingClientRect();
                const cellRect = cell.getBoundingClientRect();
                const isAfter = e.clientX > cellRect.left + cellRect.width / 2;

                const insertX = isAfter
                  ? cellRect.right - headerRect.left
                  : cellRect.left - headerRect.left;
                setDragOverColumnId(column.id);
                scheduleDropPreview({
                  left: cellRect.left - headerRect.left,
                  start: cellRect.left - headerRect.left,
                  width: cellRect.width,
                  mouseOffset: e.clientX,
                  insertX: insertX,
                });
              }}
              onDragOver={dragOver}
              onDrop={dropColumn}
            >
              <span className="table-header-title">{column.title}</span>
              <span
                className="column-drag-handle"
                draggable
                onDragStart={(e) => {
                  setDragColumnId(column.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", column.id);
                }}
                onDragEnd={() => {
                  clearColumnDrag();
                }}
                title="Drag to reorder column"
              >
                ⠿
              </span>

              <button
                className="column-menu-button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenColumnMenuId(
                    openColumnMenuId === column.id ? null : column.id,
                  );
                  setColumnMenuMode("main");
                }}
              >
                ▾
              </button>
              <div
                className="column-resize-handle"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();

                  const startX = e.clientX;
                  const startWidth = e.currentTarget
                    .closest(".table-header-cell")!
                    .getBoundingClientRect().width;
                  ///Resize is flanky
                  const onMove = (ev: PointerEvent) => {
                    const nextWidth = Math.max(
                      column.minWidth ?? 48,
                      startWidth + ev.clientX - startX,
                    );

                    setColumnWidths((previous) => ({
                      ...previous,
                      [column.id]: nextWidth,
                    }));
                  };

                  const onUp = () => {
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                  };

                  window.addEventListener("pointermove", onMove);
                  window.addEventListener("pointerup", onUp);
                }}
              />
              {openColumnMenuId === column.id && (
                <div
                  className={
                    columnIndex < 2
                      ? "column-menu column-menu-left"
                      : "column-menu"
                  }
                >
                  {columnMenuMode === "main" ? (
                    <>
                      <button onClick={() => hideColumn(column.id)}>
                        Hide column
                      </button>
                      <button onClick={() => resetWidth(column.id)}>
                        Reset width
                      </button>
                      <button onClick={() => setColumnMenuMode("add")}>
                        Add Column
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="column-menu-back"
                        onClick={() => setColumnMenuMode("main")}
                      >
                        ← Back
                      </button>

                      <div className="column-menu-list">
                        {allColumns.map((candidate) => {
                          const isVisible = visibleColumns.includes(
                            candidate.id,
                          );

                          return (
                            <button
                              key={candidate.id}
                              disabled={isVisible}
                              onClick={() => {
                                showColumn(candidate.id);
                                setColumnMenuMode("main");
                                setOpenColumnMenuId(null);
                              }}
                            >
                              {candidate.title}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {getCount() === 0 ? (
          <div className="empty-cell">No rows yet</div>
        ) : (
          <div
            ref={parentRef}
            onScroll={handleScroll}
            className={
              dragColumnId
                ? "virtual-table-scroll column-drag-active"
                : "virtual-table-scroll"
            }
          >
            <div
              className="virtual-table-inner"
              style={{
                height: `${rowVirtualizer.getTotalSize()}px`,
                position: "relative",
              }}
            >
              {rowVirtualizer.getVirtualItems().map((row) => {
                const rowItem = getItem(row.index);

                if (!rowItem) {
                  return null;
                }

                return (
                  <div
                    key={row.key}
                    className={
                      rowItem.idx === selectedFrameId
                        ? "virtual-table-row selected"
                        : "virtual-table-row"
                    }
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
                      <div data-column-id={column.id}>
                        {column.render(rowItem)}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {!autoScrollRef.current && (
          <button
            className="jump-to-end-button"
            onClick={jumpToEnd}
            title="Jump to latest packet"
          >
            ↓ Live
          </button>
        )}
      </div>
    </Card>
  );
}
