import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import dynamicImport from "next/dynamic";

const JobsTableClient = dynamicImport(() => import("@/components/jobs/JobsTableClient"), {
  loading: () => <div className="card p-6 text-sm muted">Loading jobs table...</div>
});

type JobItem = {
  id: string;
  status: string;
  progress: number | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  target_count: number | null;
  current_repo: string | null;
  stale?: boolean;
  error?: string | null;
  last_heartbeat_at?: string | null;
};

const RUNNING_STATUSES = new Set(["QUEUED", "CLONING", "EXTRACTING"]);
const STALE_AFTER_MS = 15 * 60 * 1000;

export const dynamic = "force-dynamic";

export default async function JobsPage() {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login?next=/jobs");
  }

  const { data } = await supabase
    .from("jobs")
    .select(
      "id,status,progress,created_at,started_at,completed_at,target_count,current_repo,error,last_heartbeat_at"
    )
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  const now = Date.now();
  const initialItems = ((data ?? []) as JobItem[]).map((job) => {
    const stale =
      job.last_heartbeat_at && RUNNING_STATUSES.has(job.status)
        ? now - Date.parse(job.last_heartbeat_at) > STALE_AFTER_MS
        : false;

    return {
      id: job.id,
      status: job.status,
      progress: job.progress,
      created_at: job.created_at,
      started_at: job.started_at,
      completed_at: job.completed_at,
      target_count: job.target_count,
      current_repo: job.current_repo,
      error: job.error ?? null,
      stale
    };
  });

  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Jobs</h1>
          <p className="page-subtitle">Track current and historical extraction pipelines.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link className="btn btn-soft" href="/jobs">
            Refresh
          </Link>
          <Link className="btn btn-primary" href="/scrape">
            New Scrape
          </Link>
        </div>
      </section>

      <JobsTableClient initialItems={initialItems} />
    </div>
  );
}
