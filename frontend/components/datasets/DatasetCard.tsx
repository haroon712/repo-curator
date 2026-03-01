import Link from "next/link";

type Dataset = {
  id: number;
  repo: string;
  files: number;
  format: string;
  createdAt: string;
};

export default function DatasetCard({ dataset }: { dataset: Dataset }) {
  return (
    <article className="card card-lift relative overflow-hidden p-6">
      <div className="absolute right-0 top-0 h-20 w-20 rounded-bl-3xl" style={{ background: "rgba(46,160,67,0.12)" }} />
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">Dataset {dataset.id}</h3>
        <span className="status-pill border">{dataset.format}</span>
      </div>
      <p className="mt-1 text-sm muted">{dataset.repo}</p>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <p>Files: {dataset.files}</p>
        <p>Created: {dataset.createdAt}</p>
        <p className="text-success">Healthy</p>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <Link href={`/datasets/${dataset.id}`} className="btn btn-soft">
          View
        </Link>
        <a href={`/api/datasets/${dataset.id}/export`} className="btn btn-primary">
          Export
        </a>
      </div>
    </article>
  );
}
