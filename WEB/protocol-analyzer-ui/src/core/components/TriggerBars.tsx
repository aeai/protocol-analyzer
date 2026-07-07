import { AnalyzerPlugin } from "../../sdk/AnalyzerPlugin";
import { TriggerBufferState, TriggerState } from "../system";

const STATE_GLYPH: Record<TriggerState, string> = {
  armed: "◉",
  triggered: "●",
  stopped: "✓",
  disabled: "○",
};

function TriggerTimeline({
  name,
  state,
}: {
  name: string;
  state: TriggerBufferState;
}) {
  const prePct =
    state.preCapacity > 0 ? (state.preCount / state.preCapacity) * 100 : 0;
  const postPct =
    state.postCapacity > 0 ? (state.postCount / state.postCapacity) * 100 : 0;
  const title =
    `${name} — ${state.state}${state.isMaster ? " (master)" : ""}\n` +
    `pre ${state.preCount}/${state.preCapacity} · ` +
    `post ${state.postCount}/${state.postCapacity}`;

  return (
    <div
      className={`trigger-bar state-${state.state}${
        state.isMaster ? " is-master" : ""
      }`}
      title={title}
    >
      {state.isMaster && (
        <span className="trigger-bar-master" aria-label="trigger master">
          ⌖
        </span>
      )}
      <span className="trigger-bar-dot" aria-hidden="true">
        {STATE_GLYPH[state.state]}
      </span>
      <span className="trigger-bar-label">{name}</span>
      <div className="trigger-bar-track">
        <div className="trigger-bar-pre" style={{ width: `${prePct / 2}%` }} />
        <div
          className="trigger-bar-post"
          style={{ width: `${postPct / 2}%` }}
        />
        <div className="trigger-bar-tick" />
      </div>
    </div>
  );
}

export function TriggerBars({
  plugins,
}: {
  plugins: readonly AnalyzerPlugin[];
}) {
  if (plugins.length === 0) {
    return null;
  }
  return (
    <div className="trigger-bars">
      {plugins.map((plugin) => (
        <TriggerTimeline
          key={plugin.id}
          name={plugin.friendlyName}
          state={plugin.trigger.bufferState}
        />
      ))}
    </div>
  );
}
