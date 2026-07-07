import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { AnalyzerHost, TimeSeries } from "../../../sdk";

export function useRowSelection(host: AnalyzerHost) {
  const [selected, setSelected] = useState<number[]>(host.selection.selected);

  useEffect(() => host.selection.onChanged.subscribe(setSelected), [host]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const onSelectRow = useCallback(
    (row: TimeSeries) => {
      if (row.indexList.length === 0) {
        return;
      }
      host.selection.select(row.indexList);
    },
    [host],
  );

  return { selectedSet, onSelectRow };
}
