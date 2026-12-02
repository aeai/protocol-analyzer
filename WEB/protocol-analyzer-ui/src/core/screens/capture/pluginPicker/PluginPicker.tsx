import { useState } from "preact/hooks";
import { AnalyzerPluginFactory } from "../../../../sdk";
import { AnalyzerRuntime } from "../../../system/analyzerRuntime";
import { PluginSelectPage } from "./PluginSelectPage";
import { PluginConfigurePage } from "./PluginConfigurePage";

type PluginPickerModalProps = {
  runtime: AnalyzerRuntime;

  onClose: (id: string) => void;
};

export function PluginPickerModal({
  onClose,
  runtime,
}: PluginPickerModalProps) {
  function selectFactory(factory: AnalyzerPluginFactory) {
    setSelectedFactory(factory);
    setTabName(factory.baseName);
  }
  const [selectedFactory, setSelectedFactory] =
    useState<AnalyzerPluginFactory | null>(null);
  const [tabName, setTabName] = useState("");
  return (
    <div className="modal-backdrop" onClick={() => onClose("")}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Add Plugin</h2>
            <p>Select a built-in plugin or load a custom file.</p>
          </div>

          <button onClick={() => onClose("")}>✕</button>
        </div>

        {selectedFactory === null ? (
          <PluginSelectPage
            runtime={runtime}
            onSelectFactory={selectFactory}
            onClose={onClose}
          />
        ) : (
          <PluginConfigurePage
            factory={selectedFactory}
            ports={runtime.getChannelPorts()}
            tabName={tabName}
            onTabNameChange={setTabName}
            onBack={() => setSelectedFactory(null)}
            onCreate={(settings) => {
              const plugin = selectedFactory.create(
                runtime.session.generatePluginId(selectedFactory.id),
                tabName.trim() || selectedFactory.baseName,
                settings,
              );

              runtime.session.addTab(plugin);
              onClose(plugin.id);
            }}
          />
        )}
      </div>
    </div>
  );
}
