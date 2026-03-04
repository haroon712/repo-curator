import Link from "next/link";
import { createClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

type SearchPageProps = {
  searchParams: {
    q?: string;
  };
};

type JobRow = {
  id: string;
  status: string;
  current_repo: string | null;
  error: string | null;
  target_count: number | null;
  created_at: string;
};

type DatasetRow = {
  id: number;
  job_id: string;
  repo_full_name: string;
  status: string;
  file_count: number | null;
  completed_at: string | null;
  created_at: string;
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
  id: number;
  job_id: string;
  repo_full_name: string;
  file_path: string;
  file_ext: string | null;
  byte_size: number;
  is_selected: boolean;
  updated_at: string;
};

type LogRow = {
  id: number;
  job_id: string;
  level: string;
  message: string;
  created_at: string;
};

function includesQuery(query: string, ...values: Array<string | null | undefined>) {
  const q = query.toLowerCase();
  return values.some((value) => (value ?? "").toLowerCase().includes(q));
}

function toSafeLikeQuery(query: string) {
  return query.replace(/[%_]/g, "").replace(/,/g, " ").trim();
}

function fmt(value: string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function statusColor(status: string) {
  if (status === "QUEUED" || status === "PENDING") return "#71717a";
  if (status === "CLONING") return "#58a6ff";
  if (status === "EXTRACTING") return "#d29922";
  if (status === "COMPLETED") return "#2ea043";
  if (status === "CANCELED") return "#f97316";
  return "#f85149";
}

function readFormat(value: DatasetRow["scrape_results"]) {
  if (!value) return "TXT";
  if (Array.isArray(value)) return (value[0]?.output_format ?? "TXT").toUpperCase();
  return (value.output_format ?? "TXT").toUpperCase();
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const q = (searchParams.q ?? "").trim();
  const safeLike = toSafeLikeQuery(q);
  const likePattern = `%${safeLike}%`;
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="page-shell">
        <h1 className="page-title">Search</h1>
        <p className="text-sm" style={{ color: "#f87171" }}>Unauthorized.</p>
      </div>
    );
  }

  if (!q) {
    return (
      <div className="page-shell">
        <h1 className="page-title">Search</h1>
        <p className="page-subtitle">Enter a query in the top bar to search jobs, datasets, repositories, files, and logs.</p>
      </div>
    );
  }

  if (!safeLike) {
    return (
      <div className="page-shell">
        <h1 className="page-title">Search</h1>
        <p className="page-subtitle">Use a query with letters or numbers.</p>
      </div>
    );
  }

  const [jobsResponse, datasetsResponse, filesResponse, logsResponse] = await Promise.all([
    supabase
      .from("jobs")
      .select("id,status,current_repo,error,target_count,created_at")
      .eq("owner_id", user.id)
      .or(`status.ilike.${likePattern},current_repo.ilike.${likePattern},error.ilike.${likePattern}`)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("scraped_repositories")
      .select("id,job_id,repo_full_name,status,file_count,completed_at,created_at,scrape_results(output_format)")
      .eq("owner_id", user.id)
      .or(`repo_full_name.ilike.${likePattern},status.ilike.${likePattern}`)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("scraped_files")
      .select("id,job_id,repo_full_name,file_path,file_ext,byte_size,is_selected,updated_at")
      .eq("owner_id", user.id)
      .or(`repo_full_name.ilike.${likePattern},file_path.ilike.${likePattern},file_ext.ilike.${likePattern}`)
      .order("updated_at", { ascending: false })
      .limit(40),
    supabase
      .from("job_logs")
      .select("id,job_id,level,message,created_at")
      .or(`message.ilike.${likePattern},level.ilike.${likePattern},job_id.ilike.${likePattern}`)
      .order("created_at", { ascending: false })
      .limit(30)
  ]);

  const jobsRaw = (jobsResponse.data ?? []) as JobRow[];
  const datasetsRaw = (datasetsResponse.data ?? []) as DatasetRow[];
  const filesRaw = (filesResponse.data ?? []) as FileRow[];
  const logsRaw = (logsResponse.data ?? []) as LogRow[];

  const jobs = jobsRaw
    .filter((item) =>
      includesQuery(q, item.id, item.status, item.current_repo, item.error, String(item.target_count ?? ""))
    )
    .slice(0, 25);

  const datasets = datasetsRaw
    .filter((item) =>
      includesQuery(
        q,
        String(item.id),
        item.job_id,
        item.repo_full_name,
        item.status,
        String(item.file_count ?? ""),
        readFormat(item.scrape_results)
      )
    )
    .slice(0, 25);

  const datasetByRepoKey = new Map<string, number>();
  for (const dataset of datasetsRaw) {
    datasetByRepoKey.set(`${dataset.job_id}|${dataset.repo_full_name}`, dataset.id);
  }

  const files = filesRaw
    .filter((item) =>
      includesQuery(
        q,
        String(item.id),
        item.job_id,
        item.repo_full_name,
        item.file_path,
        item.file_ext,
        item.is_selected ? "selected" : "discarded"
      )
    )
    .slice(0, 40);

  const logs = logsRaw
    .filter((item) => includesQuery(q, String(item.id), item.job_id, item.level, item.message))
    .slice(0, 30);

  const total = jobs.length + datasets.length + files.length + logs.length;

  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Search Results</h1>
          <p className="page-subtitle">
            Query: <span className="font-mono">{q}</span> - {total} matches
          </p>
        </div>
      </section>

      {jobsResponse.error || datasetsResponse.error || filesResponse.error || logsResponse.error ? (
        <p className="text-sm" style={{ color: "#f87171" }}>
          Some results could not be loaded.
        </p>
      ) : null}

      <section className="card p-6">
        <h2 className="section-title">Jobs ({jobs.length})</h2>
        <div className="mt-3 space-y-2 text-sm">
          {jobs.length === 0 ? <p className="muted">No matching jobs.</p> : null}
          {jobs.map((item) => (
            <div key={item.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-xs break-all">{item.id}</p>
                <span className="status-pill border" style={{ color: statusColor(item.status), borderColor: statusColor(item.status) }}>
                  {item.status}
                </span>
              </div>
              <p className="mt-1 muted">repo={item.current_repo ?? "-"} targets={item.target_count ?? 0}</p>
              <p className="mt-1 muted">created={fmt(item.created_at)}</p>
              <Link className="btn btn-soft mt-2 inline-flex" href={`/jobs/${item.id}`}>
                Open Job
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-6">
        <h2 className="section-title">Datasets / Repositories ({datasets.length})</h2>
        <div className="mt-3 space-y-2 text-sm">
          {datasets.length === 0 ? <p className="muted">No matching datasets.</p> : null}
          {datasets.map((item) => (
            <div key={item.id} className="rounded-lg border p-3">
              <p className="font-medium break-all">{item.repo_full_name}</p>
              <p className="muted">dataset={item.id} job={item.job_id.slice(0, 8)} format={readFormat(item.scrape_results)} files={item.file_count ?? 0}</p>
              <p className="muted">status={item.status} completed={fmt(item.completed_at ?? item.created_at)}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Link className="btn btn-soft inline-flex" href={`/datasets/${item.id}`}>
                  Open Dataset
                </Link>
                <Link className="btn btn-soft inline-flex" href={`/jobs/${item.job_id}`}>
                  Open Job
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-6">
        <h2 className="section-title">Files ({files.length})</h2>
        <div className="mt-3 space-y-2 text-sm">
          {files.length === 0 ? <p className="muted">No matching files.</p> : null}
          {files.map((item) => {
            const datasetId = datasetByRepoKey.get(`${item.job_id}|${item.repo_full_name}`);
            return (
              <div key={item.id} className="rounded-lg border p-3">
                <p className="break-all">{item.file_path}</p>
                <p className="muted">repo={item.repo_full_name} file_id={item.id} {item.is_selected ? "selected" : "discarded"}</p>
                <p className="muted">updated={fmt(item.updated_at)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {datasetId ? (
                    <Link className="btn btn-soft inline-flex" href={`/datasets/${datasetId}/explorer`}>
                      Open Explorer
                    </Link>
                  ) : null}
                  <Link className="btn btn-soft inline-flex" href={`/jobs/${item.job_id}`}>
                    Open Job
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card p-6">
        <h2 className="section-title">Logs ({logs.length})</h2>
        <div className="mt-3 space-y-2 text-sm">
          {logs.length === 0 ? <p className="muted">No matching logs.</p> : null}
          {logs.map((item) => (
            <div key={item.id} className="rounded-lg border p-3">
              <p className="font-mono text-xs">job={item.job_id.slice(0, 8)} level={item.level}</p>
              <p className="break-words">{item.message}</p>
              <p className="muted">{fmt(item.created_at)}</p>
              <Link className="btn btn-soft mt-2 inline-flex" href={`/jobs/${item.job_id}`}>
                Open Job
              </Link>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
