import { useEffect, useReducer, useState, useRef } from "preact/hooks";
import preactLogo from "./assets/preact.svg";
import viteLogo from "/vite.svg";
import "./app.css";
import { Card } from "./components/Card.js";
import { useWebSocket } from "./hooks/webSocket.js";
import { AnalyzerRuntime, createAnalyzerHost } from "./analyzerRuntime";
import { CaptureScreen } from "./screens/capture/CaptureScreen";
import { ProbesScreen } from "./screens/ProbesScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { StatusBadge } from "./components/StatusBadge";
import { AnalyzerPacket } from "../sdk";
export function App() {
  const runtimeRef = useRef(new AnalyzerRuntime());

  const [screen, setScreen] = useState<"capture" | "probes" | "settings">(
    "capture",
  );
  const packetRefreshCallbackRef = useRef<(() => void) | null>(null);
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [captureEnabled, SetCaptureEnabled] = useState(false);
  const { connectionState, sendCommand } = useWebSocket(
    runtimeRef.current,
    () => packetRefreshCallbackRef.current?.(),
  );

  runtimeRef.current.cmdTranslator.sendCommand = sendCommand;

  useEffect(() => {
    const unsubscribe = runtimeRef.current.cmdTranslator.onCommand.subscribe(
      () => SetCaptureEnabled(runtimeRef.current.session.captureEnabled),
    );
    return unsubscribe;
  }, []);

  const [, tick] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    if (connectionState !== "open" || !captureEnabled) {
      return;
    }
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [connectionState, captureEnabled]);

  return (
    <div
      className={navCollapsed ? "app-container nav-collapsed" : "app-container"}
    >
      <aside className="app-nav">
        <div className="nav-title">
          <div className="nav-brand">
            <div className="nav-app-name">Protocol Analyzer</div>
          </div>
          <button
            className="nav-collapse-button"
            onClick={() => setNavCollapsed((v) => !v)}
            title={navCollapsed ? "Expand" : "Collapse"}
          >
            ☰
          </button>
        </div>
        <div className="nav-section-title">Navigation</div>
        <button
          className={screen === "capture" ? "nav-button active" : "nav-button"}
          onClick={() => setScreen("capture")}
        >
          <span className="nav-icon">◉</span>
          <span className="nav-label">Capture</span>
        </button>
        <button
          className={screen === "probes" ? "nav-button active" : "nav-button"}
          onClick={() => setScreen("probes")}
        >
          <span className="nav-icon">⬡</span>
          <span className="nav-label">Probes</span>
        </button>
        <button
          className={screen === "settings" ? "nav-button active" : "nav-button"}
          onClick={() => setScreen("settings")}
        >
          <span className="nav-icon">⚙</span>
          <span className="nav-label">Settings</span>
        </button>
      </aside>

      <header className="app-titlebar">
        <div className="titlebar-page">
          {screen === "capture" && "Capture"}
          {screen === "probes" && "Probes"}
          {screen === "settings" && "Settings"}
        </div>

        <div className="titlebar-status">
          <button
            className={`capture-button ${
              connectionState !== "open"
                ? "disconnected"
                : captureEnabled
                  ? "capturing"
                  : "stopped"
            }`}
            disabled={connectionState !== "open"}
            title={
              connectionState !== "open"
                ? "Not connected"
                : captureEnabled
                  ? "Stop capture"
                  : "Start capture"
            }
            aria-label={
              connectionState !== "open"
                ? "Not connected"
                : captureEnabled
                  ? "Stop capture"
                  : "Start capture"
            }
            onClick={() => {
              if (!runtimeRef.current.session.captureEnabled) {
                runtimeRef.current.packets.clear();
                runtimeRef.current.session.onSessionStart();
                runtimeRef.current.cmdTranslator.enableCapture(true);
              } else {
                runtimeRef.current.session.onSessionEnd();
                runtimeRef.current.cmdTranslator.enableCapture(false);
              }
            }}
          >
            <span className="capture-icon">
              {connectionState !== "open" ? "▶" : captureEnabled ? "■" : "▶"}
            </span>
          </button>
          <button
            title="Clear Data"
            aria-label="Clear Data"
            onClick={() => {
              runtimeRef.current.session.ClearData();
              tick(1);
            }}
          >
            <span className="capture-icon trash-icon" aria-hidden="true" />
          </button>
          <StatusBadge state={connectionState} />
        </div>
      </header>

      <main className="app-main">
        {screen === "capture" && (
          <CaptureScreen
            runtime={runtimeRef.current}
            registerPacketRefreshCallback={(callback) => {
              packetRefreshCallbackRef.current = callback;
            }}
          />
        )}
        {screen === "probes" && <ProbesScreen />}
        {screen === "settings" && <SettingsScreen />}
      </main>

      <footer className="app-status">
        Packets: {runtimeRef.current.session.packageCount} | Dropped: 0 |
        Buffer:{" "}
        {runtimeRef.current.packets.count == runtimeRef.current.packets.capacity
          ? "full"
          : runtimeRef.current.packets.count}
      </footer>
    </div>
  );
}
