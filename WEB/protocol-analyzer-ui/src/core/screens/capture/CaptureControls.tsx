import { AnalyzerRuntime } from "../../analyzerRuntime";

type CaptureControlsProps = {
  runtime: AnalyzerRuntime;
  connectionState: string;
  captureEnabled: boolean;
  onAfterAction: () => void;
};

export function CaptureControls({
  runtime,
  connectionState,
  captureEnabled,
  onAfterAction,
}: CaptureControlsProps) {
  const connected = connectionState === "open";

  function toggleCapture() {
    if (!runtime.session.captureEnabled) {
      runtime.packets.clear();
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
    <div className="capture-controls" role="group" aria-label="Capture controls">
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
        <span className="capture-icon trash-icon" aria-hidden="true" />
      </button>
    </div>
  );
}
