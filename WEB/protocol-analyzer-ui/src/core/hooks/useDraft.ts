import { useMemo, useState } from "preact/hooks";

export function useDraft<T extends object>(target: T) {
  const [value, setValue] = useState<T>(() => ({ ...target }));
  const [committed, setCommitted] = useState(0);

  const set = <K extends keyof T>(key: K, next: T[K]) =>
    setValue((cur) => (cur[key] === next ? cur : { ...cur, [key]: next }));

  const dirty = useMemo(
    () =>
      (Object.keys(value) as (keyof T)[]).some((k) => value[k] !== target[k]),
    [value, target, committed],
  );

  const commit = () => {
    for (const k of Object.keys(value) as (keyof T)[]) target[k] = value[k];
    setCommitted((n) => n + 1);
  };

  const reset = () => setValue({ ...target });

  return { value, dirty, set, commit, reset };
}
