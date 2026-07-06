import { useState } from "preact/hooks";
import { AnalyzerHost, AnalyzerPluginFactory } from "../../../../sdk";
import { AnalyzerRuntime } from "../../../system/analyzerRuntime";

type PluginConfigurePageProps = {
  factory: AnalyzerPluginFactory;
  tabName: string;
  onTabNameChange: (name: string) => void;
  onBack: () => void;
  onCreate: (settings: unknown) => void;
};

export function PluginConfigurePage({
  factory,
  tabName,
  onTabNameChange,
  onBack,
  onCreate,
}: PluginConfigurePageProps) {
  const [settings, setSettings] = useState(factory.createDefaultSettings());

  return (
    <>
      <div className="modal-settings-body">
        <section className="modal-section">
          <h3>Tab</h3>

          <label className="field-label">
            Tab name
            <input
              className="text-input"
              value={tabName}
              onInput={(e) => onTabNameChange(e.currentTarget.value)}
            />
          </label>
        </section>

        <section className="modal-section">
          <div className="section-heading-row">
            <h3>Plugin settings</h3>
            <span className="section-subtitle">{factory.baseName}</span>
          </div>

          {factory.CreationSettingsView ? (
            <factory.CreationSettingsView
              settings={settings}
              onChange={setSettings}
            />
          ) : (
            <div className="empty-settings">No settings for this plugin.</div>
          )}
        </section>
      </div>

      <div className="modal-footer">
        <button onClick={onBack}>Back</button>
        <button onClick={() => onCreate(settings)}>Add Plugin</button>
      </div>
    </>
  );
}
