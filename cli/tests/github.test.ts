// The GitHub boundary with an injected fetch: wire JSON in, RepoMeta out.

import assert from "node:assert/strict";
import { test } from "node:test";
import { RateLimitedError, createGitHubClient } from "../src/github.ts";
import type { RepoSlug } from "../src/types.ts";

type Route = { status: number; body: unknown; headers?: Record<string, string> };

function fakeFetch(routes: Record<string, Route>) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: { ...(init?.headers as Record<string, string>) } });
    const route = routes[url.replace("https://api.github.com", "")] ?? { status: 404, body: { message: "Not Found" } };
    return new Response(JSON.stringify(route.body), { status: route.status, headers: route.headers ?? {} });
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const slug = (s: string) => s as RepoSlug;
const repoBody = (license: unknown) => ({ full_name: "Sindresorhus/Slugify", default_branch: "main", license });

test("repo metadata gives the canonical name, default branch and SPDX license", async () => {
  const { fetchImpl } = fakeFetch({ "/repos/sindresorhus/slugify": { status: 200, body: repoBody({ spdx_id: "MIT" }) } });
  const github = createGitHubClient({ token: null, userAgent: "test", fetch: fetchImpl });
  assert.deepEqual(await github.getRepo(slug("sindresorhus/slugify"), null), {
    fullName: "Sindresorhus/Slugify", defaultBranch: "main", license: { status: "spdx", spdx: "MIT" },
  });
});

test("no license is none, and NOASSERTION is unrecognized", async () => {
  const { fetchImpl } = fakeFetch({
    "/repos/a/none": { status: 200, body: repoBody(null) },
    "/repos/a/odd": { status: 200, body: repoBody({ spdx_id: "NOASSERTION" }) },
  });
  const github = createGitHubClient({ token: null, userAgent: "test", fetch: fetchImpl });
  assert.deepEqual((await github.getRepo(slug("a/none"), null)).license, { status: "none" });
  assert.deepEqual((await github.getRepo(slug("a/odd"), null)).license, { status: "unrecognized" });
});

test("an explicit ref takes its license from that ref", async () => {
  const { fetchImpl, calls } = fakeFetch({
    "/repos/a/b": { status: 200, body: { ...repoBody({ spdx_id: "MIT" }), full_name: "a/b" } },
    "/repos/a/b/license?ref=v1.0": { status: 200, body: { license: { spdx_id: "Apache-2.0" } } },
  });
  const github = createGitHubClient({ token: null, userAgent: "test", fetch: fetchImpl });
  assert.deepEqual((await github.getRepo(slug("a/b"), "v1.0")).license, { status: "spdx", spdx: "Apache-2.0" });
  assert.equal(calls.length, 2);
  assert.deepEqual((await github.getRepo(slug("a/b"), "old")).license, { status: "none" }, "a ref with no license file is none");
});

test("a missing repo fails with GitHub's message and status", async () => {
  const { fetchImpl } = fakeFetch({});
  const github = createGitHubClient({ token: null, userAgent: "test", fetch: fetchImpl });
  await assert.rejects(github.getRepo(slug("a/gone"), null), /Not Found \(HTTP 404\)/);
});

test("an exhausted rate limit fails fast for every later repo", async () => {
  const limited = { status: 403, body: { message: "API rate limit exceeded" }, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "4102444800" } };
  const { fetchImpl, calls } = fakeFetch({ "/repos/a/one": limited });
  const github = createGitHubClient({ token: null, userAgent: "test", fetch: fetchImpl });
  await assert.rejects(github.getRepo(slug("a/one"), null), RateLimitedError);
  await assert.rejects(github.getRepo(slug("a/two"), null), RateLimitedError);
  assert.equal(calls.length, 1);
});

test("the token travels only in the Authorization header", async () => {
  const token = ["gh", "p_", "t".repeat(36)].join("");
  const { fetchImpl, calls } = fakeFetch({ "/user": { status: 200, body: { login: "octocat" } } });
  const github = createGitHubClient({ token, userAgent: "test", fetch: fetchImpl });
  assert.deepEqual(await github.whoami(), { login: "octocat" });
  assert.equal(calls[0]!.headers.Authorization, `Bearer ${token}`);
  assert.ok(!calls[0]!.url.includes(token));
});
