// MinHash and the LSH index, the text facts the noise rules read, and near-dedup across repos.

import assert from "node:assert/strict";
import { test } from "node:test";
import { runCuration } from "../src/curate.ts";
import { MIN_TOKENS, NearDuplicateIndex, estimateJaccard, exactJaccard, fingerprint } from "../src/minhash.ts";
import { compileRules, defaultFilterConfig, firstHit, resolveFilterConfig } from "../src/rules.ts";
import { isLiteralLine, measureText } from "../src/text.ts";
import type { RelPath } from "../src/types.ts";
import { TEST_TOOL, fixtureSource, memorySink, outcomes, testPlan } from "./fixture.ts";

const sig = (text: string) => fingerprint(text)?.signature ?? null;

/** A plausible source file: distinct lines, distinct identifiers. */
function program(name: string, count = 30): string {
  return Array.from({ length: count }, (_, i) => `export function ${name}${i}(input, options) { return transform${i}(input, options.mode); }`).join("\n");
}

test("a signature is deterministic, and identical text estimates similarity 1", () => {
  const a = sig(program("parse"))!;
  const b = sig(program("parse"))!;
  assert.deepEqual(a, b);
  assert.equal(estimateJaccard(a, b), 1);
});

test("formatting and case do not change the fingerprint", () => {
  const text = program("parse");
  const reformatted = text.replaceAll("(", " ( ").replaceAll(";", ";\n").toUpperCase();
  assert.equal(estimateJaccard(sig(text)!, sig(reformatted)!), 1);
});

test("a small edit stays near 1 and unrelated code stays near 0", () => {
  const base = program("parse");
  const edited = base.replace("transform7(", "rewrite7(").replace("parse20(", "parseTwenty(");
  const similar = estimateJaccard(sig(base)!, sig(edited)!);
  const unrelated = estimateJaccard(sig(base)!, sig(program("render").replaceAll("input", "node"))!);
  assert.ok(similar >= 0.85, `edited copy estimated at ${similar}`);
  assert.ok(unrelated < 0.2, `unrelated file estimated at ${unrelated}`);
});

test("files under MIN_TOKENS tokens get no fingerprint", () => {
  assert.equal(sig(Array.from({ length: MIN_TOKENS - 1 }, (_, i) => `t${i}`).join(" ")), null);
  assert.ok(sig(Array.from({ length: MIN_TOKENS }, (_, i) => `t${i}`).join(" ")));
});

test("the index finds the closest earlier record, and the first kept wins a tie", () => {
  const index = new NearDuplicateIndex<string>();
  const print = fingerprint(program("parse"))!;
  assert.equal(index.nearest(print), null);
  index.add(fingerprint(program("render"))!, "render");
  index.add(print, "first");
  index.add(print, "second");
  assert.deepEqual(index.nearest(print), { id: "first", similarity: 1 });
  assert.equal(index.size, 3);
});

test("exactJaccard counts shared and total distinct shingles", () => {
  const set = (...xs: number[]) => Uint32Array.from(xs);
  assert.equal(exactJaccard(set(1, 2, 3, 4), set(3, 4, 5, 6)), 2 / 6);
  assert.equal(exactJaccard(set(1, 2), set(1, 2)), 1);
  assert.equal(exactJaccard(set(), set()), 0);
});

test("the index scores candidates by exact Jaccard, not the MinHash estimate", () => {
  /** Shingles as the fingerprint builds them, compared as plain strings. */
  const shingles = (text: string) => {
    const tokens = text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];
    return new Set(tokens.slice(0, tokens.length - 4).map((_, i) => tokens.slice(i, i + 5).join(" ")));
  };
  const base = program("parse");
  const index = new NearDuplicateIndex<string>();
  index.add(fingerprint(base)!, "base");
  for (const edit of [1, 3, 5]) {
    let edited = base;
    for (let i = 0; i < edit; i++) edited = edited.replace(`transform${i}(`, `changed${i}(`);
    const a = shingles(base), b = shingles(edited);
    const truth = [...a].filter((x) => b.has(x)).length / new Set([...a, ...b]).size;
    const match = index.nearest(fingerprint(edited)!);
    assert.ok(match, `${edit} edits: candidate found`);
    assert.equal(match.similarity, truth, `${edit} edits`);
  }
});

test("literal lines are numbers, strings and list punctuation only", () => {
  for (const line of ["0x1f, 0x8b, 0x08, 0x00,", '"alpha", "beta",', "[1.5e-3, -2, 10n, 0u8],", "'it\\'s', `tpl`", "42"]) {
    assert.ok(isLiteralLine(line), line);
  }
  for (const line of ["return [1, 2];", "x = 1", "},", "foo(1, 2)", '"unterminated', "- item"]) {
    assert.ok(!isLiteralLine(line), line);
  }
  assert.ok(!isLiteralLine(`${"1, ".repeat(50_000)}= y`), "a long failing line is rejected in one pass");
});

test("measureText reports the shape facts the noise rules read", () => {
  const facts = measureText(`a = "${"Zm9v".repeat(80)}"\n}\n}\n}\nconsole.log(1);\nconsole.log(1);\n\n`);
  assert.equal(facts.longestEncodedRun, 320);
  assert.equal(facts.nonBlankLines, 6);
  assert.equal(facts.repeatedLineShare, 1 / 6, "`}` is too short to count as a repeat");
  assert.equal(measureText("1,\n2,\nfoo()\n").literalLineShare, 2 / 3);
});

test("the share rules skip short files, and literal-lines skips prose and structured data", () => {
  const rules = compileRules(defaultFilterConfig());
  const table = Array.from({ length: 12 }, (_, i) => `${i}, ${i * 2}, ${i * 3},`).join("\n");
  const text = (content: string, kind: { prose?: boolean; structuredData?: boolean } = {}) =>
    firstHit(rules, "text", { ...measureText(content), prose: kind.prose ?? false, structuredData: kind.structuredData ?? false })?.ruleId ?? null;
  assert.equal(text(table), "literal-lines");
  assert.equal(text(table, { structuredData: true }), null);
  assert.equal(text(table, { prose: true }), null);
  assert.equal(text("1,\n2,\n3,\n"), null, "under 10 lines");
  assert.equal(text("retry();\n".repeat(9)), null, "under 10 lines");
  assert.equal(text("retry();\n".repeat(10)), "repeated-lines");
});

test("data-file drops data formats at any size and structured files over the limit", () => {
  const rules = compileRules(defaultFilterConfig());
  const entry = (path: string, sizeBytes: number) => {
    const name = path.slice(path.lastIndexOf("/") + 1);
    const dot = name.lastIndexOf(".");
    return firstHit(rules, "entry", { path: path as RelPath, kind: "file", name, nameLower: name.toLowerCase(), ext: dot > 0 ? name.slice(dot).toLowerCase() : "", sizeBytes });
  };
  assert.deepEqual(entry("assets/icon.SVG", 200), { ruleId: "data-file", hit: { detail: "data-format" } });
  assert.deepEqual(entry("i18n/en.json", 200_000), { ruleId: "data-file", hit: { detail: "large-structured" } });
  assert.equal(entry("tsconfig.json", 400), null);
  assert.equal(entry(".github/workflows/ci.yml", 2_000), null);
});

test("near-dedup spans repos, so a fork's lightly edited file points at the original", async () => {
  const original = program("parse");
  const forked = `// fork: tweaked defaults\n${original.replace("transform3(", "transformThree(")}`;
  const repos = [
    { slug: "acme/upstream", files: { "src/parse.js": original } },
    { slug: "someone/fork", files: { "lib/parse.js": forked } },
  ];
  const sink = memorySink();
  await runCuration({ plan: testPlan(), source: fixtureSource(repos), sink, tool: TEST_TOOL });
  assert.equal(outcomes(sink, "someone/fork").get("lib/parse.js"), "near-duplicate");
  assert.equal(sink.skips[0]!.detail, sink.records[0]!.id);

  const config = resolveFilterConfig({ disable: ["near-duplicate"], params: {} });
  assert.ok(config.ok);
  const unfiltered = memorySink();
  await runCuration({ plan: testPlan({ filter: config.value }), source: fixtureSource(repos), sink: unfiltered, tool: TEST_TOOL });
  assert.equal(outcomes(unfiltered, "someone/fork").get("lib/parse.js"), "kept");
});

test("a stricter threshold keeps what the default drops", async () => {
  const base = program("parse");
  const edited = base.replace("transform3(", "transformThree(").replace("parse9(", "parseNine(");
  const files = { "a.js": base, "b.js": edited };
  const config = resolveFilterConfig({ disable: [], params: { nearDuplicateThreshold: "1" } });
  assert.ok(config.ok);
  const sink = memorySink();
  await runCuration({ plan: testPlan({ filter: config.value }), source: fixtureSource([{ slug: "acme/x", files }]), sink, tool: TEST_TOOL });
  assert.equal(outcomes(sink, "acme/x").get("b.js"), "kept");
});
