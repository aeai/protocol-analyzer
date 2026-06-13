import { useEffect, useState, useRef } from "preact/hooks";
import preactLogo from "./assets/preact.svg";
import viteLogo from "/vite.svg";
import "./app.css";
import { Card } from "./components/Card.js";
import { TopBar } from "./components/TopBar.js";
import { useWebSocket } from "./hooks/webSocket.js";
import { ProtocolTable } from "./components/ProtocolTable.js";
import { AnalyzerRuntime } from "./analyzerRuntime";
export function App() {
  const [selectedFrameId, setSelectedFrameId] = useState(null);
  const runtimeRef = useRef(new AnalyzerRuntime());

  const [packetVersion, setPacketVersion] = useState(0);

  const refreshScheduledRef = useRef(false);

  function requestPacketRefresh() {
    if (refreshScheduledRef.current) {
      return;
    }

    refreshScheduledRef.current = true;
    requestAnimationFrame(() => {
      refreshScheduledRef.current = false;
      setPacketVersion((v) => v + 1);
    });
  }

  const { connectionState } = useWebSocket(
    runtimeRef.current,
    requestPacketRefresh,
  );
  return (
    <div className="app-container">
      <TopBar title="Protocol Analyzer" connectionState={connectionState} />
      <main className="main-grid">
        <ProtocolTable
          runtime={runtimeRef.current}
          selectedFrameId={selectedFrameId}
          onSelectFrame={setSelectedFrameId}
          version={packetVersion}
        />
      </main>
    </div>
  );
}
