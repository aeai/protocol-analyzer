import { ComponentChildren } from "preact";
import { TimeSeries } from "../../../sdk/index.js";

export type ScrollTableProps<T extends TimeSeries> = {
  version: number;
  allColumns: ColumnInfo<T>[];
  getCount: () => number;
  getItem: (idx: number) => T;
  selectedSet: Set<number>;
  onSelectRow: (row: T) => void;
};

export type DropPreview = {
  left: number;
  width: number;
  mouseOffset: number;
  start: number;
  insertX: number;
} | null;

export type DropIndicator = {
  left: number;
} | null;

export type ColumnMenuItem = {
  label: string;
  onClick: () => void;
  checked?: boolean;
  separator?: boolean;
  keepOpen?: boolean;
};

export type ColumnInfo<TRowData> = {
  id: string;
  title: string;
  width: string;
  minWidth?: number;
  defaultVisible: boolean;
  render: (data: TRowData) => ComponentChildren;
  menuItems?: () => ColumnMenuItem[];
};
