import DatasetCard from "@/components/datasets/DatasetCard";
import { createClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

type DatasetRow = {
  id: number;
  repo_full_name: string;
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

function readFormat(value: DatasetRow["scrape_results"]) {
  if (!value) return "TXT";
  if (Array.isArray(value)) return (value[0]?.output_format ?? "TXT").toUpperCase();
  return (value.output_format ?? "TXT").toUpperCase();
}

function formatTimestamp(value: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleString();
}

export default async function DatasetsPage() {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="page-shell">
        <p className="text-sm" style={{ color: "#f87171" }}>Unauthorized.</p>
      </div>
    );
  }

  const { data, error } = await supabase
    .from("scraped_repositories")
    .select("id,repo_full_name,file_count,completed_at,created_at,scrape_results(output_format)")
    .eq("owner_id", user.id)
    .eq("status", "COMPLETED")
    .order("completed_at", { ascending: false })
    .order("id", { ascending: false });

  const rows = (data ?? []) as DatasetRow[];

  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Datasets</h1>
          <p className="page-subtitle">Browse generated datasets and inspect output quality.</p>
        </div>
        <div className="flex items-center gap-2">
          <a className="btn btn-primary" href="/scrape">
            New Scrape
          </a>
        </div>
      </section>

      {error ? <p className="text-sm" style={{ color: "#f87171" }}>Failed to load datasets: {error.message}</p> : null}
      {!error && rows.length === 0 ? (
        <div className="card p-6 text-sm muted">
          No scraped repositories yet. Run a scrape job and completed repos will appear here.
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((row, index) => (
          <DatasetCard
            key={row.id}
            dataset={{
              id: row.id,
              displayNumber: index + 1,
              repo: row.repo_full_name,
              files: row.file_count ?? 0,
              format: readFormat(row.scrape_results),
              createdAt: formatTimestamp(row.completed_at ?? row.created_at)
            }}
          />
        ))}
      </div>
    </div>
  );
}
