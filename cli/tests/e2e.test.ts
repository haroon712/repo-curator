// The real `scrape` command with real git and the real shard sink, but no network:
// GitHub is a fake client and git clones a local bare repo over file://.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import type { DatasetRecord, Manifest, SkipEntry } from "../src/dataset.ts";
import { createGit } from "../src/git.ts";
import { planFromFlags, scrape, type Log, type ScrapeFlags } from "../src/scrape.ts";
import { CASES, EXPECTED_ORDER, MIT, TEST_TOOL, expectedOf } from "./fixture.ts";
import { bareFixtureRemote, fakeGitHub, type FixtureRemote } from "./git-remote.ts";

let root = "";
let fixture: FixtureRemote;

before(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "repocurator-e2e-"));
  fixture = await bareFixtureRemote(root);
});
after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

const silent: Log = { info: () => {}, verbose: () => {}, error: () => {} };
const FLAGS: ScrapeFlags = { output: "unused", format: "jsonl", shardSize: "256KiB", disable: [], verbose: false };

async function runScrape(repos: string[], outDir: string, github = fakeGitHub({ "acme/defects": MIT }), log: Log = silent) {
  const plan = await planFromFlags(repos, FLAGS);
  assert.ok(plan.ok, plan.ok ? "" : plan.error.join("; "));
  const git = createGit({ remoteBase: fixture.remoteBase, tmpRoot: root });
  const code = await scrape(plan.value, outDir, { github, git, log, tool: TEST_TOOL });
  return { code, github };
}

test("the run summary warns about an unlicensed repo without failing the run", async () => {
  const lines: string[] = [];
  const log: Log = { info: (scope, message) => lines.push(`${scope} ${message}`), verbose: () => {}, error: () => {} };
  const { code } = await runScrape(["acme/defects"], path.join(root, "out-unlicensed"), fakeGitHub({ "acme/defects": { status: "none" } }), log);
  assert.equal(code, 0, "a license warning never changes the exit code");
  const warnings = lines.filter((line) => line.startsWith("warn "));
  assert.equal(warnings.length, 1);
  assert.match(warnings[0]!, /1 repo has no license, so the code is all rights reserved by default\..* acme\/defects\.$/);
});

async function readDataset(dir: string) {
  const manifest = JSON.parse(await fs.readFile(path.join(dir, "manifest.json"), "utf8")) as Manifest;
  const records: DatasetRecord[] = [];
  for (const shard of manifest.output.shards) {
    for (const line of (await fs.readFile(path.join(dir, shard.file), "utf8")).split("\n").filter(Boolean)) records.push(JSON.parse(line));
  }
  const ledger = manifest.output.skip_ledger === null ? "" : await fs.readFile(path.join(dir, manifest.output.skip_ledger), "utf8");
  const skips = ledger.split("\n").filter(Boolean).map((line) => JSON.parse(line) as SkipEntry);
  return { manifest, records, skips };
}

async function digestDir(dir: string): Promise<Record<string, string>> {
  const names = (await fs.readdir(dir)).sort();
  return Object.fromEntries(
    await Promise.all(names.map(async (name) => [name, createHash("sha256").update(await fs.readFile(path.join(dir, name))).digest("hex")] as const)),
  );
}

test("scrape writes the expected dataset from a real git remote", async () => {
  const out = path.join(root, "out-main");
  const { code } = await runScrape(["acme/defects"], out);
  assert.equal(code, 0);

  const { manifest, records, skips } = await readDataset(out);
  const expected = expectedOf(CASES, { gitOnly: true });
  const repo = manifest.repos[0]!;
  assert.equal(repo.status, "ok");
  if (repo.status === "ok") {
    assert.equal(repo.commit_sha, fixture.head);
    assert.equal(repo.license, "MIT");
    assert.equal(repo.entries, Object.keys(expected).length);
  }
  assert.deepEqual(records.map((r) => r.path), EXPECTED_ORDER);
  for (const record of records) {
    assert.equal(record.commit_sha, fixture.head);
    assert.equal(record.sha256, createHash("sha256").update(record.content, "utf8").digest("hex"));
    assert.equal(record.size_bytes, Buffer.byteLength(record.content, "utf8"));
  }
  assert.equal(records.find((r) => r.path === "bom.txt")!.content, "hello from a file with a byte order mark\n");
  assert.equal(records.find((r) => r.path === "src/crlf.ts")!.content, "export const crlf = 1;\nexport const two = 2;\n");

  const skipped = Object.fromEntries(skips.map((s) => [s.path, s.rule]));
  const expectedSkips = Object.fromEntries(Object.entries(expected).filter(([, outcome]) => outcome !== "kept"));
  assert.deepEqual(skipped, expectedSkips);
  assert.deepEqual(skips.find((s) => s.path === "link.js"), { repo: "acme/defects", path: "link.js", rule: "not-regular-file", detail: "symlink" });
});

test("a second run into the same directory leaves byte-identical files", async () => {
  const out = path.join(root, "out-rerun");
  await runScrape(["acme/defects"], out);
  const first = await digestDir(out);
  await runScrape(["acme/defects"], out);
  assert.deepEqual(await digestDir(out), first);
  assert.deepEqual(Object.keys(first).filter((name) => name.startsWith(".")), [], "no lock or staging left behind");
});

test("owner/name@ref clones that tag and asks GitHub for the license at that ref", async () => {
  const out = path.join(root, "out-tag");
  const { code, github } = await runScrape(["acme/defects@v1"], out);
  assert.equal(code, 0);
  const { manifest, records } = await readDataset(out);
  assert.deepEqual(github.calls, ["acme/defects@v1"]);
  assert.equal(manifest.repos[0]!.requested_ref, "v1");
  assert.deepEqual(records.map((r) => [r.path, r.commit_sha]), [["README.md", fixture.tagged]]);
});

test("a repo that fails is recorded, the rest still commit, and the exit code is 1", async () => {
  const out = path.join(root, "out-failed");
  const { code } = await runScrape(["acme/defects@v1", "acme/missing", "acme/defects@no-such-branch"], out);
  assert.equal(code, 1);
  const { manifest } = await readDataset(out);
  assert.deepEqual(manifest.repos.map((r) => (r.status === "failed" ? `${r.status}:${r.stage}` : r.status)), ["ok", "failed:metadata", "failed:checkout"]);
  assert.equal(manifest.totals.records, 1);
});
