import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

export const runtime = "nodejs";

type Params = {
  params: {
    datasetId: string;
  };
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
  byte_size: number;
  content_sha256: string | null;
};

function readFormat(value: DatasetRow["scrape_results"]) {
  if (!value) return "TXT";
  if (Array.isArray(value)) return (value[0]?.output_format ?? "TXT").toUpperCase();
  return (value.output_format ?? "TXT").toUpperCase();
}

function sanitizeFilename(value: string) {
  return value.replace(/[^\w.-]+/g, "_");
}

function buildTxt(repo: string, files: FileRow[]) {
  return files
    .map((file) => {
      const content = file.content ?? "[Binary or oversized file. Content not stored.]";
      return `### REPO: ${repo}\n### FILE: ${file.file_path}\n${content}`;
    })
    .join("\n\n");
}

function buildJsonl(repo: string, files: FileRow[]) {
  return files
    .map((file) =>
      JSON.stringify({
        repo,
        path: file.file_path,
        byte_size: file.byte_size,
        content: file.content,
        content_truncated: file.content_truncated,
        content_sha256: file.content_sha256
      })
    )
    .join("\n");
}

export async function GET(_request: Request, { params }: Params) {
  const datasetId = Number.parseInt(params.datasetId, 10);
  if (!Number.isInteger(datasetId) || datasetId <= 0) {
    return NextResponse.json({ error: "Invalid dataset id." }, { status: 400 });
  }

  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { data: datasetData, error: datasetError } = await supabase
    .from("scraped_repositories")
    .select("id,job_id,repo_full_name,scrape_results(output_format)")
    .eq("id", datasetId)
    .eq("owner_id", user.id)
    .eq("status", "COMPLETED")
    .maybeSingle();

  if (datasetError) {
    return NextResponse.json({ error: "Failed to load dataset." }, { status: 500 });
  }
  if (!datasetData) {
    return NextResponse.json({ error: "Dataset not found." }, { status: 404 });
  }
  const dataset = datasetData as DatasetRow;

  const { data: fileData, error: filesError } = await supabase
    .from("scraped_files")
    .select("file_path,content,content_truncated,byte_size,content_sha256")
    .eq("owner_id", user.id)
    .eq("job_id", dataset.job_id)
    .eq("repo_full_name", dataset.repo_full_name)
    .eq("is_selected", true)
    .order("file_path", { ascending: true });

  if (filesError) {
    return NextResponse.json({ error: "Failed to load scraped files." }, { status: 500 });
  }

  const files = (fileData ?? []) as FileRow[];
  if (files.length === 0) {
    return NextResponse.json(
      { error: "No selected files to export. Choose files in Dataset Explorer first." },
      { status: 409 }
    );
  }

  const format = readFormat(dataset.scrape_results);
  const base = sanitizeFilename(dataset.repo_full_name);

  if (format === "PARQUET") {
    return NextResponse.json(
      {
        error: "PARQUET export is not implemented yet. Use TXT or JSONL jobs for downloadable exports."
      },
      { status: 501 }
    );
  }

  if (format === "JSONL") {
    const body = buildJsonl(dataset.repo_full_name, files);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}_${dataset.id}.jsonl"`,
        "Cache-Control": "no-store"
      }
    });
  }

  const body = buildTxt(dataset.repo_full_name, files);
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${base}_${dataset.id}.txt"`,
      "Cache-Control": "no-store"
    }
  });
}
