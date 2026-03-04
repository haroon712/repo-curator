"use client";

import Link from "next/link";
import { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient as createBrowserSupabaseClient } from "@/utils/supabase/client";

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
};

const FALLBACK_REFRESH_MS = 30_000;
const REALTIME_REFRESH_DEBOUNCE_MS = 500;

function statusColor(status: string) {
  if (status === "QUEUED") return "#71717a";
  if (status === "CLONING") return "#58a6ff";
  if (status === "EXTRACTING") return "#d29922";
  if (status === "COMPLETED") return "#2ea043";
  if (status === "CANCELED") return "#f97316";
  return "#f85149";
}

function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString();
}

function calcDuration(startedAt: string | null, completedAt: string | null) {
  if (!startedAt) return "-";
  const start = Date.parse(startedAt);
  const end = completedAt ? Date.parse(completedAt) : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return "-";
  const totalSeconds = Math.floor((end - start) / 1000);
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

type JobsTableClientProps = {
  initialItems?: JobItem[];
};

export default function JobsTableClient({ initialItems = [] }: JobsTableClientProps) {
  const [items, setItems] = useState<JobItem[]>(initialItems);
  const [loading, setLoading] = useState(initialItems.length === 0);
  const [error, setError] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchJobs = useCallback(async () => {
    try {
      const response = await fetch("/api/jobs?limit=100&sort=created_at&direction=desc", {
        method: "GET",
        cache: "no-store"
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "Failed to load jobs.");
        return;
      }
      setError(null);
      setItems((payload.items ?? []) as JobItem[]);
    } catch {
      setError("Failed to load jobs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialItems.length === 0) {
      void fetchJobs();
    }
  }, [fetchJobs, initialItems.length]);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    let channel: RealtimeChannel | null = null;
    let active = true;

    const scheduleRefresh = () => {
      if (refreshTimerRef.current) return;
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        void fetchJobs();
      }, REALTIME_REFRESH_DEBOUNCE_MS);
    };

    const setupSubscription = async () => {
      const {
        data: { user }
      } = await supabase.auth.getUser();

      if (!active || !user) return;

      channel = supabase
        .channel(`jobs-table:${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "jobs",
            filter: `owner_id=eq.${user.id}`
          },
          scheduleRefresh
        )
        .subscribe((status) => {
          if (!active) return;
          setRealtimeConnected(status === "SUBSCRIBED");
        });
    };

    void setupSubscription();
    const interval = setInterval(() => {
      void fetchJobs();
    }, FALLBACK_REFRESH_MS);

    return () => {
      active = false;
      clearInterval(interval);
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [fetchJobs]);

  const rows = useMemo(() => {
    return items.map((job) => {
      const progress =
        typeof job.progress === "number" ? job.progress : job.status === "COMPLETED" ? 100 : 0;
      return {
        ...job,
        progress
      };
    });
  }, [items]);

  return (
    <div className="card card-lift table-shell overflow-x-auto">
      <div className="border-b px-4 py-2 text-xs muted">
        Updates: {realtimeConnected ? "Realtime connected" : "Realtime reconnecting (fallback polling active)"}
      </div>
      {error ? <p className="px-4 py-3 text-sm" style={{ color: "#f87171" }}>{error}</p> : null}
      {loading ? <p className="px-4 py-3 text-sm muted">Loading jobs...</p> : null}
      {!loading && rows.length === 0 ? <p className="px-4 py-3 text-sm muted">No jobs found.</p> : null}
      {rows.length > 0 ? (
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="px-4 py-3 font-medium">Job ID</th>
              <th className="px-4 py-3 font-medium">Current Repo</th>
              <th className="px-4 py-3 font-medium">Targets</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Progress</th>
              <th className="px-4 py-3 font-medium">Started At</th>
              <th className="px-4 py-3 font-medium">Duration</th>
              <th className="px-4 py-3 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((job) => (
              <tr key={job.id} className="border-b last:border-b-0">
                <td className="px-4 py-3 font-mono text-xs">{job.id.slice(0, 8)}</td>
                <td className="px-4 py-3">{job.current_repo || "-"}</td>
                <td className="px-4 py-3">{job.target_count ?? "-"}</td>
                <td className="px-4 py-3">
                  <span
                    className="status-pill border"
                    style={{ color: statusColor(job.status), borderColor: statusColor(job.status) }}
                  >
                    {job.status}
                    {job.stale ? " (STALE)" : ""}
                  </span>
                </td>
                <td className="px-4 py-3">{job.progress}%</td>
                <td className="px-4 py-3">{formatDate(job.started_at || job.created_at)}</td>
                <td className="px-4 py-3">{calcDuration(job.started_at, job.completed_at)}</td>
                <td className="px-4 py-3">
                  <Link href={`/jobs/${job.id}`} className="btn btn-soft inline-flex items-center !px-3 !py-1">
                    View
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
