import { AnalyzerRuntime } from "../../system/analyzerRuntime";

type CaptureControlsProps = {
  runtime: AnalyzerRuntime;
  connectionState: string;
  captureEnabled: boolean;
  onAfterAction: () => void;
  onOpenTriggerSetup: () => void;
  onRearm: () => void;
};

export function CaptureControls({
  runtime,
  connectionState,
  captureEnabled,
  onAfterAction,
  onOpenTriggerSetup,
  onRearm,
}: CaptureControlsProps) {
  const connected = connectionState === "open";
  const rearmEnabled = runtime.session.getAll().some((p) => {
    const state = p.trigger?.bufferState;
    return state != null && state.state !== "disabled" && !state.continuous;
  });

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
        className="capture-button"
        title="Trigger Setup"
        aria-label="Trigger Setup"
        onClick={onOpenTriggerSetup}
      >
        <span className="capture-icon trigger-icon" aria-hidden="true" />
      </button>
      <button
        className="capture-button"
        title={
          rearmEnabled ? "Rearm" : "Rearm (single-shot triggers only)"
        }
        aria-label="Rearm"
        disabled={!rearmEnabled}
        onClick={onRearm}
      >
        <span className="capture-icon rearm-icon" aria-hidden="true" />
      </button>
    </div>
  );
}
