import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { cacheAside } from "@/lib/cache/cache-aside";
import { cacheKeys } from "@/lib/cache/keys";
import { getJobsCacheVersion, invalidateJobsCache } from "@/lib/cache/jobs-cache";
import { createClient } from "@/utils/supabase/server";
import { clampNumber, decodeCursor, encodeCursor, parseOptionalBoolean, parseOptionalInt } from "@/lib/api";
import { buildGitHubSearchQuery, normalizeSearchFilters } from "@/lib/search-filters";
import { GitHubApiError, searchGitHubRepositories, type GitHubRateLimit } from "@/lib/github";
import { startJobRunner } from "@/lib/job-runner";

export const runtime = "nodejs";

const DEFAULT_MAX_REPOS = 50;
const MAX_REPOS_CAP = 1000;
const MAX_PER_PAGE = 100;
const MAX_SEARCH_PAGES = 10;
const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;
const MAX_CONCURRENT_JOBS = 3;
const STALE_AFTER_MS = 15 * 60 * 1000;

const RUNNING_STATUSES = new Set(["QUEUED", "CLONING", "EXTRACTING"]);
const ALLOWED_STATUSES = new Set([
  "QUEUED",
  "CLONING",
  "EXTRACTING",
  "COMPLETED",
  "FAILED",
  "CANCELED"
]);

type CursorPayload = { offset: number };

type JobRequest = {
  query?: string;
  filters?: Record<string, unknown>;
  max_repos?: number;
  selection?: string[];
  idempotency_key?: string;
  dry_run?: boolean;
  branch?: string;
  output_format?: string;
  shallow_clone?: boolean;
};

function hashConfig(config: Record<string, unknown>) {
  const stable = stableStringify(config);
  return createHash("sha256").update(stable).digest("hex");
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b)
    );
    const serialized = entries.map(
      ([key, val]) => `${JSON.stringify(key)}:${stableStringify(val)}`
    );
    return `{${serialized.join(",")}}`;
  }
  return JSON.stringify(value);
}

function normalizeSelection(selection: unknown) {
  if (selection === undefined) return { selection: undefined, error: undefined };
  if (!Array.isArray(selection)) {
    return { selection: undefined, error: "selection must be an array of repo names." };
  }
  const cleaned = Array.from(
    new Set(
      selection
        .filter((value) => typeof value === "string")
        .map((value) => value.trim())
        .filter(Boolean)
    )
  );
  if (cleaned.length === 0) {
    return { selection: undefined, error: "selection cannot be empty." };
  }
  const invalid = cleaned.find((repo) => !/^[^/\s]+\/[^/\s]+$/.test(repo));
  if (invalid) {
    return { selection: undefined, error: `selection contains invalid repo name: ${invalid}` };
  }
  return { selection: cleaned, error: undefined };
}

type ResolvedTargets = {
  source: "selection" | "search";
  repos: string[];
  summary:
    | {
        source: "selection";
        count: number;
        sample: string[];
      }
    | {
        source: "search";
        total_count: number;
        candidate_count: number;
        planned_count: number;
        sample: string[];
        truncated: boolean;
        rate_limit: GitHubRateLimit;
      };
  rate_limit?: GitHubRateLimit;
};

async function resolveTargetsFromSearch(options: {
  query: string;
  maxRepos: number;
  token?: string;
}): Promise<ResolvedTargets> {
  const repos: string[] = [];
  const seen = new Set<string>();
  let page = 1;
  let totalCount = 0;
  let truncated = false;
  let rateLimit: GitHubRateLimit | undefined;

  while (repos.length < options.maxRepos && page <= MAX_SEARCH_PAGES) {
    const perPage = Math.min(MAX_PER_PAGE, options.maxRepos - repos.length);
    const result = await searchGitHubRepositories({
      query: options.query,
      page,
      perPage,
      token: options.token
    });

    totalCount = result.total_count;
    truncated = result.truncated;
    rateLimit = result.rate_limit;

    for (const item of result.items) {
      if (!seen.has(item.full_name)) {
        seen.add(item.full_name);
        repos.push(item.full_name);
      }
      if (repos.length >= options.maxRepos) break;
    }

    if (result.items.length < perPage) break;
    page += 1;
  }

  const candidateCount = Math.min(totalCount, 1000);
  const plannedCount = Math.min(options.maxRepos, repos.length, candidateCount);

  return {
    source: "search",
    repos: repos.slice(0, plannedCount),
    summary: {
      source: "search",
      total_count: totalCount,
      candidate_count: candidateCount,
      planned_count: plannedCount,
      sample: repos.slice(0, 5),
      truncated,
      rate_limit: rateLimit ?? {}
    },
    rate_limit: rateLimit
  };
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as JobRequest | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const fieldErrors: Record<string, string> = {};

  const query = typeof body.query === "string" ? body.query.trim() : "";
  const { filters, errors } = normalizeSearchFilters(body.filters ?? {});
  Object.assign(fieldErrors, errors);

  const { selection, error: selectionError } = normalizeSelection(body.selection);
  if (selectionError) fieldErrors.selection = selectionError;

  let maxRepos = DEFAULT_MAX_REPOS;
  if (body.max_repos !== undefined) {
    const parsed = parseOptionalInt(body.max_repos);
    if (parsed === undefined) {
      fieldErrors.max_repos = "max_repos must be an integer.";
    } else if (parsed <= 0) {
      fieldErrors.max_repos = "max_repos must be greater than 0.";
    } else if (parsed > MAX_REPOS_CAP) {
      fieldErrors.max_repos = `max_repos must be less than or equal to ${MAX_REPOS_CAP}.`;
    } else {
      maxRepos = parsed;
    }
  }

  let dryRun = false;
  if (body.dry_run !== undefined) {
    const parsed = parseOptionalBoolean(body.dry_run);
    if (parsed === undefined) {
      fieldErrors.dry_run = "dry_run must be a boolean.";
    } else {
      dryRun = parsed;
    }
  }

  let shallowClone = true;
  if (body.shallow_clone !== undefined) {
    const parsed = parseOptionalBoolean(body.shallow_clone);
    if (parsed === undefined) {
      fieldErrors.shallow_clone = "shallow_clone must be a boolean.";
    } else {
      shallowClone = parsed;
    }
  }

  let branch: string | undefined;
  if (body.branch !== undefined) {
    if (typeof body.branch !== "string") {
      fieldErrors.branch = "branch must be a string.";
    } else if (body.branch.trim() !== "") {
      branch = body.branch.trim();
    }
  }

  const outputFormat = typeof body.output_format === "string" ? body.output_format.trim().toUpperCase() : "TXT";
  if (!["TXT", "JSONL", "PARQUET"].includes(outputFormat)) {
    fieldErrors.output_format = "output_format must be TXT, JSONL, or PARQUET.";
  }

  let idempotencyKey: string | undefined;
  if (body.idempotency_key !== undefined) {
    if (typeof body.idempotency_key !== "string" || body.idempotency_key.trim() === "") {
      fieldErrors.idempotency_key = "idempotency_key must be a non-empty string.";
    } else if (body.idempotency_key.length > 128) {
      fieldErrors.idempotency_key = "idempotency_key must be 128 characters or fewer.";
    } else {
      idempotencyKey = body.idempotency_key.trim();
    }
  }

  if (!selection && query === "") {
    fieldErrors.query = "query is required when selection is not provided.";
  }
  if (selection && selection.length > maxRepos) {
    fieldErrors.selection = "selection exceeds max_repos. Increase max_repos or reduce selection.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return NextResponse.json(
      { error: "Invalid request parameters.", field_errors: fieldErrors },
      { status: 400 }
    );
  }

  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!dryRun && !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is required to run background jobs." },
      { status: 500 }
    );
  }

  if (idempotencyKey) {
    const since = new Date(Date.now() - IDEMPOTENCY_TTL_MS).toISOString();
    const { data: existing, error } = await supabase
      .from("jobs")
      .select("*")
      .eq("owner_id", user.id)
      .eq("idempotency_key", idempotencyKey)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error && !error.message.includes("does not exist")) {
      return NextResponse.json({ error: "Failed to check idempotency." }, { status: 500 });
    }
    if (existing) {
      if (existing.status === "QUEUED") startJobRunner(existing.id);
      return NextResponse.json({ job: existing, accepted_at: existing.created_at }, { status: 200 });
    }
  }

  const config = {
    query: query || undefined,
    filters,
    selection,
    max_repos: maxRepos,
    branch,
    output_format: outputFormat,
    shallow_clone: shallowClone
  };
  const configHash = hashConfig(config);

  const { data: runningMatch, error: duplicateError } = await supabase
    .from("jobs")
    .select("*")
    .eq("owner_id", user.id)
    .eq("config_hash", configHash)
    .in("status", Array.from(RUNNING_STATUSES))
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (duplicateError && !duplicateError.message.includes("does not exist")) {
    return NextResponse.json({ error: "Failed to check duplicate jobs." }, { status: 500 });
  }
  if (runningMatch) {
    if (runningMatch.status === "QUEUED") startJobRunner(runningMatch.id);
    return NextResponse.json(
      { job: runningMatch, reason: "duplicate_job", accepted_at: runningMatch.created_at },
      { status: 200 }
    );
  }

  const { count: runningCount, error: countError } = await supabase
    .from("jobs")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", user.id)
    .in("status", Array.from(RUNNING_STATUSES));

  if (countError && !countError.message.includes("does not exist")) {
    return NextResponse.json({ error: "Failed to check queue limits." }, { status: 500 });
  }
  if (runningCount !== null && runningCount >= MAX_CONCURRENT_JOBS) {
    return NextResponse.json(
      {
        error: "Concurrency limit reached.",
        retry_after_sec: 60,
        queue_length: runningCount
      },
      { status: 429 }
    );
  }

  let resolvedTargets: ResolvedTargets;
  if (selection) {
    const repos = selection.slice(0, maxRepos);
    resolvedTargets = {
      source: "selection",
      repos,
      summary: {
        source: "selection",
        count: repos.length,
        sample: repos.slice(0, 5)
      }
    };
  } else {
    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_PAT;
    const searchQuery = buildGitHubSearchQuery(query, filters);
    try {
      resolvedTargets = await resolveTargetsFromSearch({
        query: searchQuery,
        maxRepos,
        token
      });
      if (resolvedTargets.repos.length === 0) {
        return NextResponse.json(
          {
            error: "No matching repositories.",
            reason: "no_targets",
            suggestion: "Broaden your filters or query."
          },
          { status: 409 }
        );
      }
    } catch (error) {
      if (error instanceof GitHubApiError) {
        const remaining = error.rate_limit?.remaining;
        const resetAt = error.rate_limit?.reset_at ? Date.parse(error.rate_limit.reset_at) : undefined;
        const retryAfterSec =
          remaining === 0 && resetAt ? Math.max(0, Math.ceil((resetAt - Date.now()) / 1000)) : undefined;

        if (error.status === 403 && remaining === 0) {
          return NextResponse.json(
            {
              error: "GitHub rate limit exceeded.",
              retry_after_sec: retryAfterSec,
              rate_limit: error.rate_limit
            },
            { status: 429 }
          );
        }
        if (error.status === 422) {
          return NextResponse.json(
            {
              error: "Invalid GitHub search query.",
              github_status: error.status,
              details: error.data
            },
            { status: 400 }
          );
        }
        return NextResponse.json(
          { error: "GitHub API error.", github_status: error.status, rate_limit: error.rate_limit },
          { status: 502 }
        );
      }
      return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
    }
  }

  if (dryRun) {
    return NextResponse.json({
      dry_run: true,
      plan: {
        config,
        targets: resolvedTargets.summary,
        resolved_targets: resolvedTargets.repos.slice(0, 20)
      },
      rate_limit: resolvedTargets.rate_limit
    });
  }

  const insertPayload = {
    owner_id: user.id,
    status: "QUEUED",
    config,
    config_hash: configHash,
    idempotency_key: idempotencyKey ?? null,
    targets: resolvedTargets.summary,
    target_count: resolvedTargets.repos.length,
    progress: 0,
    current_step: "queued",
    last_heartbeat_at: new Date().toISOString()
  };

  const { data: job, error: insertError } = await supabase
    .from("jobs")
    .insert(insertPayload)
    .select("*")
    .single();

  if (insertError) {
    if (insertError.message.includes("does not exist")) {
      return NextResponse.json(
        { error: "Jobs table not configured. Create the jobs table in Supabase." },
        { status: 501 }
      );
    }
    if (insertError.message.toLowerCase().includes("duplicate")) {
      return NextResponse.json({ error: "Duplicate job request." }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to create job." }, { status: 500 });
  }

  const targetRows = resolvedTargets.repos.map((repo, index) => ({
    job_id: job.id,
    repo_full_name: repo,
    position: index + 1,
    status: "PENDING"
  }));

  const { error: targetInsertError } = await supabase.from("job_targets").insert(targetRows);
  if (targetInsertError) {
    await supabase.from("jobs").delete().eq("id", job.id);
    if (targetInsertError.message.includes("does not exist")) {
      return NextResponse.json(
        { error: "Job targets table not configured. Create the job_targets table in Supabase." },
        { status: 501 }
      );
    }
    return NextResponse.json({ error: "Failed to create job targets." }, { status: 500 });
  }

  startJobRunner(job.id);
  await invalidateJobsCache(user.id);

  return NextResponse.json(
    {
      job,
      accepted_at: job.created_at ?? new Date().toISOString(),
      targets: resolvedTargets.summary,
      rate_limit: resolvedTargets.rate_limit
    },
    { status: 201 }
  );
}

export async function GET(request: Request) {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const url = new URL(request.url);
  const params = url.searchParams;
  const fieldErrors: Record<string, string> = {};

  const statusParams = params.getAll("status");
  const statuses = statusParams
    .flatMap((value) => value.split(","))
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);

  const invalidStatus = statuses.find((status) => !ALLOWED_STATUSES.has(status));
  if (invalidStatus) {
    fieldErrors.status = `Unknown status: ${invalidStatus}`;
  }

  const ownerId = params.get("owner_id")?.trim() || user.id;
  if (ownerId !== user.id) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  let limit = 25;
  const limitRaw = params.get("limit");
  if (limitRaw !== null) {
    const parsed = Number.parseInt(limitRaw, 10);
    if (!Number.isInteger(parsed)) {
      fieldErrors.limit = "limit must be an integer.";
    } else {
      limit = clampNumber(parsed, 1, 100);
    }
  }

  let offset = 0;
  const cursor = params.get("cursor");
  if (cursor) {
    const decoded = decodeCursor<CursorPayload>(cursor);
    if (!decoded || !Number.isInteger(decoded.offset) || decoded.offset < 0) {
      fieldErrors.cursor = "cursor is invalid.";
    } else {
      offset = decoded.offset;
    }
  }

  const sortField = params.get("sort")?.trim() || "created_at";
  const direction = params.get("direction")?.trim().toLowerCase() || "desc";

  if (!["created_at", "started_at", "completed_at"].includes(sortField)) {
    fieldErrors.sort = "sort must be one of created_at, started_at, completed_at.";
  }
  if (!["asc", "desc"].includes(direction)) {
    fieldErrors.direction = "direction must be asc or desc.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return NextResponse.json(
      { error: "Invalid request parameters.", field_errors: fieldErrors },
      { status: 400 }
    );
  }

  const cacheVersion = await getJobsCacheVersion(ownerId);
  const fingerprint = [
    statuses.join(",") || "all",
    String(limit),
    String(offset),
    sortField,
    direction,
    `v${cacheVersion}`
  ].join(":");

  try {
    const payload = await cacheAside({
      key: cacheKeys.jobsList(ownerId, fingerprint),
      ttlSeconds: 20,
      loader: async () => {
        let query = supabase
          .from("jobs")
          .select(
            "id,status,progress,created_at,started_at,completed_at,target_count,current_repo,error,last_heartbeat_at"
          )
          .eq("owner_id", ownerId);

        if (statuses.length > 0) {
          query = query.in("status", statuses);
        }

        query = query
          .order(sortField, { ascending: direction === "asc" })
          .range(offset, offset + limit - 1);

        const { data, error } = await query;
        if (error) {
          if (error.message.includes("does not exist")) {
            throw new Error("JOBS_TABLE_MISSING");
          }
          throw new Error("JOBS_FETCH_FAILED");
        }

        const now = Date.now();
        const items = (data ?? []).map((job: Record<string, unknown>) => {
          const summary: Record<string, unknown> = { ...job };
          const lastHeartbeat =
            typeof job.last_heartbeat_at === "string" ? job.last_heartbeat_at : undefined;

          if (lastHeartbeat && typeof job.status === "string" && RUNNING_STATUSES.has(job.status)) {
            const last = Date.parse(lastHeartbeat);
            if (!Number.isNaN(last)) {
              summary.last_heartbeat_at = lastHeartbeat;
              summary.stale = now - last > STALE_AFTER_MS;
            }
          }

          return summary;
        });

        return {
          items,
          next_cursor: items.length === limit ? encodeCursor({ offset: offset + limit }) : null
        };
      }
    });

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "private, max-age=0, s-maxage=20, stale-while-revalidate=40"
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === "JOBS_TABLE_MISSING") {
      return NextResponse.json(
        { error: "Jobs table not configured. Create the jobs table in Supabase." },
        { status: 501 }
      );
    }
    return NextResponse.json({ error: "Failed to fetch jobs." }, { status: 500 });
  }
}
