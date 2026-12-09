// GitHub REST. Wire JSON is parsed here into RepoMeta and never leaves this file.

import type { LicenseInfo, RepoMeta } from "./curate.ts";
import { parseRepoRef, type RepoSlug, type SpdxId } from "./types.ts";

export interface RateLimit {
  readonly remaining: number;
  readonly limit: number;
  readonly resetAt: Date;
}

export interface GitHubClient {
  readonly authenticated: boolean;
  /**
   * `GET /repos/{owner}/{repo}`, which follows renames and gives the canonical name.
   * With a ref, the license comes from `GET /repos/{owner}/{repo}/license?ref=` instead,
   * so the recorded license is the one in the tree being scraped.
   */
  getRepo(slug: RepoSlug, ref: string | null): Promise<RepoMeta>;
  /** `GET /rate_limit`, which does not count against the limit. Null when unavailable. */
  rateLimit(): Promise<RateLimit | null>;
  /** `GET /user`. Null without a token; throws when the token is rejected. */
  whoami(): Promise<{ readonly login: string } | null>;
}

export class RateLimitedError extends Error {
  readonly resetAt: Date;
  constructor(resetAt: Date) {
    super(`GitHub API rate limit exhausted until ${resetAt.toISOString()}; set GITHUB_TOKEN for 5000 requests per hour`);
    this.resetAt = resetAt;
  }
}

export interface GitHubOptions {
  /** Optional. Sent only in the Authorization header, never in a URL. */
  readonly token: string | null;
  readonly userAgent: string;
  readonly baseUrl?: string;
  readonly fetch?: typeof fetch;
}

interface Reply {
  readonly status: number;
  readonly body: unknown;
}

export function createGitHubClient(options: GitHubOptions): GitHubClient {
  const baseUrl = options.baseUrl ?? "https://api.github.com";
  const fetchImpl = options.fetch ?? fetch;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": options.userAgent,
    ...(options.token === null ? {} : { Authorization: `Bearer ${options.token}` }),
  };
  // Once the limit is exhausted, later repos fail fast with the same error instead of
  // spending a request each, so a long batch without a token fails its tail quickly.
  let exhausted: RateLimitedError | null = null;

  async function get(pathname: string): Promise<Reply> {
    if (exhausted !== null && exhausted.resetAt.getTime() > Date.now()) throw exhausted;
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${pathname}`, { headers });
    } catch (error) {
      const cause = error instanceof Error && error.cause instanceof Error ? `: ${error.cause.message}` : "";
      throw new Error(`GitHub API request failed${cause}`);
    }
    if ((response.status === 403 || response.status === 429) && response.headers.get("x-ratelimit-remaining") === "0") {
      exhausted = new RateLimitedError(new Date(Number(response.headers.get("x-ratelimit-reset")) * 1000));
      throw exhausted;
    }
    return { status: response.status, body: await response.json().catch(() => null) };
  }

  return {
    authenticated: options.token !== null,

    async getRepo(slug, ref) {
      const repo = await get(`/repos/${slug}`);
      if (repo.status !== 200) throw httpError(repo);
      const fullName = parseRepoRef(stringField(repo.body, "full_name"));
      const defaultBranch = stringField(repo.body, "default_branch");
      if (!fullName.ok || fullName.value.ref !== null) throw new Error(`GitHub API: unexpected full_name for ${slug}`);
      let license = parseLicense(field(repo.body, "license"));
      if (ref !== null) {
        const atRef = await get(`/repos/${fullName.value.slug}/license?ref=${encodeURIComponent(ref)}`);
        if (atRef.status === 404) license = { status: "none" };
        else if (atRef.status === 200) license = parseLicense(field(atRef.body, "license"));
        else throw httpError(atRef);
      }
      return { fullName: fullName.value.slug, defaultBranch, license };
    },

    async rateLimit() {
      try {
        const response = await fetchImpl(`${baseUrl}/rate_limit`, { headers });
        const rate = field(await response.json(), "rate");
        const limit = field(rate, "limit");
        const remaining = field(rate, "remaining");
        const reset = field(rate, "reset");
        if (typeof limit !== "number" || typeof remaining !== "number" || typeof reset !== "number") return null;
        return { limit, remaining, resetAt: new Date(reset * 1000) };
      } catch {
        return null;
      }
    },

    async whoami() {
      if (options.token === null) return null;
      const user = await get("/user");
      if (user.status !== 200) throw httpError(user);
      return { login: stringField(user.body, "login") };
    },
  };
}

/** null: no license file. NOASSERTION or a missing spdx_id: a license GitHub could not classify. */
function parseLicense(wire: unknown): LicenseInfo {
  if (wire === null || wire === undefined) return { status: "none" };
  const spdx = field(wire, "spdx_id");
  return typeof spdx === "string" && spdx !== "" && spdx !== "NOASSERTION"
    ? { status: "spdx", spdx: spdx as SpdxId }
    : { status: "unrecognized" };
}

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}

function stringField(value: unknown, key: string): string {
  const found = field(value, key);
  if (typeof found !== "string") throw new Error(`GitHub API: response has no "${key}"`);
  return found;
}

function httpError(reply: Reply): Error {
  const message = field(reply.body, "message");
  const hint = reply.status === 401 ? "; GITHUB_TOKEN was rejected, so fix it or unset it to run unauthenticated" : "";
  return new Error(`GitHub API: ${typeof message === "string" ? message : "request failed"} (HTTP ${reply.status})${hint}`);
}
