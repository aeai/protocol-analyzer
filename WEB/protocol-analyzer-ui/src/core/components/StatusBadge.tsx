export function StatusBadge({ state }) {
  const labelMap = {
    connecting: "Connecting",
    open: "Online",
    closed: "Offline",
    error: "Error",
  };

  return (
    <span className={`status-badge status-${state}`}>
      <span className="status-dot" />
      {labelMap[state] ?? state}
    </span>
  );
}
