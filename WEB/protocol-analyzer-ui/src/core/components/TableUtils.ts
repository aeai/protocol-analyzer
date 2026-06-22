import { ComponentChildren } from "preact";

export type ColumnInfo<TRowData> = {
  id: string;
  title: string;
  width: string;
  render: (data: TRowData) => ComponentChildren;
};
