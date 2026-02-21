import FilePreview from "@/components/datasets/FilePreview";
import FileTree from "@/components/datasets/FileTree";

export default function DatasetExplorerPage() {
  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Dataset Explorer</h1>
          <p className="page-subtitle">Browse file hierarchy and inspect selected content.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-soft" type="button">
            Collapse All
          </button>
          <button className="btn btn-soft" type="button">
            Expand All
          </button>
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3">
        <input className="input-shell w-full max-w-sm text-sm" placeholder="Search files..." />
        <button className="btn btn-primary" type="button">
          Open Preview
        </button>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <FileTree />
        <FilePreview />
      </div>
    </div>
  );
}
