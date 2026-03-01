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
    </aside>
  );
}
