export default function ActivityPanel({ items }: { items: string[] }) {
  return (
    <aside className="card card-lift p-6">
      <p className="section-kicker">Timeline</p>
      <h3 className="mt-3 text-xl font-semibold">Recent Activity</h3>
      <p className="mt-2 text-sm muted">Latest completed and failed jobs, surfaced for quick review.</p>
      <ul className="mt-5 space-y-3 text-sm">
        {items.map((item) => (
          <li
            key={item}
            className="rounded-2xl border p-4"
            style={{
              background: "linear-gradient(180deg, rgba(96, 165, 250, 0.08), rgba(15, 25, 45, 0.24))",
              borderColor: "rgba(96, 165, 250, 0.2)"
            }}
          >
            <div className="flex items-start gap-3">
              <span className="mt-1 h-2.5 w-2.5 rounded-full" style={{ background: "var(--accent)" }} />
              <span className="leading-6">{item}</span>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}
