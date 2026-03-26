type StatCardProps = {
  label: string;
  value: string;
  delta?: string;
};

export default function StatCard({ label, value, delta = "+8.2%" }: StatCardProps) {
  return (
    <div className="card card-lift relative overflow-hidden p-6">
      <div
        className="absolute inset-x-0 top-0 h-24"
        style={{
          background:
            "radial-gradient(circle at top, rgba(96, 165, 250, 0.2), transparent 70%)"
        }}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium muted">{label}</p>
          <p className="mt-3 text-3xl font-semibold tracking-tight">{value}</p>
        </div>
        <span
          className="rounded-full border px-3 py-1 text-xs font-semibold"
          style={{
            color: "var(--success)",
            borderColor: "color-mix(in srgb, var(--success) 45%, transparent)",
            background: "color-mix(in srgb, var(--success) 12%, transparent)"
          }}
        >
          {delta}
        </span>
      </div>
      <p className="relative mt-4 text-sm muted">Updated against the most recent seven-day window.</p>
    </div>
  );
}
