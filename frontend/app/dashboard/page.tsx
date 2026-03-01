import { createClient } from "@/utils/supabase/server";
import ActivityPanel from "@/components/dashboard/ActivityPanel";
import RepoTable from "@/components/dashboard/RepoTable";
import StatCard from "@/components/dashboard/StatCard";

export default async function DashboardPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();

  let statsList = [
    { label: "Total Target Repositories", value: "0" },
    { label: "Active Jobs", value: "0" },
    { label: "Datasets Created", value: "0" },
    { label: "Total Storage Used", value: "0 MB" }
  ];

  let recentRepos: Array<{
    repoUrl: string;
    datasetId: string;
    status: string;
    files: number;
    format: string;
    createdAt: string;
  }> = [];
  let activity: string[] = [];

  if (user) {
    const { count: datasetsCount } = await supabase
      .from("scrape_results")
      .select("*", { count: "exact", head: true });

    const { count: activeJobsCount } = await supabase
      .from("jobs")
      .select("*", { count: "exact", head: true })
      .in("status", ["QUEUED", "CLONING", "EXTRACTING"]);

    const { data: recentTargets } = await supabase
      .from("job_targets")
      .select("repo_full_name, status, file_count, created_at, job_id, jobs(status, config)")
      .order("created_at", { ascending: false })
      .limit(5);

    const { data: recentCompletedOrFailedJobs } = await supabase
      .from("jobs")
      .select("id,status,completed_at,target_count,error")
      .in("status", ["COMPLETED", "FAILED"])
      .order("completed_at", { ascending: false, nullsFirst: false })
      .limit(5);

    const { count: totalTargetsCount } = await supabase
      .from("job_targets")
      .select("*", { count: "exact", head: true });

    statsList[0].value = (totalTargetsCount || 0).toString();
    statsList[1].value = (activeJobsCount || 0).toString();
    statsList[2].value = (datasetsCount || 0).toString();

    if (recentTargets) {
      recentRepos = recentTargets.map(t => ({
        repoUrl: `https://github.com/${t.repo_full_name}`,
        datasetId: t.job_id.substring(0, 8),
        status: t.status as string,
        files: t.file_count || 0,
        format: (t.jobs as any)?.config?.output_format || "TXT",
        createdAt: new Date(t.created_at).toLocaleDateString()
      }));
    }

    if (recentCompletedOrFailedJobs) {
      activity = recentCompletedOrFailedJobs.map((job) => {
        const when = job.completed_at ? new Date(job.completed_at).toLocaleString() : "unknown time";
        if (job.status === "FAILED") {
          return `${job.id.substring(0, 8)}: FAILED at ${when}${job.error ? ` - ${job.error}` : ""}`;
        }
        return `${job.id.substring(0, 8)}: COMPLETED at ${when} - targets=${job.target_count ?? 0}`;
      });
    }
  }

  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-subtitle">Monitor scraping pipelines, datasets, and operational health.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-soft" type="button">
            Export Data
          </button>
          <a href="/scrape" className="btn btn-primary">
            New Scrape
          </a>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statsList.map((item, index) => (
          <StatCard key={item.label} label={item.label} value={item.value} delta={index % 2 === 0 ? "..." : "..."} />
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Scraped URLs</h2>
            <input
              className="input-shell w-full max-w-sm text-sm"
              placeholder="Search table..."
            />
          </div>
          <RepoTable repos={recentRepos} />
        </div>
        <ActivityPanel items={activity.length > 0 ? activity : ["No recent activity."]} />
      </section>
    </div>
  );
}
