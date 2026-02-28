"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import JobProgress from "@/components/jobs/JobProgress";
import JobSteps from "@/components/jobs/JobSteps";
import LogViewer from "@/components/jobs/LogViewer";

type JobDetail = {
  id: string;
  status: string;
  progress: number | null;
  current_repo: string | null;
  current_step: string | null;
  error: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  target_count: number;
};

type Target = {
  id: number;
  repo_full_name: string;
  status: string;
  file_count: number | null;
  error: string | null;
};

type LogItem = {
  id: number;
  level: "info" | "warn" | "error";
  message: string;
  created_at: string;
};

function stepIndexFromStatus(status: string) {
  if (status === "QUEUED") return 0;
  if (status === "CLONING") return 1;
  if (status === "EXTRACTING") return 3;
  return 5;
}

function statusTone(status: string) {
  if (status === "QUEUED") return "#71717a";
  if (status === "CLONING") return "#58a6ff";
  if (status === "EXTRACTING") return "#d29922";
  if (status === "COMPLETED") return "#2ea043";
  if (status === "CANCELED") return "#f97316";
  return "#f85149";
}

export default function JobDetailClient({ jobId }: { jobId: string }) {
  const [job, setJob] = useState<JobDetail | null>(null);
  const [targets, setTargets] = useState<Target[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [summary, setSummary] = useState<{ total: number; completed: number; failed: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canceling, setCanceling] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [jobResponse, logsResponse] = await Promise.all([
        fetch(`/api/jobs/${jobId}`, { cache: "no-store" }),
        fetch(`/api/jobs/${jobId}/logs?limit=250`, { cache: "no-store" })
      ]);

      const jobPayload = await jobResponse.json().catch(() => ({}));
      const logsPayload = await logsResponse.json().catch(() => ({}));

      if (!jobResponse.ok) {
        setError(jobPayload.error ?? "Failed to load job.");
        return;
      }

      setJob((jobPayload.job ?? null) as JobDetail | null);
      setTargets((jobPayload.targets ?? []) as Target[]);
      setSummary((jobPayload.summary ?? null) as { total: number; completed: number; failed: number } | null);
      if (logsResponse.ok) {
        setLogs((logsPayload.items ?? []) as LogItem[]);
      }
      setError(null);
    } catch {
      setError("Failed to load job details.");
    }
  }, [jobId]);

  useEffect(() => {
    void fetchData();
    const interval = setInterval(() => {
      void fetchData();
    }, 3000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const canCancel = useMemo(() => {
    return job ? ["QUEUED", "CLONING", "EXTRACTING"].includes(job.status) : false;
  }, [job]);

  const handleCancel = async () => {
    if (!canCancel) return;
    setCanceling(true);
    try {
      const response = await fetch(`/api/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "Failed to cancel job.");
      } else {
        await fetchData();
      }
    } catch {
      setError("Failed to cancel job.");
    } finally {
      setCanceling(false);
    }
  };

  const progress = job?.progress ?? (job?.status === "COMPLETED" ? 100 : 0);
  const step = job ? stepIndexFromStatus(job.status) : 0;

  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Job {jobId}</h1>
          <p className="page-subtitle">Live execution details and processing logs.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-soft" type="button" onClick={handleCancel} disabled={!canCancel || canceling}>
            {canceling ? "Canceling..." : "Cancel"}
          </button>
          <Link className="btn btn-primary" href="/scrape">
            New Scrape
          </Link>
        </div>
      </section>

      {error ? <p className="text-sm" style={{ color: "#f87171" }}>{error}</p> : null}

      <section className="card p-6">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="status-pill border">Current Repo: {job?.current_repo || "-"}</span>
          <span className="status-pill border">Targets: {summary?.total ?? job?.target_count ?? 0}</span>
          <span className="status-pill border">Completed: {summary?.completed ?? 0}</span>
          <span className="status-pill border">Failed: {summary?.failed ?? 0}</span>
          <span className="status-pill border" style={{ color: statusTone(job?.status || "QUEUED"), borderColor: statusTone(job?.status || "QUEUED") }}>
            Status: {job?.status || "UNKNOWN"}
          </span>
        </div>
        {job?.error ? <p className="mt-3 text-sm" style={{ color: "#f87171" }}>Error: {job.error}</p> : null}
      </section>

      <JobProgress value={progress} />
      <JobSteps currentStep={step} />

      <section className="card p-6">
        <h3 className="text-lg font-semibold">Targets</h3>
        <div className="mt-3 space-y-2 text-sm">
          {targets.length === 0 ? <p className="muted">No targets loaded.</p> : null}
          {targets.map((target) => (
            <div key={target.id} className="rounded-lg border p-2">
              <p>{target.repo_full_name}</p>
              <p className="muted">
                status={target.status}
                {target.file_count !== null ? `, files=${target.file_count}` : ""}
                {target.error ? `, error=${target.error}` : ""}
              </p>
            </div>
          ))}
        </div>
      </section>

      <LogViewer logs={logs} />
    </div>
  );
}
