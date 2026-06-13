import { StatusBadge } from "./StatusBadge.js";

export function TopBar({ title, connectionState }) {
  return (
    <header className="topbar">
      <div>
        <h1 className="app-title">{title}</h1>
        <p className="app-subtitle">Live bus monitor with frame inspection</p>
      </div>

      <div className="topbar-right">
        <StatusBadge state={connectionState} />
      </div>
    </header>
  );
}
