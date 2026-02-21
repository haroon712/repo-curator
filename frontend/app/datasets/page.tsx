import DatasetCard from "@/components/datasets/DatasetCard";
import { datasets } from "@/lib/data";

export default function DatasetsPage() {
  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Datasets</h1>
          <p className="page-subtitle">Browse generated datasets and inspect output quality.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-soft" type="button">
            Export Data
          </button>
          <button className="btn btn-primary" type="button">
            New Dataset
          </button>
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3">
        <input className="input-shell w-full max-w-sm text-sm" placeholder="Search datasets..." />
        <div className="flex items-center gap-2">
          <button className="btn btn-soft" type="button">
            Format: All
          </button>
          <button className="btn btn-soft" type="button">
            Sort: Recent
          </button>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {datasets.map((dataset) => (
          <DatasetCard key={dataset.id} dataset={dataset} />
        ))}
      </div>
    </div>
  );
}
