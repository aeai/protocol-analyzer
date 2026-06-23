import { useState } from "preact/hooks";
import { TargetedPointerEvent } from "preact";

export function useColumnResize() {
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});

  function resetWidth(columnId: string) {
    setColumnWidths((previous) => ({
      ...previous,
      [columnId]: undefined,
    }));
  }

  function startResize(
    e: TargetedPointerEvent<HTMLDivElement>,
    columnId: string,
    minWidth: number,
  ) {
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const cell = e.currentTarget.closest(".table-header-cell");

    if (!cell) {
      return;
    }

    const startWidth = cell.getBoundingClientRect().width;

    ///Resize is flanky
    const onMove = (ev: PointerEvent) => {
      const nextWidth = Math.max(minWidth, startWidth + ev.clientX - startX);

      setColumnWidths((previous) => ({
        ...previous,
        [columnId]: nextWidth,
      }));
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  return { columnWidths, resetWidth, startResize };
}
