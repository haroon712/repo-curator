import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";

type DatasetPreviewPageProps = {
  params: { datasetId: string };
};

type DatasetRow = {
  id: number;
  job_id: string;
  repo_full_name: string;
  scrape_results:
    | {
        output_format: string | null;
      }
    | {
        output_format: string | null;
      }[]
    | null;
};

type FileRow = {
  file_path: string;
  content: string | null;
  content_truncated: boolean;
};

function readFormat(value: DatasetRow["scrape_results"]) {
  if (!value) return "TXT";
  if (Array.isArray(value)) return (value[0]?.output_format ?? "TXT").toUpperCase();
  return (value.output_format ?? "TXT").toUpperCase();
}

function buildPreview(format: string, repo: string, files: FileRow[]) {
  if (format === "JSONL") {
    return files
      .slice(0, 20)
      .map((item) =>
        JSON.stringify({
          repo,
          path: item.file_path,
          content: item.content,
          content_truncated: item.content_truncated
        })
      )
      .join("\n");
  }

  if (format === "PARQUET") {
    return "PARQUET export is available from the download button. Inline preview is not rendered.";
  }

  return files
    .slice(0, 20)
    .map((item) => {
      const body = item.content ?? "[Binary or oversized file. Content not stored.]";
      return `### FILE: ${item.file_path}\n${body}`;
    })
    .join("\n\n");
}

export const dynamic = "force-dynamic";

export default async function DatasetPreviewPage({ params }: DatasetPreviewPageProps) {
  const datasetId = Number.parseInt(params.datasetId, 10);
  if (!Number.isInteger(datasetId) || datasetId <= 0) notFound();

  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) notFound();

  const { data: datasetData } = await supabase
    .from("scraped_repositories")
    .select("id,job_id,repo_full_name,scrape_results(output_format)")
    .eq("id", datasetId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!datasetData) notFound();
  const dataset = datasetData as DatasetRow;
  const format = readFormat(dataset.scrape_results);

  const { data: fileData } = await supabase
    .from("scraped_files")
    .select("file_path,content,content_truncated")
    .eq("owner_id", user.id)
    .eq("job_id", dataset.job_id)
    .eq("repo_full_name", dataset.repo_full_name)
    .eq("is_selected", true)
    .order("file_path", { ascending: true })
    .limit(40);
  const files = (fileData ?? []) as FileRow[];
  const preview =
    files.length > 0
      ? buildPreview(format, dataset.repo_full_name, files)
      : "No selected files to preview. Open Dataset Explorer and choose files for export.";

  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Dataset Preview</h1>
          <p className="page-subtitle">Quickly sample content before downloading full outputs for {dataset.repo_full_name}.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link className="btn btn-soft" href={`/datasets/${datasetId}`}>
            Back to Dataset
          </Link>
          <a className="btn btn-primary" href={`/api/datasets/${datasetId}/export`}>
            Download
          </a>
        </div>
      </section>

      <div className="card p-4">
        <h2 className="section-title">{format} Preview</h2>
        <pre className="mt-3 max-h-96 overflow-auto rounded-lg border p-3 font-mono text-sm">
{preview}
        </pre>
      </div>
    </div>
  );
}
