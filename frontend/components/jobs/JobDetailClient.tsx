"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import JobProgress from "@/components/jobs/JobProgress";
import { createClient as createBrowserSupabaseClient } from "@/utils/supabase/client";

const JobSteps = dynamic(() => import("@/components/jobs/JobSteps"), {
  loading: () => <div className="card p-6 text-sm muted">Loading pipeline steps...</div>
});

const LogViewer = dynamic(() => import("@/components/jobs/LogViewer"), {
  loading: () => <div className="card p-6 text-sm muted">Loading logs...</div>
});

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

type ScrapedFileItem = {
  id: number;
  repo_full_name: string;
  file_path: string;
  file_ext: string | null;
  byte_size: number;
  content_truncated: boolean;
  content_sha256: string | null;
  created_at: string;
  updated_at: string;
};

type ScrapedFileDetail = ScrapedFileItem & {
  content: string | null;
};

const FALLBACK_REFRESH_MS = 30_000;
const REALTIME_REFRESH_DEBOUNCE_MS = 700;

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

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  const kb = value / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export default function JobDetailClient({ jobId }: { jobId: string }) {
  const [job, setJob] = useState<JobDetail | null>(null);
  const [targets, setTargets] = useState<Target[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [files, setFiles] = useState<ScrapedFileItem[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);
  const [selectedFileDetail, setSelectedFileDetail] = useState<ScrapedFileDetail | null>(null);
  const [filePreviewLoading, setFilePreviewLoading] = useState(false);
  const [summary, setSummary] = useState<{ total: number; completed: number; failed: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canceling, setCanceling] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [jobResponse, logsResponse, filesResponse] = await Promise.all([
        fetch(`/api/jobs/${jobId}`, { cache: "no-store" }),
        fetch(`/api/jobs/${jobId}/logs?limit=250`, { cache: "no-store" }),
        fetch(`/api/jobs/${jobId}/files?limit=300`, { cache: "no-store" })
      ]);

      const jobPayload = await jobResponse.json().catch(() => ({}));
      const logsPayload = await logsResponse.json().catch(() => ({}));
      const filesPayload = await filesResponse.json().catch(() => ({}));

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

      if (filesResponse.ok) {
        const nextFiles = (filesPayload.items ?? []) as ScrapedFileItem[];
        setFiles(nextFiles);
        setSelectedFileId((previous) => {
          if (previous !== null && nextFiles.some((item) => item.id === previous)) return previous;
          return nextFiles.length > 0 ? nextFiles[0].id : null;
        });
      } else if (filesResponse.status === 501) {
        setFiles([]);
        setSelectedFileId(null);
        setSelectedFileDetail(null);
        setError(filesPayload.error ?? "scraped_files table not configured.");
        return;
      }

      setError(null);
    } catch {
      setError("Failed to load job details.");
    }
  }, [jobId]);

  useEffect(() => {
    void fetchData();

    const supabase = createBrowserSupabaseClient();
    let channel: RealtimeChannel | null = null;
    let active = true;

    const scheduleRefresh = () => {
      if (refreshTimerRef.current) return;
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        void fetchData();
      }, REALTIME_REFRESH_DEBOUNCE_MS);
    };

    const setupSubscription = async () => {
      const {
        data: { user }
      } = await supabase.auth.getUser();

      if (!active || !user) return;

      channel = supabase
        .channel(`job-detail:${user.id}:${jobId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "jobs", filter: `id=eq.${jobId}` },
          scheduleRefresh
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "job_targets", filter: `job_id=eq.${jobId}` },
          scheduleRefresh
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "job_logs", filter: `job_id=eq.${jobId}` },
          scheduleRefresh
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "scraped_files", filter: `job_id=eq.${jobId}` },
          scheduleRefresh
        )
        .subscribe((status) => {
          if (!active) return;
          setRealtimeConnected(status === "SUBSCRIBED");
        });
    };

    void setupSubscription();

    const fallbackInterval = setInterval(() => {
      void fetchData();
    }, FALLBACK_REFRESH_MS);

    return () => {
      active = false;
      clearInterval(fallbackInterval);

      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }

      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [fetchData, jobId]);

  const canCancel = useMemo(() => {
    return job ? ["QUEUED", "CLONING", "EXTRACTING"].includes(job.status) : false;
  }, [job]);

  const selectedFile = useMemo(
    () => files.find((item) => item.id === selectedFileId) ?? null,
    [files, selectedFileId]
  );

  useEffect(() => {
    if (!selectedFileId) {
      setSelectedFileDetail(null);
      return;
    }

    let canceled = false;
    setFilePreviewLoading(true);

    void fetch(`/api/jobs/${jobId}/files?file_id=${selectedFileId}`, { cache: "no-store" })
      .then((response) => response.json().then((payload) => ({ ok: response.ok, payload })))
      .then(({ ok, payload }) => {
        if (canceled) return;
        if (!ok) {
          setSelectedFileDetail(null);
          return;
        }
        setSelectedFileDetail((payload.item ?? null) as ScrapedFileDetail | null);
      })
      .catch(() => {
        if (canceled) return;
        setSelectedFileDetail(null);
      })
      .finally(() => {
        if (canceled) return;
        setFilePreviewLoading(false);
      });

    return () => {
      canceled = true;
    };
  }, [jobId, selectedFileId]);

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
          <p className="mt-1 text-xs muted">
            Updates: {realtimeConnected ? "Realtime connected" : "Realtime reconnecting (fallback polling active)"}
          </p>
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
          <span
            className="status-pill border"
            style={{
              color: statusTone(job?.status || "QUEUED"),
              borderColor: statusTone(job?.status || "QUEUED")
            }}
          >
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

      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">Scraped Files</h3>
          <span className="status-pill border">Stored: {files.length}</span>
        </div>
        {files.length === 0 ? (
          <p className="mt-3 text-sm muted">No persisted files yet. Data appears here after extraction finishes.</p>
        ) : (
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <div className="max-h-96 space-y-2 overflow-auto rounded-lg border p-2 text-sm">
              {files.map((file) => {
                const active = file.id === selectedFileId;
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setSelectedFileId(file.id)}
                    className={`w-full rounded-lg border px-3 py-2 text-left ${active ? "border-slate-200 bg-white/10" : "border-transparent"}`}
                  >
                    <p className="font-medium">{file.repo_full_name}</p>
                    <p className="muted break-all">{file.file_path}</p>
                    <p className="muted">{formatBytes(file.byte_size)}</p>
                  </button>
                );
              })}
            </div>
            <div className="rounded-lg border p-3">
              {selectedFile ? (
                <>
                  <p className="text-sm font-medium break-all">{selectedFile.repo_full_name}</p>
                  <p className="text-sm muted break-all">{selectedFile.file_path}</p>
                  <p className="mt-1 text-xs muted">
                    {selectedFile.file_ext ? `.${selectedFile.file_ext} ` : ""}
                    {formatBytes(selectedFile.byte_size)}
                    {selectedFile.content_truncated ? " (truncated)" : ""}
                  </p>
                  <pre className="mt-3 max-h-80 overflow-auto rounded-lg border p-2 font-mono text-xs">
                    {filePreviewLoading
                      ? "Loading preview..."
                      : selectedFileDetail?.content ?? "[Binary or oversized file. Content not stored.]"}
                  </pre>
                </>
              ) : (
                <p className="text-sm muted">Select a file to preview.</p>
              )}
            </div>
          </div>
        )}
      </section>

      <LogViewer logs={logs} />
    </div>
  );
}
