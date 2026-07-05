import { useRef, useEffect } from "preact/hooks";
import { useVirtualizer } from "@tanstack/react-virtual";

export function useLiveTail(getCount: () => number, version: number) {
  const parentRef = useRef<HTMLDivElement | null>(null);
  const autoScrollRef = useRef(true);
  const lastScrollTopRef = useRef(0);

  const rowVirtualizer = useVirtualizer({
    count: getCount(),
    getScrollElement: () => parentRef.current,
    estimateSize: () => 28,
    overscan: 20,
    getItemKey: (index) => index,
    measureElement: undefined,
  });

  useEffect(() => {
    if (!autoScrollRef.current) {
      return;
    }

    if (getCount() === 0) {
      return;
    }

    rowVirtualizer.scrollToIndex(getCount() - 1, {
      align: "end",
    });
  }, [version]);

  function handleScroll() {
    const el = parentRef.current;

    if (!el) {
      return;
    }

    const scrollTop = el.scrollTop;
    const distanceFromBottom = el.scrollHeight - scrollTop - el.clientHeight;
    const scrolledUp = scrollTop < lastScrollTopRef.current - 1;
    lastScrollTopRef.current = scrollTop;

    if (scrolledUp && distanceFromBottom >= 50) {
      autoScrollRef.current = false;
    } else if (distanceFromBottom < 50) {
      autoScrollRef.current = true;
    }
  }

  function jumpToEnd() {
    autoScrollRef.current = true;

    if (getCount() === 0) {
      return;
    }

    rowVirtualizer.scrollToIndex(getCount() - 1, {
      align: "end",
    });
  }

  return { parentRef, autoScrollRef, rowVirtualizer, handleScroll, jumpToEnd };
}
