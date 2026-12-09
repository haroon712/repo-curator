// The whole core through runCuration with in-memory ports: no network, no git, no disk.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { runCuration, type RunPlan } from "../src/curate.ts";
import { RULE_IDS, resolveFilterConfig } from "../src/rules.ts";
import {
  CASES, EXPECTED_ORDER, TEST_TOOL, expectedOf, filesOf, fixtureSource, memorySink, outcomes, spdx, testPlan,
  type FixtureRepo,
} from "./fixture.ts";

function run(repos: readonly FixtureRepo[], plan: RunPlan = testPlan(), signal?: AbortSignal) {
  const sink = memorySink();
  const source = fixtureSource(repos);
  const done = runCuration({ plan, source, sink, tool: TEST_TOOL, ...(signal === undefined ? {} : { signal }) });
  return { sink, source, done };
}

const DEFECTS = [{ slug: "acme/defects", files: filesOf(CASES) }];

test("every measured defect, and every other rule, gets its expected outcome", async () => {
  const { sink, done } = run(DEFECTS);
  const manifest = await done;
  assert.deepEqual(Object.fromEntries(outcomes(sink, "acme/defects")), expectedOf(CASES));
  assert.equal(sink.records.length + sink.skips.length, Object.keys(CASES).length, "each entry produces exactly one outcome");

  const repo = manifest.repos[0]!;
  assert.equal(repo.status, "ok");
  if (repo.status === "ok") {
    const skipped = Object.values(repo.skipped).reduce((a, b) => a + (b ?? 0), 0);
    assert.equal(repo.kept + skipped, repo.entries, "kept + skipped === entries");
  }
});

test("the fixture exercises every rule in the table", () => {
  const covered = new Set(Object.values(expectedOf(CASES)));
  assert.deepEqual(RULE_IDS.filter((id) => !covered.has(id)), []);
});

test("records come out in code point path order, never locale order", async () => {
  const { sink, done } = run(DEFECTS);
  await done;
  assert.deepEqual(sink.records.map((r) => r.path), EXPECTED_ORDER);
});

test("content is normalized and every record verifies against itself", async () => {
  const { sink, done } = run(DEFECTS);
  await done;
  const byPath = new Map(sink.records.map((r) => [r.path as string, r]));
  assert.equal(byPath.get("bom.txt")!.content, "hello from a file with a byte order mark\n", "leading BOM stripped");
  assert.equal(byPath.get("src/crlf.ts")!.content, "export const crlf = 1;\nexport const two = 2;\n", "CRLF becomes LF");
  assert.equal(byPath.get("src/crlf.ts")!.lines, 2);
  for (const record of sink.records) {
    assert.equal(record.schema_version, 1);
    assert.equal(record.sha256, createHash("sha256").update(record.content, "utf8").digest("hex"));
    assert.equal(record.size_bytes, Buffer.byteLength(record.content, "utf8"));
    assert.equal(record.id, createHash("sha256").update(`github.com/${record.repo}@${record.commit_sha}:${record.path}`).digest("hex").slice(0, 32));
    assert.equal(record.license, "MIT");
    assert.match(record.commit_sha, /^[0-9a-f]{40}$/);
  }
  assert.equal(byPath.get("src/a.js")!.language, "javascript");
  assert.equal(byPath.get("bom.txt")!.language, "text");
});

test("license and doc files without a code extension are labelled as prose languages", async () => {
  const { sink, done } = run([{ slug: "acme/docs", files: {
    "LICENSE": "MIT License\n", "COPYING": "GNU General Public License\n",
    "docs/intro.rst": "Intro\n=====\n", "docs/guide.adoc": "= Guide\n",
  } }]);
  await done;
  assert.deepEqual(Object.fromEntries(sink.records.map((r) => [r.path, r.language])), {
    "COPYING": "text", "LICENSE": "text", "docs/guide.adoc": "asciidoc", "docs/intro.rst": "restructuredtext",
  });
});

test("the skip ledger names a credential's detector and never its value", async () => {
  const { sink, done } = run(DEFECTS);
  const manifest = await done;
  const secret = sink.skips.find((s) => s.path === "config.js")!;
  assert.deepEqual(secret, { repo: "acme/defects", path: "config.js", rule: "secret", detail: "aws-access-key-id" });
  assert.doesNotMatch(JSON.stringify({ skips: sink.skips, manifest }), /AKIA[0-9A-Z]{16}/);
});

test("dedup spans the run: the first repo in batch order keeps the file", async () => {
  const shared = { "lib/util.js": "export const shared = true;\n" };
  const { sink, done } = run([
    { slug: "acme/first", files: shared },
    { slug: "acme/second", files: shared },
  ]);
  await done;
  assert.equal(outcomes(sink, "acme/first").get("lib/util.js"), "kept");
  assert.equal(outcomes(sink, "acme/second").get("lib/util.js"), "duplicate");
  assert.equal(sink.skips.find((s) => s.repo === "acme/second")!.detail, sink.records[0]!.id, "the ledger points at the winning record");
});

test("a file rejected by a rule never shadows a later identical file", async () => {
  const text = "export const value = 1;\n";
  const { sink, done } = run([{ slug: "acme/shadow", files: { "dist/value.js": text, "src/value.js": text } }]);
  await done;
  assert.equal(outcomes(sink, "acme/shadow").get("dist/value.js"), "build-output-dir");
  assert.equal(outcomes(sink, "acme/shadow").get("src/value.js"), "kept");
});

test("the license allowlist rejects repos before they are checked out", async () => {
  const files = { "a.ts": "export const a = 1;\n" };
  const { source, done } = run(
    [
      { slug: "acme/mit", files },
      { slug: "acme/gpl", files, license: spdx("GPL-3.0") },
      { slug: "acme/none", files, license: { status: "none" } },
      { slug: "acme/odd", files, license: { status: "unrecognized" } },
    ],
    testPlan({ licenseAllow: new Set(["mit"]) }),
  );
  const manifest = await done;
  assert.deepEqual(manifest.repos.map((r) => r.status), ["ok", "license_rejected", "license_rejected", "license_rejected"]);
  assert.deepEqual(source.checkouts, ["acme/mit@main"]);
  assert.deepEqual(manifest.plan.license_allow, ["mit"]);
});

test("without --license an unlicensed repo is admitted with license null", async () => {
  const { sink, done } = run([{ slug: "acme/none", files: { "a.ts": "export const a = 1;\n" }, license: { status: "none" } }]);
  const manifest = await done;
  assert.equal(sink.records[0]!.license, null);
  assert.deepEqual(manifest.repos[0], {
    repo: "acme/none", status: "ok", requested_ref: null, commit_sha: sink.records[0]!.commit_sha,
    license: null, license_status: "none", entries: 1, kept: 1, kept_bytes: 20, skipped: {},
  });
});

test("an explicit ref is checked out instead of the default branch", async () => {
  const { source, done } = run([{ slug: "acme/pinned", ref: "v1.2.0", files: { "a.ts": "export const a = 1;\n" } }]);
  const manifest = await done;
  assert.deepEqual(source.checkouts, ["acme/pinned@v1.2.0"]);
  assert.equal(manifest.repos[0]!.requested_ref, "v1.2.0");
});

test("a disabled rule lets its files through and the manifest says so", async () => {
  const config = resolveFilterConfig({ disable: ["config-dotfile"], params: {} });
  assert.ok(config.ok);
  const { sink, done } = run(DEFECTS, testPlan({ filter: config.value }));
  const manifest = await done;
  assert.equal(outcomes(sink, "acme/defects").get(".editorconfig"), "kept");
  assert.equal(outcomes(sink, "acme/defects").get(".env"), "env-file", "env-file still runs before the disabled rule would have");
  assert.equal(manifest.filter.rules.find((r) => r.id === "config-dotfile")?.enabled, false);
});

test("a tuned threshold changes the outcome and is recorded", async () => {
  const config = resolveFilterConfig({ disable: [], params: { maxFileBytes: "2MiB", maxLineLength: "6000" } });
  assert.ok(config.ok);
  const { sink, done } = run(DEFECTS, testPlan({ filter: config.value }));
  const manifest = await done;
  assert.equal(outcomes(sink, "acme/defects").get("src/inline-blob.js"), "avg-line-length");
  assert.deepEqual(manifest.filter.rules.find((r) => r.id === "max-file-bytes")?.params, { max_file_bytes: 2 * 1024 * 1024 });
  assert.deepEqual(manifest.filter.rules.find((r) => r.id === "max-line-length")?.params, { max_line_length: 6000 });
});

test("invariant rules cannot be disabled", () => {
  const config = resolveFilterConfig({ disable: ["invalid-utf8", "max-file-bytes"], params: {} });
  assert.equal(config.ok, false);
  if (!config.ok) assert.equal(config.error.length, 2);
});

test("repo failures are recorded, every opened snapshot is closed, and the run still commits", async () => {
  const files = { "a.ts": "export const a = 1;\n" };
  const { sink, source, done } = run([
    { slug: "acme/gone", files, fail: "metadata" },
    { slug: "acme/broken", files, fail: "checkout" },
    { slug: "acme/ok", files },
  ]);
  const manifest = await done;
  assert.deepEqual(manifest.repos.slice(0, 2), [
    { repo: "acme/gone", status: "failed", requested_ref: null, stage: "metadata", error: "GitHub API: Not Found (HTTP 404)" },
    { repo: "acme/broken", status: "failed", requested_ref: null, stage: "checkout", error: "git clone failed (exit 128)" },
  ]);
  assert.equal(manifest.totals.repos_failed, 2);
  assert.equal(manifest.totals.records, 1);
  assert.deepEqual(source.closed, ["acme/ok"]);
  assert.ok(sink.committed);
});

test("an aborted run aborts the sink and commits nothing", async () => {
  const controller = new AbortController();
  controller.abort(new Error("interrupted"));
  const { sink, done } = run(DEFECTS, testPlan(), controller.signal);
  await assert.rejects(done, /interrupted/);
  assert.equal(sink.committed, null);
  assert.ok(sink.aborted);
});

test("the same inputs give the same manifest, byte for byte", async () => {
  const a = await run(DEFECTS).done;
  const b = await run(DEFECTS).done;
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.ok(!("run" in a), "the manifest carries no timestamps");
});
