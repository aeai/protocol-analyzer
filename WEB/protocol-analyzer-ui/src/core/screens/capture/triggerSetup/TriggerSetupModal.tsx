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

  const DEFAULT_WINDOW = 100;
  const [targetTab, setTargetTab] = useState(() =>
    tabs.find((tab) => tab.trigger.bufferState.isMaster),
  );
  const [triggerType, setTriggerType] = useState<TriggerType>(() => {
    const master = tabs.find((tab) => tab.trigger.bufferState.isMaster);
    return master?.trigger.bufferState.continuous ? "continuous" : "single";
  });
  // One pre/post trigger window pair per plugin tab, keyed by plugin id.
  const [buffers, setBuffers] = useState<
    Record<string, { pre: number; post: number }>
  >(() =>
    Object.fromEntries(
      tabs.map((tab) => {
        const state = tab.trigger.bufferState;
        return [
          tab.id,
          {
            pre: state.preCapacity > 0 ? state.preCapacity : DEFAULT_WINDOW,
            post: state.postCapacity > 0 ? state.postCapacity : DEFAULT_WINDOW,
          },
        ];
      }),
    ),
  );

  function setBuffer(id: string, key: "pre" | "post", value: number) {
    setBuffers((prev) => ({
      ...prev,
      [id]: { ...prev[id], [key]: value },
    }));
  }

  function OnSetTrigger() {
    if (targetTab === undefined) {
      for (let index = 0; index < tabs.length; index++) {
        tabs[index].trigger.setEnabled(false);
      }
    } else {
      for (let index = 0; index < tabs.length; index++) {
        let master = tabs[index] === targetTab;
        const window = buffers[tabs[index].id];
        tabs[index].trigger.Resize(window.pre, window.post);
        tabs[index].trigger.setMode(triggerType);
        tabs[index].trigger.DetachExternalTrigger();
        if (!master) {
          tabs[index].trigger.AttachExternalTrigger(targetTab.trigger);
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
                  <FilterBar
                    key={targetTab.id}
                    model={targetTab.trigger.filter}
                  />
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
                <p className="field-hint">
                  {triggerType === "single"
                    ? "One-shot per tab. Each tab captures its own pre/post window, then freezes, press Rearm to run again."
                    : "Auto-repeating. The master closes the window when its post buffer fills, every tab flushes together and rearms. Each tab's post size is an upper bound (up to N)."}
                </p>
              </section>

              <section className="modal-section">
                <h3>Trigger windows</h3>
                {tabs.map((plugin) => (
                  <div key={plugin.id} className="trigger-window-row">
                    <h4 className="field-label">{plugin.friendlyName}</h4>
                    <label className="field-label">
                      Pre-trigger buffer
                      <input
                        className="text-input"
                        type="number"
                        min="0"
                        value={buffers[plugin.id]?.pre ?? 0}
                        onInput={(e) =>
                          setBuffer(
                            plugin.id,
                            "pre",
                            Number(e.currentTarget.value) || 0,
                          )
                        }
                      />
                    </label>
                    <label className="field-label">
                      Post-trigger buffer
                      <input
                        className="text-input"
                        type="number"
                        min="0"
                        value={buffers[plugin.id]?.post ?? 0}
                        onInput={(e) =>
                          setBuffer(
                            plugin.id,
                            "post",
                            Number(e.currentTarget.value) || 0,
                          )
                        }
                      />
                    </label>
                  </div>
                ))}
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
