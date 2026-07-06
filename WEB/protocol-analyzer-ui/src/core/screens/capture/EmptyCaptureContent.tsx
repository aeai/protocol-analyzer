import { AnalyzerPluginFactory } from "../../../sdk";
import { AnalyzerRuntime } from "../../system/analyzerRuntime";

type EmptyCaptureContentProps = {
  runtime: AnalyzerRuntime;
  openPicker: () => void;
};

export function EmptyCaptureContent({
  openPicker,
  runtime,
}: EmptyCaptureContentProps) {
  return (
    <div className="empty-capture">
      <div className="empty-capture-icon">📡</div>

      <h2 className="empty-capture-title">No Views Open</h2>

      <p className="empty-capture-text">
        Add a built-in or custom plugin to begin analyzing captured data.
      </p>

      <button className="empty-capture-button" onClick={() => openPicker()}>
        Add Plugin
      </button>
    </div>
  );
}
