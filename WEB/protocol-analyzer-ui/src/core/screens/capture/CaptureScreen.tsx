import { useEffect, useReducer, useRef, useState } from "preact/hooks";
import {
  AnalyzerRuntime,
  createAnalyzerHost,
} from "../../system/analyzerRuntime";
import { PluginPickerModal } from "./pluginPicker/PluginPicker";
import { RawPlugin } from "../../plugins/RawPlugin";
import { ssrModuleExportsKey } from "vite/module-runner";
import { EmptyCaptureContent } from "./EmptyCaptureContent";
import { CaptureControls } from "./CaptureControls";
import { TriggerSetupModal } from "./triggerSetup/TriggerSetupModal";

type CaptureScreenProps = {
  runtime: AnalyzerRuntime;
  connectionState: string;
  captureEnabled: boolean;
  onControlsChanged: () => void;
  registerPacketRefreshCallback: (callback: () => void) => void;
};

export function CaptureScreen({
  runtime,
  connectionState,
  captureEnabled,
  onControlsChanged,
  registerPacketRefreshCallback,
}: CaptureScreenProps) {
  const [selectedViewId, setSelectedViewId] = useState("raw");
  const [isPluginPickerOpen, setPluginPickerOpen] = useState(false);
  const [isTriggerSetupOpen, setTriggerSetupOpen] = useState(false);
  const [, bumpTabs] = useReducer((n) => n + 1, 0);

  const refreshScheduledRef = useRef(false);
  const [packetVersion, setPacketVersion] = useState(0);

  function requestPacketRefresh() {
    if (refreshScheduledRef.current) {
      return;
    }

    refreshScheduledRef.current = true;
    requestAnimationFrame(() => {
      refreshScheduledRef.current = false;
      setPacketVersion((v) => v + 1);
    });
  }

  const hostRef = useRef(createAnalyzerHost(runtime, requestPacketRefresh));
  useEffect(() => {
    registerPacketRefreshCallback(requestPacketRefresh);

    return () => {
      registerPacketRefreshCallback(() => {});
    };
  }, []);

  function closePlugin(id: string) {
    runtime.session.removeTab(id);

    if (selectedViewId === id) {
      const first = runtime.session.getAll()[0];

      if (first) {
        setSelectedViewId(first.id);
      } else {
        setSelectedViewId("");
      }
    }

    bumpTabs(1);
  }
  function onPluginPickerClosed(id: string) {
    console.log("Plugin picker closed:", id);
    setPluginPickerOpen(false);
    if (id !== "") {
      setSelectedViewId(id);
    }
  }
  function rearm() {
    runtime.session.getAll().forEach((element) => {
      element.trigger.Rearm();
    });
    requestPacketRefresh();
    onControlsChanged();
  }
  return (
    <>
      <div className="content-tabs">
        <CaptureControls
          runtime={runtime}
          connectionState={connectionState}
          captureEnabled={captureEnabled}
          onAfterAction={() => {
            requestPacketRefresh();
            onControlsChanged();
          }}
          onOpenTriggerSetup={() => setTriggerSetupOpen(true)}
          onRearm={() => rearm()}
        />
        <div className="tabs-group">
          {runtime.session.getAll().map((plugin) => (
            <div
              key={plugin.id}
              className={
                selectedViewId === plugin.id ? "tab-item active" : "tab-item"
              }
            >
              <button
                className="tab-main"
                onClick={() => setSelectedViewId(plugin.id)}
              >
                {plugin.friendlyName}
              </button>
              <button
                className="tab-close"
                onClick={(e) => {
                  e.stopPropagation();
                  closePlugin(plugin.id);
                }}
                title="Close tab"
              >
                ×
              </button>
            </div>
          ))}
          <button
            className={"tab-button"}
            onClick={() => setPluginPickerOpen(true)}
          >
            +
          </button>
        </div>
        {isPluginPickerOpen && (
          <PluginPickerModal
            onClose={(id: string) => onPluginPickerClosed(id)}
            runtime={runtime}
          />
        )}
        {isTriggerSetupOpen && (
          <TriggerSetupModal
            runtime={runtime}
            onClose={() => setTriggerSetupOpen(false)}
          />
        )}
      </div>
      <div className="plugin-view-container">
        {runtime.session.activePluginCount === 0 ? (
          <EmptyCaptureContent
            runtime={runtime}
            openPicker={() => setPluginPickerOpen(true)}
          />
        ) : (
          runtime.session.getAll().map((plugin) => {
            const View = plugin.View;

            return (
              <div
                className={
                  selectedViewId === plugin.id
                    ? "plugin-view active"
                    : "plugin-view"
                }
              >
                <View runtime={hostRef.current} packetVersion={packetVersion} />
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
