import {
  TIME_UNITS,
  formatTimestamp,
  getTimeUnit,
  setTimeUnit,
  timeUnitLabel,
} from "../../sdk";
import { ColumnInfo } from "../components/scrollTable/types";

export function timeColumn<T extends { time: bigint }>(
  overrides?: Partial<ColumnInfo<T>>,
): ColumnInfo<T> {
  return {
    id: "time",
    title: "Time",
    width: "120px",
    defaultVisible: true,
    render: (data: T) => (
      <div className="mono">{formatTimestamp(data.time, getTimeUnit())}</div>
    ),
    menuItems: () =>
      TIME_UNITS.map((unit) => ({
        label: timeUnitLabel(unit),
        checked: getTimeUnit() === unit,
        onClick: () => setTimeUnit(unit),
      })),
    ...overrides,
  };
}
