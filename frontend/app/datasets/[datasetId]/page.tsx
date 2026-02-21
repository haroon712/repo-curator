import Link from "next/link";
import TokenEstimate from "@/components/datasets/TokenEstimate";

type DatasetDetailPageProps = {
  params: { datasetId: string };
};

export default function DatasetDetailPage({ params }: DatasetDetailPageProps) {
  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Dataset {params.datasetId}</h1>
          <p className="page-subtitle">Overview, quality stats, and structured navigation tools.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-soft" type="button">
            Copy ID
          </button>
          <button className="btn btn-primary" type="button">
            Download
          </button>
        </div>
      </section>

      <section className="flex flex-wrap gap-2">
        <Link href={`/datasets/${params.datasetId}/explorer`} className="btn btn-soft">
          Explorer
        </Link>
        <Link href={`/datasets/${params.datasetId}/preview`} className="btn btn-soft">
          Preview
        </Link>
      </section>

      <section className="card p-6">
        <div className="mt-4 grid gap-3 text-sm md:grid-cols-2 xl:grid-cols-3">
          <p className="rounded-lg border p-3">Repo Source: acme/next-data-lab</p>
          <p className="rounded-lg border p-3">Total Files: 318</p>
          <p className="rounded-lg border p-3">Lines of Code: 42,190</p>
          <p className="rounded-lg border p-3">Format: JSONL</p>
          <p className="rounded-lg border p-3">Created: 2026-02-20</p>
          <button type="button" className="btn btn-soft !h-auto !p-3 text-left">
            Copy dataset ID
          </button>
        </div>
      </section>
      <TokenEstimate />
    </div>
  );
}
