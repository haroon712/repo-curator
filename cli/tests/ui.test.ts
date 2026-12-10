// `repocurator ui` over real HTTP, with real git against a file:// bare repo and a fake
// GitHub client. No network.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import type { Manifest } from "../src/dataset.ts";
import { createGit } from "../src/git.ts";
import type { GitHubClient } from "../src/github.ts";
import { PARAM_FLAGS, RULE_IDS, SWITCHABLE_RULE_IDS } from "../src/rules.ts";
import type { Log } from "../src/scrape.ts";
import { TOKEN_HEADER, startUiServer, type UiServer } from "../src/ui-server.ts";
import { CASES, EXPECTED_ORDER, MIT, TEST_TOOL, expectedOf } from "./fixture.ts";
import { bareFixtureRemote, fakeGitHub, type FixtureRemote } from "./git-remote.ts";

let root = "";
let fixture: FixtureRemote;
let server: UiServer;
/** Every GitHub lookup waits on this, so a test can hold a run active. */
let hold: Promise<void> = Promise.resolve();

before(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "repocurator-ui-"));
  fixture = await bareFixtureRemote(root);
  const github = fakeGitHub({ "acme/defects": MIT });
  const held: GitHubClient = {
    ...github,
    getRepo: async (slug, ref) => {
      await hold;
      return github.getRepo(slug, ref);
    },
  };
  const silent: Log = { info: () => {}, verbose: () => {}, error: () => {} };
  const git = createGit({ remoteBase: fixture.remoteBase, tmpRoot: root });
  server = await startUiServer({ github: held, git, tool: TEST_TOOL, log: silent, cwd: root }, 0);
});
after(async () => {
  await server.close();
  await fs.rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

function call(pathname: string, init: { method?: string; body?: unknown; token?: string | null } = {}): Promise<Response> {
  const token = init.token === undefined ? server.token : init.token;
  return fetch(`http://127.0.0.1:${server.port}${pathname}`, {
    method: init.method ?? "GET",
    headers: { "content-type": "application/json", ...(token === null ? {} : { [TOKEN_HEADER]: token }) },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
}

const RUN = { repos: "acme/defects", format: "jsonl", shardSize: "256KiB", license: "", disable: [], params: {} };

async function startRun(body: object): Promise<string> {
  const response = await call("/api/runs", { method: "POST", body: { ...RUN, ...body } });
  const payload = (await response.json()) as { id: string; errors?: string[] };
  assert.equal(response.status, 202, JSON.stringify(payload));
  return payload.id;
}

interface StreamEvent {
  readonly type: string;
  readonly data: any;
}

/** The whole event stream of a run. The server ends it after the terminal event. */
async function events(id: string): Promise<StreamEvent[]> {
  const response = await call(`/api/runs/${id}/events`);
  assert.equal(response.headers.get("content-type"), "text/event-stream; charset=utf-8");
  return (await response.text())
    .split("\n\n")
    .filter(Boolean)
    .map((block) => {
      const match = /^event: (\w+)\ndata: (.*)$/s.exec(block);
      assert.ok(match, block);
      return { type: match[1]!, data: JSON.parse(match[2]!) };
    });
}

function rawStatus(pathname: string, headers: Record<string, string>): Promise<number> {
  return new Promise((resolve, reject) => {
    const request = http.request({ host: "127.0.0.1", port: server.port, path: pathname, headers }, (response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    });
    request.on("error", reject);
    request.end();
  });
}

/** file name -> sha256 of its bytes, dotfiles included. */
async function digestDir(dir: string): Promise<Record<string, string>> {
  const names = (await fs.readdir(dir)).sort();
  return Object.fromEntries(
    await Promise.all(names.map(async (name) => [name, createHash("sha256").update(await fs.readFile(path.join(dir, name))).digest("hex")] as const)),
  );
}

test("the page and every API route refuse a request without the session token", async () => {
  assert.equal((await call("/", { token: null })).status, 401);
  assert.equal((await call("/?token=wrong", { token: null })).status, 401);
  assert.equal((await call("/api/config", { token: null })).status, 401);
  assert.equal((await call("/api/config", { token: "wrong" })).status, 401);
  assert.equal((await call("/api/runs", { method: "POST", body: { ...RUN, mode: "preview" }, token: null })).status, 401);

  const page = await call(`/?token=${server.token}`, { token: null });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("access-control-allow-origin"), null, "no CORS headers");
  assert.match(page.headers.get("content-security-policy") ?? "", /script-src 'sha256-/);
  assert.doesNotMatch(await page.text(), /(?:src|href)\s*=\s*["']?https?:|url\(\s*["']?https?:|@import/, "the page loads nothing from the network");
});

test("the favicon is served without the token, and the page links it under its CSP", async () => {
  const icon = await call("/favicon.svg", { token: null });
  assert.equal(icon.status, 200);
  assert.match(icon.headers.get("content-type") ?? "", /^image\/svg\+xml/);
  assert.match(await icon.text(), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.equal(await rawStatus("/favicon.svg", { host: `evil.example:${server.port}` }), 403, "the Host check still applies");

  const page = await call(`/?token=${server.token}`, { token: null });
  assert.match(await page.text(), /<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg">/);
  assert.match(page.headers.get("content-security-policy") ?? "", /img-src 'self'/);
});

test("a request naming any other Host gets 403, so DNS rebinding cannot reach the API", async () => {
  const token = { [TOKEN_HEADER]: server.token };
  assert.equal(await rawStatus("/api/config", { ...token, host: `evil.example:${server.port}` }), 403);
  assert.equal(await rawStatus(`/?token=${server.token}`, { host: `evil.example:${server.port}` }), 403);
  assert.equal(await rawStatus("/api/config", { ...token, host: `localhost:${server.port}` }), 200);
});

test("/api/config describes every rule and parameter the page builds its form from", async () => {
  const config = (await (await call("/api/config")).json()) as any;
  assert.deepEqual(config.rules.map((r: any) => r.id), RULE_IDS);
  assert.deepEqual(config.rules.filter((r: any) => r.switchable).map((r: any) => r.id), SWITCHABLE_RULE_IDS);
  assert.deepEqual(
    config.rules.flatMap((r: any) => r.params.map((p: any) => [r.id, p.flag, p.kind, p.default])),
    [
      ["data-file", "--max-data-file-bytes", "bytes", "32KiB"],
      ["max-file-bytes", "--max-file-bytes", "bytes", "1MiB"],
      ["max-line-length", "--max-line-length", "int", "1000"],
      ["avg-line-length", "--max-avg-line-length", "int", "100"],
      ["min-alnum-share", "--min-alnum-share", "ratio", "0.25"],
      ["encoded-blob", "--max-encoded-run", "int", "256"],
      ["repeated-lines", "--max-repeated-line-share", "ratio", "0.75"],
      ["literal-lines", "--max-literal-line-share", "ratio", "0.8"],
      ["near-duplicate", "--near-duplicate-threshold", "ratio", "0.85"],
    ],
  );
  assert.equal(config.rules.flatMap((r: any) => r.params).length, PARAM_FLAGS.length);
  assert.deepEqual(config.formats, ["jsonl", "txt"]);
  assert.deepEqual(config.defaults, { output: "./dataset", format: "jsonl", shardSize: "256MiB" });
  assert.deepEqual(config.auth, { configured: true, valid: true, login: "fixture", error: null, rateLimit: null });
});

test("a preview reports exactly what a scrape keeps and skips, and writes nothing", async () => {
  const before = await fs.readdir(root);
  const id = await startRun({ mode: "preview", output: "preview-out" });
  const stream = await events(id);
  const done = stream.at(-1)!;
  assert.equal(done.type, "done");
  assert.deepEqual(stream.filter((e) => e.type === "progress" && e.data.kind !== "skip").map((e) => e.data.kind), ["repo-start", "repo-done"]);

  const [repo] = done.data.repos;
  assert.equal(repo.result.status, "ok");
  assert.equal(repo.result.commit_sha, fixture.head);
  const outcomes = Object.fromEntries([...repo.kept.map((f: any) => [f.path, "kept"]), ...repo.skipped.map((s: any) => [s.path, s.rule])]);
  assert.deepEqual(outcomes, expectedOf(CASES, { gitOnly: true }));
  assert.deepEqual(repo.kept.map((f: any) => f.path), EXPECTED_ORDER);
  assert.equal(repo.kept.find((f: any) => f.path === "bom.txt").snippet, "hello from a file with a byte order mark\n");
  assert.equal(done.data.totals.records, EXPECTED_ORDER.length);
  assert.deepEqual(done.data.advisories, [], "an MIT repo raises no license advisory");

  assert.deepEqual(await fs.readdir(root), before, "no output directory, no clone left behind");
});

test("a scrape writes the dataset into the output directory and reports its files", async () => {
  const id = await startRun({ mode: "scrape", output: "scrape-out" });
  const stream = await events(id);
  const done = stream.at(-1)!;
  assert.equal(done.type, "done");
  assert.equal(done.data.dir, path.join(root, "scrape-out"), "a relative output resolves against the server's directory");

  const manifest = JSON.parse(await fs.readFile(path.join(root, "scrape-out", "manifest.json"), "utf8")) as Manifest;
  assert.deepEqual(done.data.output, manifest.output);
  assert.deepEqual(done.data.repos, manifest.repos);
  assert.equal(manifest.totals.records, EXPECTED_ORDER.length);
  assert.deepEqual(await events(id), stream, "a finished run's stream replays in full");
});

test("invalid input gets 400 with every error at once and starts no run", async () => {
  const response = await call("/api/runs", {
    method: "POST",
    body: { ...RUN, mode: "scrape", repos: "acme/defects\nnot a repo # typo\n", shardSize: "huge", disable: ["binary"], params: { maxLineLength: "0" } },
  });
  assert.equal(response.status, 400);
  const { errors } = (await response.json()) as { errors: string[] };
  assert.match(errors.find((e) => e.startsWith("repos:")) ?? "", /^repos:2: /, "repos errors carry their line number");
  assert.deepEqual(errors.map((e) => e.split(":")[0]).sort(), ["--disable", "--max-line-length", "--shard-size", "repos"]);

  const badMode = await call("/api/runs", { method: "POST", body: { ...RUN, mode: "delete" } });
  assert.equal(badMode.status, 400);
  assert.deepEqual(((await badMode.json()) as { errors: string[] }).errors, ['mode: expected "preview" or "scrape"']);
});

test("a second run while one is active gets 409, and cancel leaves the previous dataset untouched", async () => {
  await events(await startRun({ mode: "scrape", output: "cancel-out" }));
  const dir = path.join(root, "cancel-out");
  const previous = await digestDir(dir);

  let release = () => {};
  hold = new Promise((resolve) => (release = resolve));
  try {
    // txt, so a run that ignored the cancel would change every file name.
    const id = await startRun({ mode: "scrape", output: "cancel-out", format: "txt" });
    const second = await call("/api/runs", { method: "POST", body: { ...RUN, mode: "preview" } });
    assert.equal(second.status, 409);
    assert.equal(((await second.json()) as { id: string }).id, id, "the 409 names the active run");

    assert.equal((await call(`/api/runs/${id}/cancel`, { method: "POST" })).status, 202);
    release();
    const stream = await events(id);
    assert.equal(stream.at(-1)!.type, "cancelled");
  } finally {
    release();
    hold = Promise.resolve();
  }
  assert.deepEqual(await digestDir(dir), previous, "same files, same bytes, no lock or staging left");
  assert.equal((await call("/api/runs", { method: "POST", body: { ...RUN, mode: "preview" } })).status, 202, "a new run may start");
});
