export type GitHubRateLimit = {
  limit?: number;
  remaining?: number;
  used?: number;
  reset_at?: string;
};

export type GitHubRepoSummary = {
  id: number;
  full_name: string;
  html_url: string;
  description?: string | null;
  stargazers_count: number;
  language: string | null;
  topics?: string[];
  pushed_at: string;
  archived: boolean;
  fork: boolean;
};

export class GitHubApiError extends Error {
  status: number;
  rate_limit?: GitHubRateLimit;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown, rateLimit?: GitHubRateLimit) {
    super(message);
    this.status = status;
    this.data = data;
    this.rate_limit = rateLimit;
  }
}

async function delay(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  url: URL,
  options: RequestInit,
  attempts: number
): Promise<Response> {
  let lastError: unknown = undefined;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, options);

      if (response.ok) {
        return response;
      }

      const retryAfter = response.headers.get("retry-after");
      const retryAfterMs = retryAfter ? Number.parseInt(retryAfter, 10) * 1000 : null;
      const shouldRetry =
        response.status === 429 ||
        response.status === 502 ||
        response.status === 503 ||
        response.status === 504;

      if (!shouldRetry || attempt === attempts) {
        return response;
      }

      const backoffMs = retryAfterMs && Number.isFinite(retryAfterMs)
        ? retryAfterMs
        : 300 * attempt * attempt;
      await delay(backoffMs);
      continue;
    } catch (error) {
      lastError = error;
      if (attempt === attempts) break;
      await delay(300 * attempt * attempt);
    }
  }

  throw lastError ?? new Error("GitHub request failed.");
}

function parseRateLimit(headers: Headers): GitHubRateLimit {
  const toNumber = (value: string | null) => {
    if (!value) return undefined;
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : undefined;
  };

  const limit = toNumber(headers.get("x-ratelimit-limit"));
  const remaining = toNumber(headers.get("x-ratelimit-remaining"));
  const used = toNumber(headers.get("x-ratelimit-used"));
  const reset = toNumber(headers.get("x-ratelimit-reset"));

  return {
    limit,
    remaining,
    used,
    reset_at: reset ? new Date(reset * 1000).toISOString() : undefined
  };
}

export async function searchGitHubRepositories(options: {
  query: string;
  page: number;
  perPage: number;
  token?: string;
}) {
  const url = new URL("https://api.github.com/search/repositories");
  url.searchParams.set("q", options.query);
  url.searchParams.set("per_page", options.perPage.toString());
  url.searchParams.set("page", options.page.toString());

  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "RepoCurator",
    "X-GitHub-Api-Version": "2022-11-28"
  };

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const response = await fetchWithRetry(url, { headers }, 3);
  const rateLimit = parseRateLimit(response.headers);

  if (!response.ok) {
    let data: unknown = undefined;
    try {
      data = await response.json();
    } catch {
      data = undefined;
    }
    throw new GitHubApiError("GitHub API error", response.status, data, rateLimit);
  }

  const payload = (await response.json()) as {
    total_count?: number;
    items?: GitHubRepoSummary[];
  };

  const totalCount = payload.total_count ?? 0;
  const items = payload.items ?? [];

  return {
    total_count: totalCount,
    items,
    rate_limit: rateLimit,
    truncated: totalCount > 1000
  };
}
