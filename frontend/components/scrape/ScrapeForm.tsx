"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import RepositoryPreviewCard, {
  RepositoryPreviewItem
} from "@/components/scrape/RepositoryPreviewCard";
import {
  ArrowRightIcon,
  LoadingIcon,
  RepoIcon,
  SearchIcon,
  SparklesIcon
} from "@/components/ui/icons";

function parseRepoIdentifier(input: string) {
  const value = input.trim();
  if (!value) return null;

  const directMatch = value.match(/^([^/\s]+)\/([^/\s]+)$/);
  if (directMatch) {
    return `${directMatch[1]}/${directMatch[2].replace(/\.git$/, "")}`;
  }

  try {
    const parsed = new URL(value);
    if (parsed.hostname !== "github.com" && parsed.hostname !== "www.github.com") return null;
    const [owner, repo] = parsed.pathname.split("/").filter(Boolean);
    if (!owner || !repo) return null;
    return `${owner}/${repo.replace(/\.git$/, "")}`;
  } catch {
    return null;
  }
}

function formatCount(value: number | null) {
  if (value === null) return "-";
  return new Intl.NumberFormat("en").format(value);
}

export default function ScrapeForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [repoInput, setRepoInput] = useState(searchParams.get("q") ?? "");
  const [branch, setBranch] = useState("main");
  const [outputFormat, setOutputFormat] = useState("TXT");
  const [shallowClone, setShallowClone] = useState(true);
  const [maxRepos, setMaxRepos] = useState(10);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [quickCloneRepo, setQuickCloneRepo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [createdJobId, setCreatedJobId] = useState<string | null>(null);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewItems, setPreviewItems] = useState<RepositoryPreviewItem[]>([]);

  const parsedRepo = useMemo(() => parseRepoIdentifier(repoInput), [repoInput]);
  const isSingleRepoMode = Boolean(parsedRepo);

  async function createJob(payload: Record<string, unknown>) {
    const response = await fetch("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      const retryAfter =
        typeof result.retry_after_sec === "number" ? ` Retry after ${result.retry_after_sec}s.` : "";
      const fieldErrors = result.field_errors
        ? Object.values(result.field_errors as Record<string, string>).join(" ")
        : null;
      throw new Error((fieldErrors || result.error || "Failed to create job.") + retryAfter);
    }

    const jobId = result.job?.id as string | undefined;
    if (!jobId) {
      throw new Error("Job created but no job id was returned.");
    }

    return jobId;
  }

  function buildPayload(input: string, repoOverride?: string) {
    const payload: Record<string, unknown> = {
      branch: branch.trim() || undefined,
      output_format: outputFormat,
      shallow_clone: shallowClone
    };

    if (repoOverride) {
      payload.selection = [repoOverride];
      payload.max_repos = 1;
      return payload;
    }

    if (parsedRepo) {
      payload.selection = [parsedRepo];
      payload.max_repos = 1;
      return payload;
    }

    payload.query = input;
    payload.max_repos = maxRepos;
    return payload;
  }

  async function launchJob(payload: Record<string, unknown>) {
    const jobId = await createJob(payload);
    setCreatedJobId(jobId);
    router.push(`/jobs/${jobId}`);
    router.refresh();
  }

  const handlePreview = async () => {
    setPreviewError(null);
    setPreviewCount(null);
    setPreviewItems([]);

    const input = repoInput.trim();
    if (!input) {
      setPreviewError("Enter a GitHub URL, owner/repo, or search query.");
      return;
    }

    setIsPreviewing(true);
    try {
      const query = parsedRepo ? `repo:${parsedRepo}` : input;
      const response = await fetch(`/api/scrape/search?q=${encodeURIComponent(query)}&limit=6`, {
        method: "GET",
        cache: "no-store"
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const retryAfter =
          typeof payload.retry_after_sec === "number"
            ? ` Retry after ${payload.retry_after_sec}s.`
            : "";
        setPreviewError(`${payload.error ?? "Preview failed."}${retryAfter}`);
        return;
      }
      setPreviewCount(payload.total_count ?? 0);
      setPreviewItems((payload.items ?? []) as RepositoryPreviewItem[]);
    } catch {
      setPreviewError("Preview request failed.");
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setCreatedJobId(null);

    const input = repoInput.trim();
    if (!input) {
      setError("Repository input is required.");
      return;
    }

    setIsSubmitting(true);
    try {
      await launchJob(buildPayload(input));
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Failed to create job.");
    } finally {
      setIsSubmitting(false);
    }
  };

  async function handleQuickClone(repoFullName: string) {
    setError(null);
    setCreatedJobId(null);
    setQuickCloneRepo(repoFullName);

    try {
      await launchJob(buildPayload(repoInput.trim(), repoFullName));
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Failed to create job.");
    } finally {
      setQuickCloneRepo(null);
    }
  }

  return (
    <form className="page-shell" onSubmit={handleSubmit}>
      <section className="card overflow-hidden p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="section-kicker">Search and filter</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">Repository Explorer</h2>
            <p className="mt-3 text-base leading-7 muted">
              Search GitHub repositories by topic, language, or framework, then preview the best matches before launching a scrape.
            </p>
          </div>
          <div className="rounded-2xl border px-4 py-3 text-sm" style={{ background: "var(--accent-soft)" }}>
            <p className="font-semibold">Current mode</p>
            <p className="mt-1 muted">{isSingleRepoMode ? "Single repository" : "Search query"}</p>
          </div>
        </div>

        <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-6">
            <label className="grid gap-3 text-sm">
              <span className="font-semibold text-[var(--text-secondary)]">GitHub search</span>
              <div className="flex items-center gap-3 rounded-[1.35rem] border px-4 py-4" style={{ background: "color-mix(in srgb, var(--card-elevated) 74%, transparent)" }}>
                <SearchIcon className="h-5 w-5 text-[var(--muted)]" />
                <input
                  className="min-w-0 flex-1 bg-transparent text-base outline-none"
                  placeholder="Search repositories by topic, language, or framework..."
                  value={repoInput}
                  onChange={(event) => setRepoInput(event.target.value)}
                />
              </div>
              <span className="text-xs muted">
                Paste a GitHub URL or `owner/repo` to switch to single-repository mode automatically.
              </span>
            </label>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <label className="grid gap-2 text-sm">
                <span className="font-semibold text-[var(--text-secondary)]">Branch</span>
                <input
                  className="input-shell text-sm"
                  placeholder="main"
                  value={branch}
                  onChange={(event) => setBranch(event.target.value)}
                />
              </label>

              <label className="grid gap-2 text-sm">
                <span className="font-semibold text-[var(--text-secondary)]">Output format</span>
                <select
                  className="input-shell text-sm"
                  value={outputFormat}
                  onChange={(event) => setOutputFormat(event.target.value)}
                >
                  <option>TXT</option>
                  <option>JSONL</option>
                </select>
              </label>

              <label className="grid gap-2 text-sm">
                <span className="font-semibold text-[var(--text-secondary)]">Result limit</span>
                <input
                  className="input-shell text-sm"
                  type="number"
                  min={1}
                  max={1000}
                  value={maxRepos}
                  onChange={(event) => {
                    const parsed = Number.parseInt(event.target.value || "1", 10);
                    if (!Number.isFinite(parsed) || parsed < 1) {
                      setMaxRepos(1);
                    } else if (parsed > 1000) {
                      setMaxRepos(1000);
                    } else {
                      setMaxRepos(parsed);
                    }
                  }}
                  disabled={isSingleRepoMode}
                />
              </label>

              <label className="grid gap-2 text-sm">
                <span className="font-semibold text-[var(--text-secondary)]">Clone strategy</span>
                <button
                  type="button"
                  className="input-shell flex items-center justify-between text-sm"
                  onClick={() => setShallowClone((value) => !value)}
                >
                  <span>{shallowClone ? "Shallow clone" : "Full clone"}</span>
                  <span className="status-pill border">{shallowClone ? "Fast" : "Deep"}</span>
                </button>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handlePreview}
                disabled={isPreviewing || isSubmitting}
              >
                {isPreviewing ? <LoadingIcon className="h-4 w-4 animate-spin" /> : <SearchIcon className="h-4 w-4" />}
                {isPreviewing ? "Searching..." : "Search Repositories"}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSubmitting || isPreviewing || Boolean(quickCloneRepo)}
              >
                {isSubmitting ? <LoadingIcon className="h-4 w-4 animate-spin" /> : <ArrowRightIcon className="h-4 w-4" />}
                {isSubmitting ? "Starting job..." : isSingleRepoMode ? "Clone Repo" : "Start Clone Job"}
              </button>
            </div>
          </div>

          <aside className="rounded-[1.25rem] border p-5" style={{ background: "color-mix(in srgb, var(--card-elevated) 74%, transparent)" }}>
            <p className="section-kicker">Repository actions</p>
            <h3 className="mt-3 text-lg font-semibold">Execution summary</h3>
            <div className="mt-5 grid gap-3">
              <div className="rounded-2xl border px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] muted">Mode</p>
                <p className="mt-2 text-sm">{isSingleRepoMode ? `Single repo: ${parsedRepo}` : `Query mode up to ${maxRepos} repositories`}</p>
              </div>
              <div className="rounded-2xl border px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] muted">Output</p>
                <p className="mt-2 text-sm">
                  {outputFormat} export on branch{" "}
                  <span className="font-mono">{branch.trim() || "default"}</span>
                </p>
              </div>
              <div className="rounded-2xl border px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] muted">Preview</p>
                <p className="mt-2 text-sm">
                  {previewCount === null ? "Run a search to load repositories." : `${formatCount(previewCount)} matches found.`}
                </p>
              </div>
            </div>

            {createdJobId ? (
              <p className="mt-4 rounded-2xl border px-4 py-3 text-sm" style={{ color: "var(--success)" }}>
                Job created: {createdJobId}
              </p>
            ) : null}
          </aside>
        </div>

        {previewError ? (
          <p className="mt-6 rounded-2xl border px-4 py-3 text-sm" style={{ color: "var(--danger)" }}>
            {previewError}
          </p>
        ) : null}
        {error ? (
          <p className="mt-4 rounded-2xl border px-4 py-3 text-sm" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        ) : null}
      </section>

      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="section-kicker">Repository results</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">Preview matches before scraping</h2>
            <p className="mt-3 text-base leading-7 muted">
              Review stars, language, and recency first so you can kick off a more focused dataset job.
            </p>
          </div>
          <div className="rounded-2xl border px-4 py-3 text-sm" style={{ background: "color-mix(in srgb, var(--card-elevated) 72%, transparent)" }}>
            <p className="font-semibold">{previewCount === null ? "No preview loaded" : `${formatCount(previewCount)} total matches`}</p>
            <p className="mt-1 muted">{isSingleRepoMode ? "Single repo validation" : "GitHub search preview"}</p>
          </div>
        </div>

        {isPreviewing ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="card animate-pulse p-6">
                <div className="h-5 w-40 rounded-full bg-white/10" />
                <div className="mt-4 h-4 w-full rounded-full bg-white/10" />
                <div className="mt-2 h-4 w-3/4 rounded-full bg-white/10" />
                <div className="mt-6 flex gap-2">
                  <div className="h-8 w-24 rounded-full bg-white/10" />
                  <div className="h-8 w-24 rounded-full bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {!isPreviewing && previewCount === null ? (
          <div className="card p-8 text-center md:p-10">
            <div
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border"
              style={{ background: "var(--accent-soft)", borderColor: "var(--border-strong)" }}
            >
              <SparklesIcon className="h-7 w-7 text-[var(--accent)]" />
            </div>
            <h3 className="mt-5 text-xl font-semibold">No repositories loaded</h3>
            <p className="mx-auto mt-3 max-w-xl text-base leading-7 muted">
              Search for repositories or paste a GitHub repo to start exploring likely candidates for your next dataset job.
            </p>
            <button
              type="button"
              className="btn btn-primary mt-6"
              onClick={handlePreview}
              disabled={!repoInput.trim()}
            >
              <SearchIcon className="h-4 w-4" />
              Search Repositories
            </button>
          </div>
        ) : null}

        {!isPreviewing && previewCount !== null && previewItems.length === 0 ? (
          <div className="card p-8 text-center md:p-10">
            <div
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border"
              style={{
                background: "color-mix(in srgb, var(--warning) 16%, transparent)",
                color: "var(--warning)"
              }}
            >
              <RepoIcon className="h-7 w-7" />
            </div>
            <h3 className="mt-5 text-xl font-semibold">No matching repositories</h3>
            <p className="mx-auto mt-3 max-w-xl text-base leading-7 muted">
              Try broadening the query, switching to a topic-based search, or pasting a direct `owner/repo` path for a precise clone job.
            </p>
          </div>
        ) : null}

        {!isPreviewing && previewItems.length > 0 ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {previewItems.map((item) => (
              <RepositoryPreviewCard
                key={item.id}
                item={item}
                onClone={(repoFullName) => void handleQuickClone(repoFullName)}
                clonePending={quickCloneRepo === item.full_name}
              />
            ))}
          </div>
        ) : null}
      </section>
    </form>
  );
}
