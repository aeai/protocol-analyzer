import { Card } from "./Card";

export function ProtocolTable({ frames, selectedFrameId, onSelectFrame }) {
  return (
    <Card title="Captured Frames" bodyClassName="table-card-body">
      <div className="table-wrap">
        <table className="frame-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Channel</th>
              <th>Protocol</th>
              <th>Raw</th>
            </tr>
          </thead>
          <tbody>
            {frames.length === 0 ? (
              <tr>
                <td colSpan={5} className="empty-cell">
                  No frames yet
                </td>
              </tr>
            ) : (
              frames.map((frame) => (
                <tr
                  key={frame.id}
                  className={frame.id === selectedFrameId ? "selected" : ""}
                  onClick={() => onSelectFrame(frame.id)}
                >
                  <td>{frame.time}</td>
                  <td>{frame.channel}</td>
                  <td>{frame.protocol}</td>
                  <td className="mono">{truncate(frame.raw, 42)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function formatTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleTimeString();
}

function truncate(text, maxLen) {
  if (!text) return "";
  return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text;
}
