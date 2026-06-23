import { useState } from "preact/hooks";

export type ColumnMenuMode = "main" | "add";

export function useColumnMenu() {
  const [openColumnMenuId, setOpenColumnMenuId] = useState<string | null>(null);
  const [columnMenuMode, setColumnMenuMode] = useState<ColumnMenuMode>("main");

  function toggleMenu(columnId: string) {
    setOpenColumnMenuId(openColumnMenuId === columnId ? null : columnId);
    setColumnMenuMode("main");
  }

  function closeMenu() {
    setOpenColumnMenuId(null);
  }

  return {
    openColumnMenuId,
    columnMenuMode,
    setColumnMenuMode,
    toggleMenu,
    closeMenu,
  };
}
