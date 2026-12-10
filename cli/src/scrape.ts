// `repocurator scrape`: flags become a RunPlan, the real ports are wired, the run commits.
// Every rule flag is generated from PARAM_FLAGS, so this file names no rule.

import { Option, type Command } from "commander";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runCuration, type ProgressEvent, type RepoSource, type RunPlan } from "./curate.ts";
import { MANIFEST_FILE, OUTPUT_FORMATS, licenseAdvisories, type Manifest, type OutputFormat, type ToolInfo } from "./dataset.ts";
import type { Git } from "./git.ts";
import type { GitHubClient } from "./github.ts";
import { PARAM_FLAGS, SWITCHABLE_RULE_IDS, formatBytes, formatParam, parseBytes, resolveFilterConfig, type ParamKey } from "./rules.ts";
import { openShardSink } from "./shard-sink.ts";
import { parseRepoRef, type RepoRef, type Result } from "./types.ts";

export const EXIT_OK = 0;
export const EXIT_FAILED = 1;
export const EXIT_USAGE = 2;

/** Defaults shared by the `scrape` flags and the local UI's form. */
export const SCRAPE_DEFAULTS = { output: "./dataset", format: "jsonl", shardSize: "256MiB" } as const satisfies {
  readonly output: string;
  readonly format: OutputFormat;
  readonly shardSize: string;
};
const MAX_SHARD_BYTES = 16 * 1024 ** 3;
const MAX_LISTED_REPOS = 5;

/** Progress goes to stderr, so stdout stays free for machine-readable output. */
export interface Log {
  info(scope: string, message: string): void;
  verbose(scope: string, message: string): void;
  error(scope: string, message: string): void;
}

export function stderrLog(verbose: boolean): Log {
  const write = (scope: string, message: string) => process.stderr.write(`${`[${scope}]`.padEnd(11)}${message}\n`);
  return { info: write, verbose: verbose ? write : () => {}, error: write };
}

/** Everything effectful the command needs. The e2e test passes a fake GitHub and a file:// git. */
export interface ScrapeDeps {
  readonly github: GitHubClient;
  readonly git: Git;
  readonly log: Log;
  readonly tool: ToolInfo;
}

/** Raw commander output. The param attributes are exactly the ParamKeys, by construction. */
export type ScrapeFlags = {
  readonly output: string;
  readonly format: string;
  readonly batch?: string;
  readonly license?: string;
  readonly shardSize: string;
  readonly disable: readonly string[];
  readonly verbose: boolean;
} & { readonly [K in ParamKey]?: string };

export function registerScrape(program: Command, deps: (options: { verbose: boolean }) => ScrapeDeps): void {
  const command = program
    .command("scrape")
    .description("Curate GitHub repositories into a sharded JSONL dataset with a manifest and a skip ledger.")
    .argument("[repos...]", "owner/name or owner/name@ref (a branch or tag)")
    .option("-o, --output <dir>", "dataset directory", SCRAPE_DEFAULTS.output)
    .addOption(new Option("-f, --format <format>", "record format").choices(OUTPUT_FORMATS).default(SCRAPE_DEFAULTS.format))
    .option("--batch <file>", "file with one owner/name[@ref] per line; # starts a comment")
    .option("--license <spdx,...>", "admit only repos whose license is listed, e.g. mit,apache-2.0")
    .option("--shard-size <bytes>", "largest shard file", SCRAPE_DEFAULTS.shardSize)
    .option(
      "--disable <rule,...>",
      `switch rules off: ${SWITCHABLE_RULE_IDS.join(", ")}`,
      (value: string, previous: readonly string[]) => [...previous, ...value.split(",")],
      [] as readonly string[],
    )
    .option("-v, --verbose", "log every skipped entry", false);

  for (const param of PARAM_FLAGS) {
    command.addOption(
      new Option(`${param.flag} <${param.spec.kind}>`, `${param.spec.describe} (rule ${param.ruleId})`).default(
        formatParam(param.spec, param.spec.default),
      ),
    );
  }

  command.action(async (repoArgs: string[], flags: ScrapeFlags) => {
    const resolved = deps({ verbose: flags.verbose });
    const plan = await planFromFlags(repoArgs, flags, (message) => resolved.log.info("warn", message));
    if (!plan.ok) {
      for (const error of plan.error) resolved.log.error("usage", error);
      process.exitCode = EXIT_USAGE;
      return;
    }
    process.exitCode = await scrape(plan.value, path.resolve(flags.output), resolved);
  });
}

/**
 * The CLI boundary. Reads the batch file, parses every repo ref (arguments first, then batch
 * lines), drops repeats case-insensitively, and parses every other flag. Returns every error.
 * The local UI passes its repos text as `readBatch`, so it gets this same parser and errors.
 */
export async function planFromFlags(
  repoArgs: readonly string[],
  flags: ScrapeFlags,
  warn: (message: string) => void = () => {},
  readBatch: (file: string) => Promise<string> = (file) => fs.readFile(path.resolve(file), "utf8"),
): Promise<Result<RunPlan, string[]>> {
  const errors: string[] = [];
  const refs: RepoRef[] = [];
  for (const arg of repoArgs) {
    const parsed = parseRepoRef(arg);
    if (parsed.ok) refs.push(parsed.value);
    else errors.push(parsed.error);
  }
  if (flags.batch !== undefined) {
    try {
      const batch = parseBatch(await readBatch(flags.batch), flags.batch);
      refs.push(...batch.refs);
      errors.push(...batch.errors);
    } catch (error) {
      errors.push(`--batch: cannot read ${flags.batch}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const seen = new Set<string>();
  const repos: RepoRef[] = [];
  for (const ref of refs) {
    const key = `${ref.slug.toLowerCase()}@${ref.ref ?? ""}`;
    if (seen.has(key)) {
      warn(`${ref.slug}${ref.ref === null ? "" : `@${ref.ref}`} is listed more than once; curating it once`);
      continue;
    }
    seen.add(key);
    repos.push(ref);
  }
  if (repos.length === 0 && errors.length === 0) errors.push("no repositories given; pass owner/name[@ref] or --batch <file>");

  let licenseAllow: Set<string> | null = null;
  if (flags.license !== undefined) {
    licenseAllow = new Set(flags.license.split(",").map((id) => id.trim().toLowerCase()).filter(Boolean));
    if (licenseAllow.size === 0) errors.push("--license: expected SPDX ids such as mit,apache-2.0");
  }

  const shardBytes = parseBytes(flags.shardSize);
  if (shardBytes === null || shardBytes < 1 || shardBytes > MAX_SHARD_BYTES) {
    errors.push(`--shard-size: expected a size such as 256MiB, at most ${formatBytes(MAX_SHARD_BYTES)}, got "${flags.shardSize}"`);
  }

  const format = OUTPUT_FORMATS.find((f) => f === flags.format);
  if (format === undefined) errors.push(`--format: expected one of ${OUTPUT_FORMATS.join(", ")}`);

  const filter = resolveFilterConfig({
    disable: flags.disable,
    params: Object.fromEntries(PARAM_FLAGS.map((p) => [p.key, flags[p.key]])),
  });
  if (!filter.ok) errors.push(...filter.error);

  if (errors.length > 0 || !filter.ok || format === undefined || shardBytes === null) return { ok: false, error: errors };
  return { ok: true, value: { repos, licenseAllow, format, shardBytes, filter: filter.value } };
}

function parseBatch(content: string, label: string): { refs: RepoRef[]; errors: string[] } {
  const refs: RepoRef[] = [];
  const errors: string[] = [];
  content.split(/\r?\n/).forEach((line, index) => {
    const text = line.replace(/#.*$/, "").trim();
    if (text === "") return;
    const parsed = parseRepoRef(text);
    if (parsed.ok) refs.push(parsed.value);
    else errors.push(`${label}:${index + 1}: ${parsed.error}`);
  });
  return { refs, errors };
}

/**
 * Runs one plan into `outDir`. Returns 0 when every repo is ok or license_rejected, and 1
 * when any repo failed (the manifest is still committed and says which). A thrown error
 * (lock held, sink I/O, Ctrl-C) leaves no new manifest.
 */
export async function scrape(plan: RunPlan, outDir: string, deps: ScrapeDeps): Promise<number> {
  const started = performance.now();
  if (!deps.github.authenticated) {
    const limit = await deps.github.rateLimit();
    const needed = plan.repos.reduce((n, r) => n + (r.ref === null ? 1 : 2), 0);
    if (limit !== null && limit.remaining < needed) {
      deps.log.info(
        "warn",
        `no GITHUB_TOKEN: ${limit.remaining} of ${limit.limit} API requests left until ${limit.resetAt.toISOString()}, and this run needs ${needed}; the rest will fail`,
      );
    }
  }

  const sink = await openShardSink({ dir: outDir, format: plan.format, shardBytes: plan.shardBytes });
  const abort = new AbortController();
  const onSigint = () => abort.abort(new Error("interrupted; the previous dataset is unchanged"));
  process.once("SIGINT", onSigint);
  try {
    const manifest = await runCuration({
      plan,
      sink,
      tool: deps.tool,
      signal: abort.signal,
      source: githubSource(plan.repos, deps),
      onProgress: (event) => report(deps.log, event),
    });
    printSummary(deps.log, manifest, path.join(outDir, MANIFEST_FILE), performance.now() - started);
    return manifest.totals.repos_failed > 0 ? EXIT_FAILED : EXIT_OK;
  } finally {
    process.removeListener("SIGINT", onSigint);
  }
}

export async function* githubSource(repos: readonly RepoRef[], deps: Pick<ScrapeDeps, "github" | "git">): RepoSource {
  for (const requested of repos) {
    yield {
      requested,
      meta: () => deps.github.getRepo(requested.slug, requested.ref),
      checkout: (meta, ref) => deps.git.checkout({ slug: meta.fullName, ref }),
    };
  }
}

function report(log: Log, event: ProgressEvent): void {
  switch (event.kind) {
    case "repo-start":
      log.info("repo", `(${event.index + 1}/${event.total}) ${event.repo}`);
      return;
    case "skip":
      log.verbose("skip", `${event.repo}/${event.path}: ${event.rule}`);
      return;
    case "repo-done": {
      const r = event.result;
      if (r.status === "ok") {
        log.info("kept", `${r.repo}@${r.commit_sha.slice(0, 12)}: ${r.kept} of ${r.entries} entries, license ${r.license ?? r.license_status}`);
      } else if (r.status === "license_rejected") {
        log.info("rejected", `${r.repo}: license ${r.license ?? r.license_status} is not in --license`);
      } else {
        log.error("failed", `${r.repo}: ${r.stage}: ${r.error}`);
      }
    }
  }
}

function printSummary(log: Log, manifest: Manifest, manifestPath: string, elapsedMs: number): void {
  const t = manifest.totals;
  log.info(
    "manifest",
    `${manifestPath}: ${t.records} records in ${manifest.output.shards.length} shard(s); ` +
      `${t.repos_ok} ok, ${t.repos_license_rejected} license-rejected, ${t.repos_failed} failed (${(elapsedMs / 1000).toFixed(1)}s)`,
  );
  for (const advisory of licenseAdvisories(manifest.repos)) {
    const shown = advisory.repos.slice(0, MAX_LISTED_REPOS).join(", ");
    const more = advisory.repos.length > MAX_LISTED_REPOS ? ` and ${advisory.repos.length - MAX_LISTED_REPOS} more` : "";
    log.info("warn", `${advisory.message} ${shown}${more}.`);
  }
}
