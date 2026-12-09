// The filesystem sink against real temp directories. No git, no network.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import type { DatasetSink } from "../src/curate.ts";
import { FORMATS, makeRecord, type DatasetRecord, type Manifest, type OutputSummary } from "../src/dataset.ts";
import { openShardSink } from "../src/shard-sink.ts";
import { measureText, sha256Utf8 } from "../src/text.ts";
import { parseRelPath, type RepoSlug } from "../src/types.ts";
import { fakeCommit, TEST_TOOL } from "./fixture.ts";

const REPO = "acme/sink" as RepoSlug;

function records(count: number, salt = ""): DatasetRecord[] {
  return Array.from({ length: count }, (_, i) => {
    const text = measureText(`export const value${i} = "${salt}${"x".repeat(150)}";\n`);
    return makeRecord({ repo: REPO, commitSha: fakeCommit(REPO), path: parseRelPath(`src/f${i}.ts`), license: null, text, sha256: sha256Utf8(text.content) });
  });
}

const finalize = (output: OutputSummary): Manifest => ({
  schema_version: 1,
  tool: TEST_TOOL,
  plan: { format: output.format, shard_bytes: 4096, license_allow: null },
  filter: { rules: [] },
  repos: [],
  totals: { repos: 0, repos_ok: 0, repos_license_rejected: 0, repos_failed: 0, entries: 0, records: 0, record_bytes: 0, skipped: {} },
  output,
});

const created: string[] = [];
after(() => Promise.all(created.map((dir) => fs.rm(dir, { recursive: true, force: true }))));

async function tempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "repocurator-sink-"));
  created.push(dir);
  return dir;
}

async function fill(sink: DatasetSink, rows: readonly DatasetRecord[], skips = 3): Promise<void> {
  for (const row of rows) await sink.append(row);
  for (let i = 0; i < skips; i++) await sink.noteSkip({ repo: REPO, path: parseRelPath(`skip/${i}.lock`), rule: "lockfile" });
}

async function commitRun(dir: string, rows: readonly DatasetRecord[]): Promise<Manifest> {
  const sink = await openShardSink({ dir, format: "jsonl", shardBytes: 4096 });
  await fill(sink, rows);
  return sink.commit(finalize);
}

/** file name -> sha256 of its bytes, for every file in `dir`. */
async function listing(dir: string): Promise<Record<string, string>> {
  const names = (await fs.readdir(dir)).sort();
  const hashes = await Promise.all(names.map(async (name) => createHash("sha256").update(await fs.readFile(path.join(dir, name))).digest("hex")));
  return Object.fromEntries(names.map((name, i) => [name, hashes[i]!]));
}

async function assertManifestValid(dir: string): Promise<Manifest> {
  const manifest = JSON.parse(await fs.readFile(path.join(dir, "manifest.json"), "utf8")) as Manifest;
  for (const shard of manifest.output.shards) {
    const bytes = await fs.readFile(path.join(dir, shard.file));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), shard.sha256, `${shard.file} matches its manifest hash`);
    assert.equal(bytes.length, shard.bytes);
  }
  return manifest;
}

test("records roll into shards no larger than shardBytes, in order", async () => {
  const dir = await tempDir();
  const rows = records(100);
  const manifest = await commitRun(dir, rows);

  assert.ok(manifest.output.shards.length > 1);
  let concatenated = "";
  for (const shard of manifest.output.shards) {
    assert.match(shard.file, /^data-\d{5}-[0-9a-f]{16}\.jsonl$/);
    assert.ok(shard.bytes <= 4096, `${shard.file} is ${shard.bytes} bytes`);
    concatenated += await fs.readFile(path.join(dir, shard.file), "utf8");
  }
  assert.equal(concatenated, rows.map(FORMATS.jsonl.encode).join(""));
  assert.equal(manifest.output.shards.reduce((n, s) => n + s.records, 0), 100);

  const ledger = (await fs.readFile(path.join(dir, manifest.output.skip_ledger!), "utf8")).trim().split("\n");
  assert.deepEqual(JSON.parse(ledger[0]!), { repo: REPO, path: "skip/0.lock", rule: "lockfile" });
  assert.deepEqual(Object.keys(await listing(dir)).filter((n) => n.startsWith(".")), [], "no lock or staging left behind");
});

test("a record larger than shardBytes gets a shard to itself", async () => {
  const dir = await tempDir();
  const big = records(1, "y".repeat(10_000));
  const manifest = await commitRun(dir, [...records(2), ...big, ...records(2, "z")]);
  assert.ok(manifest.output.shards.some((s) => s.records === 1 && s.bytes > 4096));
});

test("nothing is visible before commit, and abort leaves the previous dataset intact", async () => {
  const dir = await tempDir();
  await commitRun(dir, records(20));
  const before = await listing(dir);

  const sink = await openShardSink({ dir, format: "jsonl", shardBytes: 4096 });
  await fill(sink, records(50, "new"));
  await sink.abort();

  assert.deepEqual(await listing(dir), before);
  await assertManifestValid(dir);
});

test("a crash between moving shards and renaming the manifest leaves the old manifest valid", async () => {
  const dir = await tempDir();
  const old = await commitRun(dir, records(20));

  const sink = await openShardSink({ dir, format: "jsonl", shardBytes: 4096 });
  await fill(sink, records(40, "crash"));
  await assert.rejects(sink.commit(() => { throw new Error("crash before the commit point"); }), /crash/);
  await sink.abort();

  const survivor = await assertManifestValid(dir);
  assert.deepEqual(survivor, old);
  const orphans = Object.keys(await listing(dir)).filter((n) => n.startsWith("data-") && !old.output.shards.some((s) => s.file === n));
  assert.ok(orphans.length > 0, "the crashed run left unlisted shards behind");

  const next = await commitRun(dir, records(20));
  const names = Object.keys(await listing(dir));
  assert.deepEqual(names.filter((n) => n.startsWith("data-")).sort(), next.output.shards.map((s) => s.file).sort(), "the next run collects the orphans");
});

test("the manifest is renamed only after every shard is in place", async () => {
  const dir = await tempDir();
  const old = await commitRun(dir, records(20));
  const next = records(30, "blocked");
  const predicted = await commitRun(await tempDir(), next);
  const blocked = predicted.output.shards.at(-1)!.file;
  await fs.mkdir(path.join(dir, blocked));

  const sink = await openShardSink({ dir, format: "jsonl", shardBytes: 4096 });
  await fill(sink, next);
  await assert.rejects(sink.commit(finalize));
  await sink.abort();
  assert.deepEqual(await assertManifestValid(dir), old, "a failed shard move leaves the old manifest in charge");
  await fs.rm(path.join(dir, blocked), { recursive: true });
});

test("rerunning the same records converges: same bytes, same names, same digest", async () => {
  const dir = await tempDir();
  const first = await commitRun(dir, records(60));
  const afterFirst = await listing(dir);
  const second = await commitRun(dir, records(60));
  assert.deepEqual(await listing(dir), afterFirst);
  assert.equal(second.output.dataset_digest, first.output.dataset_digest);
});

test("a run over different records replaces the dataset and collects the old shards", async () => {
  const dir = await tempDir();
  await commitRun(dir, records(60));
  const next = await commitRun(dir, records(10, "other"));
  const names = Object.keys(await listing(dir));
  assert.deepEqual(names.filter((n) => n.startsWith("data-")).sort(), next.output.shards.map((s) => s.file).sort());
});

test("GC never touches files it does not own", async () => {
  const dir = await tempDir();
  await fs.writeFile(path.join(dir, "README.md"), "my notes\n");
  await fs.writeFile(path.join(dir, "data-notes.jsonl"), "{}\n");
  await commitRun(dir, records(10));
  await commitRun(dir, records(5, "again"));
  assert.equal(await fs.readFile(path.join(dir, "README.md"), "utf8"), "my notes\n");
  assert.equal(await fs.readFile(path.join(dir, "data-notes.jsonl"), "utf8"), "{}\n");
});

test("a second live run into the same directory is refused", async () => {
  const dir = await tempDir();
  const first = await openShardSink({ dir, format: "jsonl", shardBytes: 4096 });
  await assert.rejects(openShardSink({ dir, format: "jsonl", shardBytes: 4096 }), /in use by another repocurator run/);
  await first.abort();
  await (await openShardSink({ dir, format: "jsonl", shardBytes: 4096 })).abort();
});

test("a dead run's lock and staging are recognized as stale and cleared", async () => {
  const dir = await tempDir();
  const exited = spawnSync(process.execPath, ["-e", ""]);
  assert.ok(exited.pid !== undefined);
  await fs.writeFile(path.join(dir, ".repocurator.lock"), `${JSON.stringify({ pid: exited.pid })}\n`);
  await fs.mkdir(path.join(dir, ".repocurator-staging-abc123"));
  await fs.writeFile(path.join(dir, ".repocurator-staging-abc123", "part-0"), "half a shard");

  await commitRun(dir, records(5));
  assert.deepEqual(Object.keys(await listing(dir)).filter((n) => n.startsWith(".")), []);
  await assertManifestValid(dir);
});

test("txt output gets the same shards, ledger and manifest", async () => {
  const dir = await tempDir();
  const sink = await openShardSink({ dir, format: "txt", shardBytes: 1 << 20 });
  await fill(sink, records(3));
  const manifest = await sink.commit(finalize);
  const text = await fs.readFile(path.join(dir, manifest.output.shards[0]!.file), "utf8");
  assert.match(manifest.output.shards[0]!.file, /\.txt$/);
  assert.ok(text.startsWith("===== FILE: acme/sink:src/f0.ts =====\nexport const value0"));
});
