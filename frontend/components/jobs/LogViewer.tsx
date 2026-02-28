type LogLine = {
  id: number;
  level: "info" | "warn" | "error";
  message: string;
  created_at: string;
};

type LogViewerProps = {
  logs: LogLine[];
};

function lineColor(level: LogLine["level"]) {
  if (level === "error") return "rgba(248,113,113,0.3)";
  if (level === "warn") return "rgba(245,158,11,0.3)";
  return "rgba(88,166,255,0.2)";
}

export default function LogViewer({ logs }: LogViewerProps) {
  return (
    <div className="card card-lift p-0">
      <div className="border-b px-4 py-3" style={{ background: "rgba(88,166,255,0.08)" }}>
        <h3 className="text-lg font-semibold">Live Logs</h3>
      </div>
      <div className="max-h-80 overflow-auto px-4 py-3 font-mono text-sm" style={{ background: "rgba(8,13,28,0.5)" }}>
        {logs.length === 0 ? <p className="muted">No logs yet.</p> : null}
        {logs.map((line) => (
          <p key={line.id} className="my-1 rounded border px-2 py-1" style={{ borderColor: lineColor(line.level) }}>
            [{new Date(line.created_at).toLocaleTimeString()}] {line.message}
          </p>
        ))}
      </div>
    </div>
  );
}
