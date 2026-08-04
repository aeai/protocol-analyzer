import { useEffect, useReducer, useState, useRef } from "preact/hooks";
import "./app.css";
import { useWebSocket } from "./hooks/webSocket.js";
import { AnalyzerRuntime } from "./system/analyzerRuntime";
import { CaptureScreen } from "./screens/capture/CaptureScreen";
import { StatusBadge } from "./components/StatusBadge";
import { TriggerBars } from "./components/TriggerBars";
import { Probe } from "./probes";

type Screen = { kind: "capture" } | { kind: "probe"; id: string };

export function App() {
  const runtimeRef = useRef(new AnalyzerRuntime());

  const [screen, setScreen] = useState<Screen>({ kind: "capture" });
  const [probes, setProbes] = useState<(Probe | null)[]>(() => [
    ...runtimeRef.current.probes,
  ]);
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
  useEffect(() => {
    const unsubscribe = runtimeRef.current.onProbeAttached.subscribe(() =>
      setProbes([...runtimeRef.current.probes]),
    );
    return unsubscribe;
  }, []);

  const activeSlot =
    screen.kind === "probe"
      ? probes.findIndex((probe) => probe?.id === screen.id)
      : -1;
  const activeProbe = activeSlot >= 0 ? probes[activeSlot] : null;

  useEffect(() => {
    if (screen.kind === "probe" && !activeProbe) {
      setScreen({ kind: "capture" });
    }
  }, [screen, activeProbe]);

  const ProbeScreen = activeProbe
    ? runtimeRef.current.probeRepository.getScreenComponent(activeProbe.type)
    : undefined;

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
          className={screen.kind === "capture" ? "nav-button active" : "nav-button"}
          onClick={() => setScreen({ kind: "capture" })}
        >
          <span className="nav-icon nav-icon-capture" aria-hidden="true" />
          <span className="nav-label">Capture</span>
        </button>
        {probes.map((probe, slot) =>
          probe ? (
            <button
              key={probe.id}
              className={
                screen.kind === "probe" && screen.id === probe.id
                  ? "nav-button active"
                  : "nav-button"
              }
              onClick={() => setScreen({ kind: "probe", id: probe.id })}
              title={`${probe.friendlyName} — slot ${slot + 1}`}
            >
              <span
                className={`nav-icon ${runtimeRef.current.probeRepository.getNavIcon(probe.type)}`}
                aria-hidden="true"
              />
              <span className="nav-label">{probe.friendlyName}</span>
              <span className="nav-slot-badge">S{slot + 1}</span>
            </button>
          ) : null,
        )}
      </aside>

      <header className="app-titlebar">
        <div className="titlebar-page">
          {screen.kind === "capture" && "Capture"}
          {activeProbe && `${activeProbe.friendlyName} — Slot ${activeSlot + 1}`}
        </div>

        <div className="titlebar-status">
          <StatusBadge state={connectionState} />
        </div>
      </header>

      <main className="app-main">
        {screen.kind === "capture" && (
          <CaptureScreen
            runtime={runtimeRef.current}
            connectionState={connectionState}
            captureEnabled={captureEnabled}
            onControlsChanged={() => tick(1)}
            registerPacketRefreshCallback={(callback) => {
              packetRefreshCallbackRef.current = callback;
            }}
          />
        )}
        {activeProbe &&
          (ProbeScreen ? (
            <ProbeScreen
              key={activeProbe.id}
              probe={activeProbe}
              runtime={runtimeRef.current}
            />
          ) : (
            <div className="probe-notice">
              No settings screen is registered for this probe type.
            </div>
          ))}
      </main>

      <footer className="app-status">
        <span className="app-status-counters">
          Packets: {runtimeRef.current.session.packageCount} | Dropped:{" "}
          {runtimeRef.current.session.droppedPackages}
        </span>
        <TriggerBars plugins={runtimeRef.current.session.getAll()} />
      </footer>
    </div>
  );
}
