type LogViewerProps = {
  logs: string[];
};

export default function LogViewer({ logs }: LogViewerProps) {
  return (
    <div className="card card-lift p-0">
      <div className="border-b px-4 py-3" style={{ background: "rgba(88,166,255,0.08)" }}>
        <h3 className="text-lg font-semibold">Live Logs</h3>
      </div>
      <div className="max-h-80 overflow-auto px-4 py-3 font-mono text-sm" style={{ background: "rgba(8,13,28,0.5)" }}>
        {logs.map((line) => (
          <p key={line} className="my-1 rounded border px-2 py-1" style={{ borderColor: "rgba(88,166,255,0.2)" }}>
            {line}
          </p>
        ))}
      </div>
    </div>
  );
}
