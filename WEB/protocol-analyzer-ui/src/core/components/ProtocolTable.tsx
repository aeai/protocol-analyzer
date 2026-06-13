import { Card } from "./Card.js";
import { useVirtualizer } from "@tanstack/react-virtual";
import { AnalyzerRuntime } from "../analyzerRuntime.js";
import { useRef, useEffect } from "preact/hooks";
import { ProtocolType } from "../../sdk";
type ProtocolTableProps = {
  runtime: AnalyzerRuntime;
  selectedFrameId: string | null;
  onSelectFrame: (id: string) => void;
  version: number;
};

export function ProtocolTable({
  runtime,
  selectedFrameId,
  onSelectFrame,
  version,
}: ProtocolTableProps) {
  const parentRef = useRef(null);
  const autoScrollRef = useRef(true);

  const rowVirtualizer = useVirtualizer({
    count: runtime.packets.count,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 28,
    overscan: 20,
  });

  useEffect(() => {
    if (!autoScrollRef.current) {
      return;
    }

    if (runtime.packets.count === 0) {
      return;
    }
    rowVirtualizer.scrollToIndex(runtime.packets.count - 1, {
      align: "end",
    });
  }, [version]);

  function handleScroll() {
    const el = parentRef.current;

    if (!el) {
      return;
    }

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;

    autoScrollRef.current = distanceFromBottom < 50;
    console.log("AutoScroll ", autoScrollRef.current);
  }

  return (
    <Card title="Captured Frames" bodyClassName="table-card-body">
      <div className="virtual-table">
        <div className="virtual-table-header">
          <div>Index</div>
          <div>Time</div>
          <div>Channel</div>
          <div>Protocol</div>
          <div>Raw</div>
        </div>

        {runtime.packets.count === 0 ? (
          <div className="empty-cell">No frames yet</div>
        ) : (
          <div
            ref={parentRef}
            onScroll={handleScroll}
            className="virtual-table-scroll"
          >
            <div
              className="virtual-table-inner"
              style={{
                height: `${rowVirtualizer.getTotalSize()}px`,
                position: "relative",
              }}
            >
              {rowVirtualizer.getVirtualItems().map((row) => {
                const frame = runtime.packets.get(row.index);

                if (!frame) {
                  return null;
                }

                return (
                  <div
                    key={frame.id}
                    className={
                      frame.id === selectedFrameId
                        ? "virtual-table-row selected"
                        : "virtual-table-row"
                    }
                    onClick={() => onSelectFrame(frame.id)}
                    // style={{
                    //   position: "absolute",
                    //   top: 0,
                    //   left: 0,
                    //   width: "100%",
                    //   height: `${row.size}px`,
                    //   transform: `translateY(${row.start}px)`,
                    // }}
                    style={{
                      position: "absolute",
                      top: `${row.start}px`,
                      left: 0,
                      width: "100%",
                      height: `${row.size}px`,
                    }}
                  >
                    <div>{frame.idx.toString()}</div>
                    <div>{frame.time.toString()}</div>
                    <div>{frame.channel}</div>
                    <div>{ProtocolType[frame.protocol]}</div>
                    <div className="mono">
                      {truncate(uint8ArrayToHex(frame.payload), 42)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

function formatTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleTimeString();
}

function uint8ArrayToHex(bytes: Uint8Array) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
    .join(" ");
}

function truncate(text, maxLen) {
  if (!text) return "";
  return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text;
}
