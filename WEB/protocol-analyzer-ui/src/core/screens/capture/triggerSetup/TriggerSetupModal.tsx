import { useRef, useState } from "preact/hooks";
import { AnalyzerRuntime } from "../../../system/analyzerRuntime";
import { FilterBar } from "../../../components/FilterBar";

type TriggerSetupModalProps = {
  runtime: AnalyzerRuntime;
  onClose: () => void;
};

type TriggerType = "single" | "continuous";

export function TriggerSetupModal({
  runtime,
  onClose,
}: TriggerSetupModalProps) {
  const tabs = runtime.session.getAll().filter((x) => x.trigger != null);

  // Dummy form state — nothing is persisted or wired to real triggering yet.
  const [targetTab, setTargetTab] = useState(tabs[0]);
  const [triggerType, setTriggerType] = useState<TriggerType>("single");
  const [preBuffer, setPreBuffer] = useState(100);
  const [postBuffer, setPostBuffer] = useState(100);

  function OnSetTrigger() {
    if (targetTab === undefined) {
      for (let index = 0; index < tabs.length; index++) {
        tabs[index].trigger.setEnabled(false);
      }
    } else {
      for (let index = 0; index < tabs.length; index++) {
        let master = tabs[index] === targetTab;
        tabs[index].trigger.Resize(preBuffer, postBuffer);
        tabs[index].trigger.DetachExternalTrigger();
        if (!master) {
          tabs[index].trigger.AttachExternalTrigger(
            targetTab.trigger.onTrigger,
          );
        }
        tabs[index].trigger.setEnabled(true);
      }
    }
    onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Trigger Setup</h2>
            <p>Configure a capture trigger for one of the active tabs.</p>
          </div>
          <button onClick={onClose}>✕</button>
        </div>

        <div className="modal-settings-body">
          <section className="modal-section">
            <h3>Target</h3>
            <label className="field-label">
              Plugin tab
              <select
                className="select-input"
                value={targetTab === undefined ? "disabled" : targetTab.id}
                onInput={(e) =>
                  setTargetTab(runtime.session.get(e.currentTarget.value))
                }
              >
                {tabs.length === 0 && <option value="">No active tabs</option>}
                <option key="disabled" value="disabled">
                  Disabled
                </option>
                {tabs.map((plugin) => (
                  <option key={plugin.id} value={plugin.id}>
                    {plugin.friendlyName}
                  </option>
                ))}
              </select>
            </label>
          </section>
          {targetTab != undefined && (
            <>
              <section className="modal-section">
                <h3>Condition</h3>
                <label className="field-label">
                  Trigger condition
                  <FilterBar model={targetTab.trigger.filter} />
                </label>
              </section>

              <section className="modal-section">
                <h3>Behaviour</h3>
                <label className="field-label">
                  Trigger type
                  <select
                    className="select-input"
                    value={triggerType}
                    onInput={(e) =>
                      setTriggerType(e.currentTarget.value as TriggerType)
                    }
                  >
                    <option value="single">Single</option>
                    <option value="continuous">Continuous</option>
                  </select>
                </label>

                <label className="field-label">
                  Pre-trigger buffer
                  <input
                    className="text-input"
                    type="number"
                    min="0"
                    value={preBuffer}
                    onInput={(e) =>
                      setPreBuffer(Number(e.currentTarget.value) || 0)
                    }
                  />
                </label>
                <label className="field-label">
                  Post-trigger buffer
                  <input
                    className="text-input"
                    type="number"
                    min="0"
                    value={postBuffer}
                    onInput={(e) =>
                      setPostBuffer(Number(e.currentTarget.value) || 0)
                    }
                  />
                </label>
              </section>
            </>
          )}
        </div>

        <div className="modal-footer">
          <button onClick={onClose}>Cancel</button>
          <button onClick={OnSetTrigger}>Save</button>
        </div>
      </div>
    </div>
  );
}
