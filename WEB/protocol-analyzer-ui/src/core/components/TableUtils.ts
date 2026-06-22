import { ComponentChildren } from "preact";

export type ColumnInfo<TRowData> = {
  id: string;
  title: string;
  width: string;
  minWidth?: number;
  defaultVisible: boolean;
  render: (data: TRowData) => ComponentChildren;
};
