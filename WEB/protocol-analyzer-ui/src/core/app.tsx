import { useEffect, useState } from "preact/hooks";
import preactLogo from "./assets/preact.svg";
import viteLogo from "/vite.svg";
import "./app.css";
import { Card } from "./components/Card";
import { TopBar } from "./components/TopBar";
import { useWebSocket } from "./hooks/webSocket";
import { ProtocolTable } from "./components/ProtocolTable";
export function App() {
  const [selectedFrameId, setSelectedFrameId] = useState(null);
  const { connectionState, messages } = useWebSocket();

  return (
    <div className="app-container">
      <TopBar title="Protocol Analyzer" connectionState={connectionState} />
      <main className="main-grid">
        <ProtocolTable
          frames={messages}
          selectedFrameId={selectedFrameId}
          onSelectFrame={setSelectedFrameId}
        />
      </main>
    </div>
  );
}
