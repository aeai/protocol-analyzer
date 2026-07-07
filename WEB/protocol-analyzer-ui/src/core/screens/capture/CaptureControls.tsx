import { AnalyzerRuntime } from "../../system/analyzerRuntime";

type CaptureControlsProps = {
  runtime: AnalyzerRuntime;
  connectionState: string;
  captureEnabled: boolean;
  onAfterAction: () => void;
  onOpenTriggerSetup: () => void;
  onRearm: () => void;
  onExport: () => void;
  onImport: () => void;
};

export function CaptureControls({
  runtime,
  connectionState,
  captureEnabled,
  onAfterAction,
  onOpenTriggerSetup,
  onRearm,
  onExport,
  onImport,
}: CaptureControlsProps) {
  const connected = connectionState === "open";
  const rearmEnabled = runtime.session.getAll().some((p) => {
    const state = p.trigger?.bufferState;
    return state != null && state.state !== "disabled" && !state.continuous;
  });

  const master = runtime.session
    .getAll()
    .find((p) => p.trigger?.bufferState.isMaster);
  const triggerState = master?.trigger.bufferState.state ?? "disabled";
  const triggerMode =
    master == null
      ? "Off"
      : master.trigger.bufferState.continuous
        ? "Continuous"
        : "Single";
  const triggerTitle =
    master == null
      ? "Trigger Setup — trigger disabled"
      : `Trigger Setup — ${triggerMode}, ${triggerState}` +
        ` (master: ${master.friendlyName})`;

  function toggleCapture() {
    if (!runtime.session.captureEnabled) {
      runtime.session.onSessionStart();
      runtime.cmdTranslator.enableCapture(true);
    } else {
      runtime.session.onSessionEnd();
      runtime.cmdTranslator.enableCapture(false);
    }
    onAfterAction();
  }

  function clearData() {
    runtime.session.ClearData();
    onAfterAction();
  }

  return (
    <div
      className="capture-controls"
      role="group"
      aria-label="Capture controls"
    >
      <button
        className={`capture-button ${
          !connected ? "disconnected" : captureEnabled ? "capturing" : "stopped"
        }`}
        disabled={!connected}
        title={
          !connected
            ? "Not connected"
            : captureEnabled
              ? "Stop capture"
              : "Start capture"
        }
        aria-label={
          !connected
            ? "Not connected"
            : captureEnabled
              ? "Stop capture"
              : "Start capture"
        }
        onClick={toggleCapture}
      >
        <span className="capture-icon">
          {!connected ? "▶" : captureEnabled ? "■" : "▶"}
        </span>
      </button>
      <button
        className="capture-button"
        title="Clear Data"
        aria-label="Clear Data"
        onClick={clearData}
      >
        <span className="capture-icon clear-icon" aria-hidden="true" />
      </button>
      <button
        className={`capture-button trigger-status state-${triggerState}`}
        title={triggerTitle}
        aria-label={triggerTitle}
        onClick={onOpenTriggerSetup}
      >
        <span className="capture-icon trigger-icon" aria-hidden="true" />
        <span className="trigger-status-label">{triggerMode}</span>
      </button>
      <button
        className={`capture-button ${
          rearmEnabled && triggerMode === "Single"
            ? `state-${triggerState}`
            : ""
        }`}
        title={rearmEnabled ? "Rearm" : "Rearm (single-shot triggers only)"}
        aria-label="Rearm"
        disabled={!rearmEnabled}
        onClick={onRearm}
      >
        <span className="capture-icon rearm-icon" aria-hidden="true" />
      </button>
      <button
        className="capture-button"
        title={
          captureEnabled
            ? "Export (stop capture first)"
            : "Export captured data"
        }
        aria-label="Export captured data"
        disabled={captureEnabled}
        onClick={onExport}
      >
        <span className="capture-icon">⭳</span>
      </button>
      <button
        className="capture-button"
        title={
          captureEnabled
            ? "Import (stop capture first)"
            : "Import captured data"
        }
        aria-label="Import captured data"
        disabled={captureEnabled}
        onClick={onImport}
      >
        <span className="capture-icon">⭱</span>
      </button>
    </div>
  );
}
