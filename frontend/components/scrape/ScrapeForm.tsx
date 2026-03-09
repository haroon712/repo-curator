"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type SearchPreviewItem = {
  id: number;
  full_name: string;
  stars: number;
  language: string | null;
};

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
  const [error, setError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [createdJobId, setCreatedJobId] = useState<string | null>(null);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewItems, setPreviewItems] = useState<SearchPreviewItem[]>([]);

  const parsedRepo = useMemo(() => parseRepoIdentifier(repoInput), [repoInput]);
  const isSingleRepoMode = Boolean(parsedRepo);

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
      const q = parsedRepo ? `repo:${parsedRepo}` : input;
      const response = await fetch(`/api/scrape/search?q=${encodeURIComponent(q)}&limit=5`, {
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
      setPreviewItems((payload.items ?? []) as SearchPreviewItem[]);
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

    const body: Record<string, unknown> = {
      branch: branch.trim() || undefined,
      output_format: outputFormat,
      shallow_clone: shallowClone
    };

    if (parsedRepo) {
      body.selection = [parsedRepo];
      body.max_repos = 1;
    } else {
      body.query = input;
      body.max_repos = maxRepos;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const retryAfter =
          typeof payload.retry_after_sec === "number"
            ? ` Retry after ${payload.retry_after_sec}s.`
            : "";
        const fieldErrors = payload.field_errors ? Object.values(payload.field_errors).join(" ") : null;
        setError((fieldErrors || payload.error || "Failed to create job.") + retryAfter);
        return;
      }

      const jobId = payload.job?.id as string | undefined;
      if (!jobId) {
        setError("Job created but no job id was returned.");
        return;
      }
      setCreatedJobId(jobId);
      router.push(`/jobs/${jobId}`);
      router.refresh();
    } catch {
      setError("Failed to create job.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="card p-6">
      <h2 className="text-xl font-semibold">Repository Input</h2>
      <form className="mt-4 grid gap-4" onSubmit={handleSubmit}>
        <label className="grid gap-2 text-sm">
          GitHub URL, owner/repo, or search query
          <input
            className="rounded-lg border bg-transparent px-3 py-2"
            placeholder="https://github.com/org/repo or react language:typescript"
            value={repoInput}
            onChange={(event) => setRepoInput(event.target.value)}
          />
        </label>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-sm">
            Branch
            <input
              className="rounded-lg border bg-transparent px-3 py-2"
              placeholder="main"
              value={branch}
              onChange={(event) => setBranch(event.target.value)}
            />
          </label>

          <label className="grid gap-2 text-sm">
            Output Format
            <select
              className="rounded-lg border bg-transparent px-3 py-2"
              value={outputFormat}
              onChange={(event) => setOutputFormat(event.target.value)}
            >
              <option>TXT</option>
              <option>JSONL</option>
            </select>
          </label>
        </div>

        {!isSingleRepoMode ? (
          <label className="grid gap-2 text-sm md:max-w-56">
            Max Repos
            <input
              className="rounded-lg border bg-transparent px-3 py-2"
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
            />
          </label>
        ) : null}

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={shallowClone}
            onChange={(event) => setShallowClone(event.target.checked)}
          />
          Shallow clone
        </label>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-soft"
            onClick={handlePreview}
            disabled={isPreviewing || isSubmitting}
          >
            {isPreviewing ? "Previewing..." : "Preview Matches"}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting || isPreviewing}
          >
            {isSubmitting ? "Starting..." : "Start Cloning and Extraction"}
          </button>
        </div>

        {parsedRepo ? (
          <p className="text-xs muted">Single repo mode: this will create one target for `{parsedRepo}`.</p>
        ) : (
          <p className="text-xs muted">Query mode: this will create up to {maxRepos} targets.</p>
        )}

        {previewError ? <p className="text-sm" style={{ color: "#f87171" }}>{previewError}</p> : null}
        {previewCount !== null ? (
          <div className="rounded-lg border p-3 text-sm">
            <p>Preview total: {previewCount}</p>
            {previewItems.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {previewItems.map((item) => (
                  <li key={item.id} className="muted">
                    {item.full_name} ({item.stars} stars{item.language ? `, ${item.language}` : ""})
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {error ? <p className="text-sm" style={{ color: "#f87171" }}>{error}</p> : null}
        {createdJobId ? <p className="text-sm" style={{ color: "#4ade80" }}>Job created: {createdJobId}</p> : null}
      </form>
    </section>
  );
}
