import { ColumnInfo } from "./types.js";
import { ColumnMenuMode } from "./useColumnMenu.js";

type ColumnMenuProps<T> = {
  column: ColumnInfo<T>;
  columnIndex: number;
  allColumns: ColumnInfo<T>[];
  visibleColumns: string[];
  mode: ColumnMenuMode;
  onSetMode: (mode: ColumnMenuMode) => void;
  onHideColumn: (columnId: string) => void;
  onResetWidth: (columnId: string) => void;
  onAddColumn: (columnId: string) => void;
};

export function ColumnMenu<T>({
  column,
  columnIndex,
  allColumns,
  visibleColumns,
  mode,
  onSetMode,
  onHideColumn,
  onResetWidth,
  onAddColumn,
}: ColumnMenuProps<T>) {
  return (
    <div
      className={
        columnIndex < 2 ? "column-menu column-menu-left" : "column-menu"
      }
    >
      {mode === "main" ? (
        <>
          <button onClick={() => onHideColumn(column.id)}>Hide column</button>
          <button onClick={() => onResetWidth(column.id)}>Reset width</button>
          <button onClick={() => onSetMode("add")}>Add Column</button>
        </>
      ) : (
        <>
          <button
            className="column-menu-back"
            onClick={() => onSetMode("main")}
          >
            ← Back
          </button>

          <div className="column-menu-list">
            {allColumns.map((candidate) => {
              const isVisible = visibleColumns.includes(candidate.id);

              return (
                <button
                  key={candidate.id}
                  disabled={isVisible}
                  onClick={() => onAddColumn(candidate.id)}
                >
                  {candidate.title}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
