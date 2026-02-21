export default function ExtractionOptions() {
  return (
    <section className="card p-6">
      <h2 className="text-xl font-semibold">Extraction Configuration</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <label className="grid gap-2 text-sm">
          File Type Filter
          <input className="rounded-lg border bg-transparent px-3 py-2" placeholder=".ts,.tsx,.js,.jsx,.md" />
        </label>
        <label className="grid gap-2 text-sm">
          Exclude Folders
          <input className="rounded-lg border bg-transparent px-3 py-2" placeholder="node_modules,dist,.next" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" />
          Merge to single TXT
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" defaultChecked />
          Preserve structure
        </label>
        <label className="grid gap-2 text-sm md:col-span-2">
          Min file size (bytes)
          <input className="rounded-lg border bg-transparent px-3 py-2" placeholder="20" />
        </label>
      </div>
    </section>
  );
}

