import { useState } from "preact/hooks";
import { Card } from "./Card.js";
import { TimeSeries } from "../../sdk/index.js";
import { ColumnInfo, ColumnMenuItem, ScrollTableProps } from "./scrollTable/types.js";
import { useLiveTail } from "./scrollTable/useLiveTail.js";
import { useColumnVisibility } from "./scrollTable/useColumnVisibility.js";
import { useColumnOrder } from "./scrollTable/useColumnOrder.js";
import { useColumnResize } from "./scrollTable/useColumnResize.js";
import { useColumnMenu } from "./scrollTable/useColumnMenu.js";
import { DropOverlays } from "./scrollTable/DropOverlays.js";
import { TableHeader } from "./scrollTable/TableHeader.js";
import { TableBody } from "./scrollTable/TableBody.js";

export function ScrollTable<T extends TimeSeries>({
  version,
  allColumns,
  getCount,
  getItem,
  selectedSet,
  onSelectRow,
}: ScrollTableProps<T>) {
  const { parentRef, autoScrollRef, rowVirtualizer, handleScroll, jumpToEnd } =
    useLiveTail(getCount, version);

  const { visibleColumns, hideColumn, showColumn } =
    useColumnVisibility(allColumns);
  const columns = allColumns.filter((c) => visibleColumns.includes(c.id));

  const order = useColumnOrder(columns);
  const orderedColumns = order.columnOrder
    .map((id) => columns.find((c) => c.id === id))
    .filter((c): c is ColumnInfo<T> => c !== undefined);

  const { columnWidths, resetWidth, startResize } = useColumnResize();
  const gridTemplateColumns = orderedColumns
    .map((c) =>
      columnWidths[c.id] !== undefined ? `${columnWidths[c.id]}px` : c.width,
    )
    .join(" ");

  const menu = useColumnMenu();
  const [, setTick] = useState(0);

  const onCustomItem = (item: ColumnMenuItem) => {
    item.onClick();
    if (!item.keepOpen) {
      menu.closeMenu();
    }
    setTick((t) => t + 1);
  };

  const onHideColumn = (id: string) => {
    menu.closeMenu();
    hideColumn(id);
  };
  const onResetWidth = (id: string) => {
    menu.closeMenu();
    resetWidth(id);
  };
  const onAddColumn = (id: string) => {
    showColumn(id);
    menu.setColumnMenuMode("main");
    menu.closeMenu();
  };

  return (
    <Card bodyClassName="table-card-body">
      <div
        className="virtual-table"
        onDragOver={order.dragOver}
        onDrop={order.dropColumn}
      >
        <DropOverlays
          dropPreview={order.dropPreview}
          dropIndicator={order.dropIndicator}
        />
        <TableHeader
          headerRef={order.headerRef}
          orderedColumns={orderedColumns}
          gridTemplateColumns={gridTemplateColumns}
          allColumns={allColumns}
          visibleColumns={visibleColumns}
          dragColumnId={order.dragColumnId}
          dragOverColumnId={order.dragOverColumnId}
          openColumnMenuId={menu.openColumnMenuId}
          columnMenuMode={menu.columnMenuMode}
          onCellDragStart={order.onCellDragStart}
          onHandleDragStart={order.onHandleDragStart}
          onHandleDragEnd={order.clearColumnDrag}
          onDragOver={order.dragOver}
          onDrop={order.dropColumn}
          onToggleMenu={menu.toggleMenu}
          onStartResize={startResize}
          onSetMenuMode={menu.setColumnMenuMode}
          onHideColumn={onHideColumn}
          onResetWidth={onResetWidth}
          onAddColumn={onAddColumn}
          onCustomItem={onCustomItem}
        />

        <TableBody
          parentRef={parentRef}
          isEmpty={getCount() === 0}
          totalSize={rowVirtualizer.getTotalSize()}
          virtualRows={rowVirtualizer.getVirtualItems()}
          orderedColumns={orderedColumns}
          gridTemplateColumns={gridTemplateColumns}
          getItem={getItem}
          selectedSet={selectedSet}
          onSelectRow={onSelectRow}
          onScroll={handleScroll}
          dragActive={!!order.dragColumnId}
        />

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
