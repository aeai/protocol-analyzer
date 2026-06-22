import { useEffect, useRef, useState } from "preact/hooks";
import { AnalyzerRuntime, createAnalyzerHost } from "../../analyzerRuntime";
import { PluginPickerModal } from "./pluginPicker/PluginPicker";
import { RawPlugin } from "../../plugins/RawPlugin";
import { ssrModuleExportsKey } from "vite/module-runner";
import { EmptyCaptureContent } from "./EmptyCaptureContent";

type CaptureScreenProps = {
  runtime: AnalyzerRuntime;
  registerPacketRefreshCallback: (callback: () => void) => void;
};

export function CaptureScreen({
  runtime,
  registerPacketRefreshCallback,
}: CaptureScreenProps) {
  // const [tab, setTab] = useState<"Raw" | "Add">("Raw");
  const [selectedViewId, setSelectedViewId] = useState("raw");
  const [isPluginPickerOpen, setPluginPickerOpen] = useState(false);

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
  // console.log(
  //   "selected tab is: ",
  //   selectedViewId,
  //   runtime.session.activePluginCount,
  // );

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
  }
  function onPluginPickerClosed(id: string) {
    console.log("Plugin picker closed:", id);
    setPluginPickerOpen(false);
    if (id !== "") {
      setSelectedViewId(id);
    }
  }
  // const View = runtime.session.get(selectedViewId).View;
  return (
    <>
      <div className="content-tabs">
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
        {isPluginPickerOpen && (
          <PluginPickerModal
            onClose={(id: string) => onPluginPickerClosed(id)}
            runtime={runtime}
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
