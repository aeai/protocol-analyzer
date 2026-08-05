import { Fragment } from "preact";
import { ColumnInfo, ColumnMenuItem } from "./types.js";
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
  onCustomItem: (item: ColumnMenuItem) => void;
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
  onCustomItem,
}: ColumnMenuProps<T>) {
  const customItems = column.menuItems?.() ?? [];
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
          {customItems.length > 0 && (
            <>
              <div className="column-menu-divider" />
              {customItems.map((item) => (
                <Fragment key={item.label}>
                  {item.separator && <div className="column-menu-divider" />}
                  <button
                    className={
                      item.checked
                        ? "column-menu-item column-menu-item-checked"
                        : "column-menu-item"
                    }
                    onClick={() => onCustomItem(item)}
                  >
                    <span className="column-menu-check">
                      {item.checked ? "✓" : ""}
                    </span>
                    {item.label}
                  </button>
                </Fragment>
              ))}
            </>
          )}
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
