// The table's derivations: what makes "add one row to RULES" sufficient.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Command } from "commander";
import {
  PARAM_FLAGS, RULES, SECRET_DETECTORS, STAGES, SWITCHABLE_RULE_IDS,
  compileRules, defaultFilterConfig, describeFilter, firstHit, formatParam, parseParam, resolveFilterConfig,
} from "../src/rules.ts";
import { planFromFlags, registerScrape, type ScrapeFlags } from "../src/scrape.ts";
import { measureText } from "../src/text.ts";
import { AWS_EXAMPLE_KEY } from "./fixture.ts";

function scrapeCommand(): Command {
  const program = new Command();
  registerScrape(program, () => {
    throw new Error("building flags needs no deps");
  });
  return program.commands.find((c) => c.name() === "scrape")!;
}

test("every rule param becomes a scrape flag that commander maps back to the param key", () => {
  const scrape = scrapeCommand();
  for (const param of PARAM_FLAGS) {
    const option = scrape.options.find((o) => o.long === param.flag);
    assert.ok(option, `missing ${param.flag}`);
    assert.equal(option.attributeName(), param.key);
    assert.equal(option.defaultValue, formatParam(param.spec, param.spec.default));
  }
});

test("--disable lists exactly the switchable rules", () => {
  const disable = scrapeCommand().options.find((o) => o.long === "--disable")!;
  for (const id of SWITCHABLE_RULE_IDS) assert.ok(disable.description.includes(id), `${id} missing from --disable help`);
  assert.ok(!disable.description.includes("invalid-utf8"));
});

test("rules are grouped in stage order, so table position is evaluation order", () => {
  const order = RULES.map((r) => STAGES.indexOf(r.stage));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("rule ids and param keys are unique", () => {
  assert.equal(new Set(RULES.map((r) => r.id)).size, RULES.length);
  assert.equal(new Set(PARAM_FLAGS.map((p) => p.key)).size, PARAM_FLAGS.length);
});

test("the manifest filter block lists every rule with its effective params", () => {
  const config = resolveFilterConfig({ disable: ["secret,duplicate"], params: { maxLineLength: "250" } });
  assert.ok(config.ok);
  const description = describeFilter(config.value);
  assert.deepEqual(description.rules.map((r) => r.id), RULES.map((r) => r.id));
  assert.deepEqual(description.rules.filter((r) => !r.enabled).map((r) => r.id), ["secret", "duplicate"]);
  assert.deepEqual(description.rules.find((r) => r.id === "max-line-length")?.params, { max_line_length: 250 });
  assert.deepEqual(describeFilter(defaultFilterConfig()).rules.find((r) => r.id === "max-file-bytes")?.params, { max_file_bytes: 1048576 });
});

test("param values parse by kind, and the defaults round-trip through their flag text", () => {
  for (const param of PARAM_FLAGS) {
    assert.deepEqual(parseParam(param.spec, formatParam(param.spec, param.spec.default)), { ok: true, value: param.spec.default });
  }
  const bytes = PARAM_FLAGS.find((p) => p.key === "maxFileBytes")!.spec;
  assert.deepEqual(parseParam(bytes, "512KiB"), { ok: true, value: 524288 });
  assert.deepEqual(parseParam(bytes, "2MiB"), { ok: true, value: 2097152 });
  assert.equal(parseParam(bytes, "lots").ok, false);
  assert.equal(parseParam(bytes, "1GiB").ok, false, "above the 256MiB bound");
  const ratio = PARAM_FLAGS.find((p) => p.key === "minAlnumShare")!.spec;
  assert.equal(parseParam(ratio, "1.5").ok, false);
});

test("filter errors are reported together", () => {
  const config = resolveFilterConfig({ disable: ["nope", "binary"], params: { maxLineLength: "0", minAlnumShare: "x" } });
  assert.equal(config.ok, false);
  if (!config.ok) assert.equal(config.error.length, 4);
});

test("each secret detector fires, and the hit records the detector id, never the matched text", () => {
  const rules = compileRules(defaultFilterConfig());
  const samples: Record<(typeof SECRET_DETECTORS)[number]["id"], string> = {
    "aws-access-key-id": AWS_EXAMPLE_KEY,
    "github-token": ["gh", "p_", "a".repeat(36)].join(""),
    "private-key-block": ["-----BEGIN ", "RSA PRIVATE KEY", "-----"].join(""),
    "slack-token": ["xo", "xb-", "1234567890-abcdef"].join(""),
    "generic-api-key": `api_key = "${"k".repeat(24)}"`,
  };
  for (const [id, sample] of Object.entries(samples)) {
    const verdict = firstHit(rules, "text", { ...measureText(`const config = 1;\n${sample}\n`), prose: false, structuredData: false });
    assert.deepEqual(verdict, { ruleId: "secret", hit: { detail: id } });
  }
  assert.equal(firstHit(rules, "text", { ...measureText("export const apiKey = process.env.API_KEY;\n"), prose: false, structuredData: false }), null);
});

test("repo refs come from arguments and batch lines, with @ref and comments", async () => {
  const flags: ScrapeFlags = { output: "out", format: "jsonl", shardSize: "1MiB", disable: [], verbose: false };
  const plan = await planFromFlags(["sindresorhus/slugify@v2.2.1", "https://github.com/tj/commander.js", "Sindresorhus/Slugify@v2.2.1"], flags);
  assert.ok(plan.ok);
  assert.deepEqual(plan.value.repos, [
    { slug: "sindresorhus/slugify", ref: "v2.2.1" },
    { slug: "tj/commander.js", ref: null },
  ]);
  const bad = await planFromFlags(["not-a-repo", "a/b@-x"], { ...flags, license: " , " });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.error.length, 3);
});
