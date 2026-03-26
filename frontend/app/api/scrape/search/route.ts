import { NextResponse } from "next/server";
import { clampNumber, decodeCursor, encodeCursor } from "@/lib/api";
import { cacheAside } from "@/lib/cache/cache-aside";
import { cacheKeys } from "@/lib/cache/keys";
import { buildGitHubSearchQuery, normalizeSearchFilters } from "@/lib/search-filters";
import { GitHubApiError, searchGitHubRepositories } from "@/lib/github";

export const runtime = "edge";

type CursorPayload = { page: number };

const DEFAULT_PER_PAGE = 30;
const MAX_PER_PAGE = 100;
const MAX_PAGE = 10;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const params = url.searchParams;

  const fieldErrors: Record<string, string> = {};

  const q = params.get("q")?.trim();
  if (!q) {
    fieldErrors.q = "q is required.";
  }

  const { filters, errors } = normalizeSearchFilters(Object.fromEntries(params.entries()));
  Object.assign(fieldErrors, errors);

  const limitRaw = params.get("limit");
  let perPage = DEFAULT_PER_PAGE;
  if (limitRaw !== null) {
    const parsed = Number.parseInt(limitRaw, 10);
    if (!Number.isInteger(parsed)) {
      fieldErrors.limit = "limit must be an integer.";
    } else {
      perPage = clampNumber(parsed, 1, MAX_PER_PAGE);
    }
  }

  let page = 1;
  const cursor = params.get("cursor");
  if (cursor) {
    const decoded = decodeCursor<CursorPayload>(cursor);
    if (!decoded || !Number.isInteger(decoded.page) || decoded.page < 1) {
      fieldErrors.cursor = "cursor is invalid.";
    } else {
      page = decoded.page;
    }
  }

  if (page > MAX_PAGE) {
    fieldErrors.cursor = "cursor exceeds the maximum searchable range.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return NextResponse.json(
      { error: "Invalid request parameters.", field_errors: fieldErrors },
      { status: 400 }
    );
  }

  const searchQuery = buildGitHubSearchQuery(q!, filters);
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_PAT;

  try {
    const payload = await cacheAside({
      key: cacheKeys.githubSearch(`${searchQuery}:page:${page}:perPage:${perPage}`),
      ttlSeconds: 60,
      loader: async () => {
        const result = await searchGitHubRepositories({
          query: searchQuery,
          page,
          perPage,
          token
        });

        const cappedTotal = Math.min(result.total_count, 1000);
        const maxPages = Math.max(1, Math.ceil(cappedTotal / perPage));
        const nextCursor = page < maxPages ? encodeCursor({ page: page + 1 }) : null;

        return {
          total_count: result.total_count,
          items: result.items.map((item) => ({
            id: item.id,
            full_name: item.full_name,
            html_url: item.html_url,
            description: item.description ?? null,
            stars: item.stargazers_count,
            language: item.language,
            topics: item.topics ?? [],
            pushed_at: item.pushed_at,
            archived: item.archived,
            fork: item.fork
          })),
          next_cursor: nextCursor,
          truncated: result.truncated,
          cap: result.truncated ? 1000 : undefined,
          rate_limit: result.rate_limit
        };
      }
    });

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=120"
      }
    });
  } catch (error) {
    if (error instanceof GitHubApiError) {
      const remaining = error.rate_limit?.remaining;
      const resetAt = error.rate_limit?.reset_at
        ? Date.parse(error.rate_limit.reset_at)
        : undefined;
      const retryAfterSec =
        remaining === 0 && resetAt ? Math.max(0, Math.ceil((resetAt - Date.now()) / 1000)) : undefined;

      if (error.status === 422) {
        return NextResponse.json(
          {
            error: "Invalid GitHub search query.",
            github_status: error.status,
            details: error.data,
            field_errors: { q: "GitHub rejected the search syntax." }
          },
          { status: 400 }
        );
      }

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

      if (error.status === 401) {
        return NextResponse.json(
          { error: "GitHub authentication failed.", github_status: error.status },
          { status: 502 }
        );
      }

      return NextResponse.json(
        {
          error: "GitHub API error.",
          github_status: error.status,
          rate_limit: error.rate_limit
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
  }
}
