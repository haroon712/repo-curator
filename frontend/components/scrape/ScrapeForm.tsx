export default function ScrapeForm() {
  return (
    <section className="card p-6">
      <h2 className="text-xl font-semibold">Repository Input</h2>
      <div className="mt-4 grid gap-4">
        <label className="grid gap-2 text-sm">
          GitHub URL
          <input className="rounded-lg border bg-transparent px-3 py-2" placeholder="https://github.com/org/repo" />
        </label>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-sm">
            Branch
            <input className="rounded-lg border bg-transparent px-3 py-2" placeholder="main" />
          </label>
          <label className="grid gap-2 text-sm">
            Output Format
            <select className="rounded-lg border bg-transparent px-3 py-2">
              <option>TXT</option>
              <option>JSONL</option>
              <option>Parquet</option>
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" defaultChecked />
          Shallow clone
        </label>
        <button type="button" className="mt-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover">
          Start Cloning & Extraction
        </button>
      </div>
    </section>
  );
}

