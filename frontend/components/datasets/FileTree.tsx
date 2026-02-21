const tree = ["src/", "src/app/", "src/components/", "src/lib/", "README.md", "package.json"];

export default function FileTree() {
  return (
    <div className="card card-lift p-4">
      <h3 className="text-lg font-semibold">Explorer</h3>
      <ul className="mt-3 space-y-2 text-sm">
        {tree.map((item) => (
          <li
            key={item}
            className="rounded-lg border px-3 py-2 transition"
            style={{ background: "rgba(255,255,255,0.02)" }}
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
