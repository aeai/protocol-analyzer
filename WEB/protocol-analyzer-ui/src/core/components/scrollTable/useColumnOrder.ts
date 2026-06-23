import { useRef, useState, useEffect } from "preact/hooks";
import { TargetedDragEvent } from "preact";
import { DropPreview, DropIndicator, ColumnInfo } from "./types.js";
import { moveItem, getHeaderCellAtX, computeInsertX } from "./utils.js";

export function useColumnOrder<T>(columns: ColumnInfo<T>[]) {
  const headerRef = useRef<HTMLDivElement | null>(null);
  const [columnOrder, setColumnOrder] = useState(columns.map((c) => c.id));
  const [dragColumnId, setDragColumnId] = useState<string | null>(null);
  const [dragOverColumnId, setDragOverColumnId] = useState<string | null>(null);
  const [dropPreview, setDropPreview] = useState<DropPreview>(null);
  const [dropIndicator, setDropIndicator] = useState<DropIndicator>(null);
  const pendingDropPreviewRef = useRef<DropPreview>(null);
  const dropPreviewRafRef = useRef<number | null>(null);

  const columnIdsKey = columns.map((c) => c.id).join("|");
  useEffect(() => {
    setColumnOrder((previous) => {
      const known = new Set(previous);
      const additions = columns
        .filter((c) => !known.has(c.id))
        .map((c) => c.id);
      return additions.length ? [...previous, ...additions] : previous;
    });
  }, [columnIdsKey]);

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

  function dropColumn(e: TargetedDragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (!dragColumnId) {
      clearColumnDrag();
      return;
    }
    const cell = getHeaderCellAtX(headerRef.current, e.clientX);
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
    const cell = getHeaderCellAtX(headerRef.current, e.clientX);
    if (!header || !cell) {
      return;
    }
    const headerRect = header.getBoundingClientRect();
    const cellRect = cell.getBoundingClientRect();
    const insertX = computeInsertX(headerRect, cellRect, e.clientX);
    scheduleDropPreview({
      ...previous,
      left: previous.start + e.clientX - previous.mouseOffset,
      insertX: insertX,
    });
  }

  function onCellDragStart(
    columnId: string,
    e: TargetedDragEvent<HTMLDivElement>,
  ) {
    const header = headerRef.current;
    const cell = e.currentTarget;
    if (!header) {
      return;
    }
    const headerRect = header.getBoundingClientRect();
    const cellRect = cell.getBoundingClientRect();
    const insertX = computeInsertX(headerRect, cellRect, e.clientX);
    setDragOverColumnId(columnId);
    scheduleDropPreview({
      left: cellRect.left - headerRect.left,
      start: cellRect.left - headerRect.left,
      width: cellRect.width,
      mouseOffset: e.clientX,
      insertX: insertX,
    });
  }

  // Fired by the small drag handle inside a cell; marks which column is moving.
  function onHandleDragStart(
    columnId: string,
    e: TargetedDragEvent<HTMLSpanElement>,
  ) {
    setDragColumnId(columnId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", columnId);
  }

  return {
    headerRef,
    columnOrder,
    dragColumnId,
    dragOverColumnId,
    dropPreview,
    dropIndicator,
    dragOver,
    dropColumn,
    clearColumnDrag,
    onCellDragStart,
    onHandleDragStart,
  };
}
