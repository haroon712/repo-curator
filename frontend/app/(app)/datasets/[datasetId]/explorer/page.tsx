import Link from "next/link";
import dynamicImport from "next/dynamic";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";

type DatasetExplorerPageProps = {
  params: { datasetId: string };
};

type DatasetRow = {
  id: number;
  job_id: string;
  repo_full_name: string;
};

type FileRow = {
  id: number;
  file_path: string;
  file_ext: string | null;
  byte_size: number;
  is_selected: boolean;
  content_truncated: boolean;
  updated_at: string;
};

export const dynamic = "force-dynamic";

const DatasetExplorerClient = dynamicImport(
  () => import("@/components/datasets/DatasetExplorerClient"),
  {
    loading: () => <div className="card p-6 text-sm muted">Loading dataset explorer...</div>
  }
);

export default async function DatasetExplorerPage({ params }: DatasetExplorerPageProps) {
  const datasetId = Number.parseInt(params.datasetId, 10);
  if (!Number.isInteger(datasetId) || datasetId <= 0) notFound();

  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) notFound();

  const { data: datasetData } = await supabase
    .from("scraped_repositories")
    .select("id,job_id,repo_full_name")
    .eq("id", datasetId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!datasetData) notFound();
  const dataset = datasetData as DatasetRow;

  const { data: fileData, error } = await supabase
    .from("scraped_files")
    .select("id,file_path,file_ext,byte_size,is_selected,content_truncated,updated_at")
    .eq("owner_id", user.id)
    .eq("job_id", dataset.job_id)
    .eq("repo_full_name", dataset.repo_full_name)
    .order("file_path", { ascending: true })
    .limit(1000);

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

  const files = (fileData ?? []) as FileRow[];

  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Dataset Explorer</h1>
          <p className="page-subtitle">Browse repo files, keep needed ones, and discard the rest before export.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link className="btn btn-soft" href={`/datasets/${datasetId}`}>
            Back to Dataset
          </Link>
          <a className="btn btn-primary" href={`/api/datasets/${datasetId}/export`}>
            Export
          </a>
        </div>
      </section>

      {error ? <p className="text-sm" style={{ color: "#f87171" }}>Failed to load files: {error.message}</p> : null}

      <DatasetExplorerClient
        datasetId={datasetId}
        repoFullName={dataset.repo_full_name}
        initialFiles={files}
        initialSelectedCount={selectedCount ?? 0}
        initialTotalCount={totalCount ?? 0}
      />
    </div>
  );
}
