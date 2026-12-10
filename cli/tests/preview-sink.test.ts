// The preview sink through runCuration with in-memory ports: what it reports per repo, and
// the snippet bound. That it never writes is enforced by tests/architecture.test.ts.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { runCuration } from "../src/curate.ts";
import { createPreviewSink, type PreviewRepo } from "../src/preview-sink.ts";
import { CASES, EXPECTED_ORDER, TEST_TOOL, expectedOf, filesOf, fixtureSource, spdx, testPlan, type FixtureRepo } from "./fixture.ts";

async function preview(repos: readonly FixtureRepo[], licenseAllow: ReadonlySet<string> | null = null) {
  const sink = createPreviewSink("jsonl");
  const manifest = await runCuration({ plan: testPlan({ licenseAllow }), source: fixtureSource(repos), sink, tool: TEST_TOOL });
  return { manifest, repos: sink.repos(manifest.repos) };
}

function outcomes(repo: PreviewRepo): Record<string, string> {
  return Object.fromEntries([...repo.kept.map((f) => [f.path, "kept"]), ...repo.skipped.map((s) => [s.path, s.rule])]);
}

const JS = "export function add(a, b) {\n  return a + b;\n}\n";

test("each repo gets exactly its own kept and skipped files, even when two share a slug", async () => {
  const { manifest, repos } = await preview(
    [
      { slug: "acme/defects", files: filesOf(CASES) },
      { slug: "acme/missing", files: {}, fail: "metadata" },
      { slug: "acme/closed", files: { "a.js": JS }, license: spdx("GPL-3.0") },
      { slug: "acme/defects", ref: "v1", files: { "README.md": "# v1\n", "copy.js": JS } },
      { slug: "acme/hollow", files: {} },
    ],
    new Set(["mit"]),
  );

  assert.deepEqual(repos.map((r) => r.result), manifest.repos, "each entry carries its manifest result");
  assert.deepEqual(outcomes(repos[0]!), expectedOf(CASES));
  assert.deepEqual(repos[0]!.kept.map((f) => f.path), EXPECTED_ORDER);
  assert.deepEqual(outcomes(repos[1]!), {});
  assert.deepEqual(outcomes(repos[2]!), {}, "a license-rejected repo is never read");
  assert.deepEqual(outcomes(repos[3]!), { "README.md": "kept", "copy.js": "duplicate" }, "dedup spans repos, as in a scrape");
  assert.deepEqual(outcomes(repos[4]!), {});
  assert.deepEqual(
    repos[0]!.skipped.find((s) => s.path === "link.js"),
    { path: "link.js", rule: "not-regular-file", detail: "symlink" },
  );
});

test("a kept file reports its record's metadata and up to 2 KiB of content without splitting a character", async () => {
  const long = `a${"é".repeat(3000)}\n`;
  const { repos } = await preview([{ slug: "acme/text", files: { "notes.md": long, "src/a.js": JS } }]);
  const [notes, code] = repos[0]!.kept;

  assert.deepEqual(code, { path: "src/a.js", language: "javascript", size_bytes: 46, lines: 3, snippet: JS });
  assert.equal(notes!.size_bytes, 6002);
  assert.equal(notes!.snippet, `a${"é".repeat(1023)}`, "1 + 1023 * 2 bytes fit in 2048; one more é would not");
});

test("commit reports an empty output, so nothing claims to have been written", async () => {
  const { manifest } = await preview([{ slug: "acme/defects", files: filesOf(CASES) }]);
  assert.deepEqual(manifest.output, {
    format: "jsonl",
    shards: [],
    skip_ledger: null,
    dataset_digest: createHash("sha256").update("").digest("hex"),
  });
  assert.equal(manifest.totals.records, EXPECTED_ORDER.length, "totals still count what a scrape would keep");
});
