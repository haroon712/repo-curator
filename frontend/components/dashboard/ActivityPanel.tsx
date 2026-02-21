export default function ActivityPanel({ items }: { items: string[] }) {
  return (
    <aside className="card card-lift p-6">
      <h3 className="text-lg font-semibold">Recent Activity</h3>
      <ul className="mt-4 space-y-3 text-sm">
        {items.map((item) => (
          <li
            key={item}
            className="rounded-lg border p-3"
            style={{ background: "rgba(88,166,255,0.05)", borderColor: "rgba(88,166,255,0.25)" }}
          >
            {item}
          </li>
        ))}
      </ul>
      <div
        className="mt-6 rounded-lg border p-3 text-sm"
        style={{ background: "rgba(46,160,67,0.08)", borderColor: "rgba(46,160,67,0.3)" }}
      >
        <p className="muted">API Rate Limit</p>
        <p className="mt-1 font-medium text-success">4,320 / 5,000 remaining</p>
      </div>
    </aside>
  );
}
