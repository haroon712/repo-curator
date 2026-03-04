import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";

type DatasetDetailPageProps = {
  params: { datasetId: string };
};

type DatasetRow = {
  id: number;
  job_id: string;
  scrape_result_id: string;
  repo_full_name: string;
  status: string;
  file_count: number | null;
  created_at: string;
  completed_at: string | null;
  scrape_results:
    | {
        output_format: string | null;
        created_at: string;
      }
    | {
        output_format: string | null;
        created_at: string;
      }[]
    | null;
};

type DatasetNumberRow = {
  id: number;
};

function readFormat(value: DatasetRow["scrape_results"]) {
  if (!value) return "TXT";
  if (Array.isArray(value)) return (value[0]?.output_format ?? "TXT").toUpperCase();
  return (value.output_format ?? "TXT").toUpperCase();
}

function formatTimestamp(value: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleString();
}

function estimateTokens(totalBytes: number) {
  return Math.max(0, Math.floor(totalBytes / 4));
}

export const dynamic = "force-dynamic";

export default async function DatasetDetailPage({ params }: DatasetDetailPageProps) {
  const datasetId = Number.parseInt(params.datasetId, 10);
  if (!Number.isInteger(datasetId) || datasetId <= 0) notFound();

  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) notFound();

  const { data, error } = await supabase
    .from("scraped_repositories")
    .select("id,job_id,scrape_result_id,repo_full_name,status,file_count,created_at,completed_at,scrape_results(output_format,created_at)")
    .eq("id", datasetId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (error) {
    return (
      <div className="page-shell">
        <p className="text-sm" style={{ color: "#f87171" }}>Failed to load dataset: {error.message}</p>
      </div>
    );
  }
  if (!data) notFound();

  const dataset = data as DatasetRow;
  const format = readFormat(dataset.scrape_results);
  const { data: orderedDatasetIds } = await supabase
    .from("scraped_repositories")
    .select("id")
    .eq("owner_id", user.id)
    .eq("status", "COMPLETED")
    .order("completed_at", { ascending: false })
    .order("id", { ascending: false });
  const datasetIndex = ((orderedDatasetIds ?? []) as DatasetNumberRow[]).findIndex((row) => row.id === dataset.id);
  const datasetDisplayNumber = datasetIndex >= 0 ? datasetIndex + 1 : 1;

  const { data: sizeRows } = await supabase
    .from("scraped_files")
    .select("byte_size")
    .eq("owner_id", user.id)
    .eq("job_id", dataset.job_id)
    .eq("repo_full_name", dataset.repo_full_name);
  const totalBytes = (sizeRows ?? []).reduce((sum, row) => sum + Number(row.byte_size ?? 0), 0);
  const [{ count: selectedCount }, { count: totalCount }] = await Promise.all([
    supabase
      .from("scraped_files")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("job_id", dataset.job_id)
      .eq("repo_full_name", dataset.repo_full_name)
      .eq("is_selected", true),
    supabase
      .from("scraped_files")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("job_id", dataset.job_id)
      .eq("repo_full_name", dataset.repo_full_name)
  ]);

  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Dataset {datasetDisplayNumber}</h1>
          <p className="page-subtitle">Overview, quality stats, and structured navigation tools.</p>
        </div>
        <div className="flex items-center gap-2">
          <a className="btn btn-primary" href={`/api/datasets/${dataset.id}/export`}>
            Download ({format})
          </a>
        </div>
      </section>

      <section className="flex flex-wrap gap-2">
        <Link href={`/datasets/${dataset.id}/explorer`} className="btn btn-soft">
          Choose Files
        </Link>
        <Link href={`/datasets/${dataset.id}/preview`} className="btn btn-soft">
          Preview
        </Link>
        <Link href={`/jobs/${dataset.job_id}`} className="btn btn-soft">
          Open Job
        </Link>
      </section>

      <section className="card p-6">
        <div className="mt-4 grid gap-3 text-sm md:grid-cols-2 xl:grid-cols-3">
          <p className="rounded-lg border p-3">Repo Source: {dataset.repo_full_name}</p>
          <p className="rounded-lg border p-3">Total Files: {totalCount ?? dataset.file_count ?? 0}</p>
          <p className="rounded-lg border p-3">Selected For Export: {selectedCount ?? 0}</p>
          <p className="rounded-lg border p-3">Estimated Tokens: {estimateTokens(totalBytes).toLocaleString()}</p>
          <p className="rounded-lg border p-3">Format: {format}</p>
          <p className="rounded-lg border p-3">Completed: {formatTimestamp(dataset.completed_at)}</p>
          <p className="rounded-lg border p-3">Created: {formatTimestamp(dataset.created_at)}</p>
        </div>
      </section>
    </div>
  );
}
