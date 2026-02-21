export default function JobProgress({ value }: { value: number }) {
  return (
    <div className="card card-lift p-6">
      <p className="text-sm muted">Progress</p>
      <div className="mt-3 h-3 w-full rounded-lg border" style={{ background: "rgba(255,255,255,0.03)" }}>
        <div
          className="h-full rounded-lg"
          style={{
            width: `${value}%`,
            background: "linear-gradient(90deg, #58a6ff, #2ea043)"
          }}
        />
      </div>
      <p className="mt-2 text-sm">{value}%</p>
    </div>
  );
}
