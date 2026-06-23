import { useState } from "preact/hooks";
import { ColumnInfo } from "./types";

export function useColumnVisibility<T>(allColumns: ColumnInfo<T>[]) {
  const [visibleColumns, setVisibleColumns] = useState<string[]>(
    allColumns.filter((c) => c.defaultVisible).map((c) => c.id),
  );

  function hideColumn(columnId: string) {
    setVisibleColumns((previous) => previous.filter((id) => id !== columnId));
  }

  function showColumn(columnId: string) {
    setVisibleColumns((previous) => [...previous, columnId]);
  }

  return { visibleColumns, hideColumn, showColumn };
}
