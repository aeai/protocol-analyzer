import { useState } from "preact/hooks";
import { AnalyzerPluginFactory } from "../../../../sdk";
import { AnalyzerRuntime } from "../../../system/analyzerRuntime";

type PluginSelectPageProp = {
  runtime: AnalyzerRuntime;
  onSelectFactory: (factory: AnalyzerPluginFactory) => void;
  onClose: (id: string) => void;
};

export function PluginSelectPage({ onSelectFactory, onClose, runtime }) {
  const [selectedFactory, setSelectedFactory] =
    useState<AnalyzerPluginFactory | null>(null);
  return (
    <>
      <div className="modal-body">
        <section className="modal-section">
          <h3>Built-in plugins</h3>

          <div className="plugin-list-scroll">
            <div className="plugin-list">
              {runtime.pluginRepository.getAll().map((factory) => (
                <button
                  key={factory.typeId}
                  className={
                    selectedFactory?.id === factory.id
                      ? "plugin-card selected"
                      : "plugin-card"
                  }
                  onClick={() => setSelectedFactory(factory)}
                >
                  <div>
                    <strong>{factory.baseName}</strong>
                    <p>{factory.description}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="modal-section">
          <h3>Custom plugin</h3>

          <div className="drop-zone">
            Drop a .js plugin file here or click to choose file.
          </div>
        </section>
      </div>

      <div className="modal-footer">
        <button onClick={() => onClose("")}>Cancel</button>
        <button
          onClick={() => selectedFactory && onSelectFactory(selectedFactory)}
          disabled={!selectedFactory}
        >
          Next
        </button>
      </div>
    </>
  );
}
