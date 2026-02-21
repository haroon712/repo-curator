type StatCardProps = {
  label: string;
  value: string;
  delta?: string;
};

export default function StatCard({ label, value, delta = "+8.2%" }: StatCardProps) {
  return (
    <div className="card card-lift relative overflow-hidden p-6">
      <div className="absolute left-0 top-0 h-1 w-full bg-primary" />
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm muted">{label}</p>
        <span className="rounded-full border px-2 py-0.5 text-xs font-semibold text-success" style={{ borderColor: "rgba(46,160,67,0.4)" }}>
          {delta}
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-xs muted">vs last 7 days</p>
    </div>
  );
}
