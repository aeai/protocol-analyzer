import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { SerializedPlugin } from "../../sdk";
import { AnalyzerRuntime } from "./analyzerRuntime";
import { TriggerMode } from "./TriggerEngine";

export const EXPORT_FORMAT_VERSION = 1;

export interface SerializedManifest {
  formatVersion: number;
  exportedAt: string;
  tabOrder: string[];
}

export interface SerializedTrigger {
  masterPluginId: string | null;
  mode: TriggerMode;
  condition: string;
  windows: Record<string, { pre: number; post: number }>;
}

export interface ParsedExport {
  manifest: SerializedManifest;
  plugins: SerializedPlugin[];
  trigger: SerializedTrigger;
}

const DEFAULT_WINDOW = 100;

export function snapshotTrigger(runtime: AnalyzerRuntime): SerializedTrigger {
  const tabs = runtime.session.getAll().filter((p) => p.trigger != null);
  const master = tabs.find((p) => p.trigger.bufferState.isMaster);
  const windows: Record<string, { pre: number; post: number }> = {};
  for (const tab of tabs) {
    const state = tab.trigger.bufferState;
    windows[tab.id] = {
      pre: state.preCapacity > 0 ? state.preCapacity : DEFAULT_WINDOW,
      post: state.postCapacity > 0 ? state.postCapacity : DEFAULT_WINDOW,
    };
  }
  return {
    masterPluginId: master?.id ?? null,
    mode: master?.trigger.bufferState.continuous ? "continuous" : "single",
    condition: master ? master.trigger.filter.currentFilter : "",
    windows,
  };
}

// Mirrors TriggerSetupModal.OnSetTrigger — apply the saved trigger wiring to the
// already-rebuilt tabs. Must run after every tab exists (ids must resolve).
export function restoreTrigger(
  runtime: AnalyzerRuntime,
  trigger: SerializedTrigger,
) {
  const tabs = runtime.session.getAll().filter((p) => p.trigger != null);
  const master = trigger.masterPluginId
    ? runtime.session.get(trigger.masterPluginId)
    : undefined;

  if (master == null) {
    for (const tab of tabs) {
      // Only disable triggers that are actually enabled; a fresh trigger has
      // null pre/post buffers and setEnabled(false) would dereference them.
      if (tab.trigger.bufferState.state !== "disabled") {
        tab.trigger.setEnabled(false);
      }
    }
    return;
  }

  for (const tab of tabs) {
    const window = trigger.windows[tab.id] ?? {
      pre: DEFAULT_WINDOW,
      post: DEFAULT_WINDOW,
    };
    tab.trigger.Resize(window.pre, window.post);
    tab.trigger.setMode(trigger.mode);
    tab.trigger.DetachExternalTrigger();
    if (tab !== master) {
      tab.trigger.AttachExternalTrigger(master.trigger);
    }
    tab.trigger.setEnabled(true);
  }
  master.trigger.filter.setFilter(trigger.condition ?? "");
}

export function serializeSession(runtime: AnalyzerRuntime): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  const tabOrder: string[] = [];

  for (const plugin of runtime.session.getAll()) {
    const state = plugin.exportState();
    tabOrder.push(state.instanceId);
    files[`plugins/${state.instanceId}.json`] = strToU8(
      JSON.stringify(state),
    );
  }

  const manifest: SerializedManifest = {
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    tabOrder,
  };
  files["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
  files["trigger.json"] = strToU8(
    JSON.stringify(snapshotTrigger(runtime), null, 2),
  );

  return zipSync(files, { level: 6 });
}

export function deserializeSession(bytes: Uint8Array): ParsedExport {
  const files = unzipSync(bytes);

  const manifestBytes = files["manifest.json"];
  if (!manifestBytes) {
    throw new Error("Invalid export: manifest.json is missing");
  }
  const manifest: SerializedManifest = JSON.parse(strFromU8(manifestBytes));
  if (manifest.formatVersion !== EXPORT_FORMAT_VERSION) {
    throw new Error(
      `Unsupported export format version ${manifest.formatVersion} ` +
        `(expected ${EXPORT_FORMAT_VERSION})`,
    );
  }

  const plugins: SerializedPlugin[] = [];
  for (const id of manifest.tabOrder) {
    const pluginBytes = files[`plugins/${id}.json`];
    if (!pluginBytes) {
      console.warn(`Export is missing plugin file for tab "${id}", skipping`);
      continue;
    }
    plugins.push(JSON.parse(strFromU8(pluginBytes)));
  }

  const triggerBytes = files["trigger.json"];
  const trigger: SerializedTrigger = triggerBytes
    ? JSON.parse(strFromU8(triggerBytes))
    : { masterPluginId: null, mode: "single", condition: "", windows: {} };

  return { manifest, plugins, trigger };
}

// Replace the current session with the imported one. Returns the id of the
// first restored tab (for the caller to select), or null if nothing imported.
export function importSession(
  runtime: AnalyzerRuntime,
  parsed: ParsedExport,
): string | null {
  runtime.session.clearAllTabs();

  for (const saved of parsed.plugins) {
    const factory = runtime.pluginRepository.getById(saved.protocolId);
    if (factory == null) {
      console.warn(
        `Unknown protocol "${saved.protocolId}", skipping tab "${saved.instanceId}"`,
      );
      continue;
    }
    const plugin = factory.create(
      saved.instanceId,
      saved.friendlyName,
      saved.settings,
    );
    plugin.importState(saved);
    runtime.session.addTab(plugin);
    runtime.session.reservePluginId(saved.instanceId);
  }

  restoreTrigger(runtime, parsed.trigger);

  return runtime.session.getAll()[0]?.id ?? null;
}
