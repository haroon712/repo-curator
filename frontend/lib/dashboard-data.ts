import { cacheAside } from "@/lib/cache/cache-aside";
import { cacheKeys } from "@/lib/cache/keys";

const RUNNING_STATUSES = ["QUEUED", "CLONING", "EXTRACTING"] as const;
const RECENT_LIMIT = 5;

type DashboardSupabase = {
  from: (table: string) => any;
};

type RecentJobRow = {
  id: string;
  status: string;
  completed_at: string | null;
  target_count: number | null;
  error: string | null;
  config: unknown;
};

type RecentTargetRow = {
  job_id: string;
  repo_full_name: string;
  status: string;
  file_count: number | null;
  created_at: string;
};

type JobConfig = {
  output_format?: string;
};

export type DashboardData = {
  statsList: Array<{ label: string; value: string }>;
  recentRepos: Array<{
    repoUrl: string;
    datasetId: string;
    status: string;
    files: number;
    format: string;
    createdAt: string;
  }>;
  activity: string[];
};

function safeFormat(value: string | null) {
  if (!value) return "unknown time";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "unknown time" : date.toLocaleString();
}

function readOutputFormat(value: unknown) {
  if (!value || typeof value !== "object") return "TXT";
  const maybeConfig = value as JobConfig;
  return typeof maybeConfig.output_format === "string"
    ? maybeConfig.output_format.toUpperCase()
    : "TXT";
}

export async function getDashboardData(supabase: DashboardSupabase, userId: string) {
  return await cacheAside<DashboardData>({
    key: cacheKeys.dashboard(userId),
    ttlSeconds: 60,
    loader: async () => {
      const [datasetsCountResponse, activeJobsResponse, totalTargetsResponse, recentJobsResponse] =
        await Promise.all([
          supabase
            .from("scraped_repositories")
            .select("id", { count: "exact", head: true })
            .eq("owner_id", userId)
            .eq("status", "COMPLETED"),
          supabase
            .from("jobs")
            .select("id", { count: "exact", head: true })
            .eq("owner_id", userId)
            .in("status", RUNNING_STATUSES),
          // job_targets does not store owner_id; constrain through an inner join to jobs.
          supabase
            .from("job_targets")
            .select("id,jobs!inner(owner_id)", { count: "exact", head: true })
            .eq("jobs.owner_id", userId),
          supabase
            .from("jobs")
            .select("id,status,completed_at,target_count,error,config")
            .eq("owner_id", userId)
            .order("completed_at", { ascending: false, nullsFirst: false })
            .limit(20)
        ]);

      const recentJobs = (recentJobsResponse.data ?? []) as RecentJobRow[];
      const recentJobIds = recentJobs.map((job) => job.id);

      let recentTargets: RecentTargetRow[] = [];
      if (recentJobIds.length > 0) {
        const recentTargetsResponse = await supabase
          .from("job_targets")
          .select("job_id,repo_full_name,status,file_count,created_at")
          .in("job_id", recentJobIds)
          .order("created_at", { ascending: false })
          .limit(RECENT_LIMIT);

        recentTargets = (recentTargetsResponse.data ?? []) as RecentTargetRow[];
      }

      const formatByJobId = new Map<string, string>();
      for (const job of recentJobs) {
        formatByJobId.set(job.id, readOutputFormat(job.config));
      }

      const recentRepos = recentTargets.map((target) => ({
        repoUrl: `https://github.com/${target.repo_full_name}`,
        datasetId: target.job_id.slice(0, 8),
        status: target.status,
        files: target.file_count ?? 0,
        format: formatByJobId.get(target.job_id) ?? "TXT",
        createdAt: safeFormat(target.created_at)
      }));

      const activity = recentJobs
        .filter((job) => job.status === "COMPLETED" || job.status === "FAILED")
        .slice(0, RECENT_LIMIT)
        .map((job) => {
          const when = safeFormat(job.completed_at);
          if (job.status === "FAILED") {
            return `${job.id.slice(0, 8)}: FAILED at ${when}${job.error ? ` - ${job.error}` : ""}`;
          }
          return `${job.id.slice(0, 8)}: COMPLETED at ${when} - targets=${job.target_count ?? 0}`;
        });

      return {
        statsList: [
          { label: "Total Target Repositories", value: String(totalTargetsResponse.count ?? 0) },
          { label: "Active Jobs", value: String(activeJobsResponse.count ?? 0) },
          { label: "Datasets Created", value: String(datasetsCountResponse.count ?? 0) },
          { label: "Total Storage Used", value: "0 MB" }
        ],
        recentRepos,
        activity
      };
    }
  });
}
