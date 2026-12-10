// The pipeline and the ports it needs. No fs, network or child process here:
// git.ts, github.ts and shard-sink.ts implement the ports, and tests use in-memory ones.

import {
  MANIFEST_SCHEMA_VERSION, isProse, isStructuredData, makeRecord, sumSkips, totalsOf,
  type DatasetRecord, type LicenseStatus, type Manifest, type OutputFormat, type OutputSummary,
  type PlanDescription, type RepoResult, type SkipEntry, type ToolInfo,
} from "./dataset.ts";
import {
  compileRules, describeFilter, firstHit,
  type BytesFacts, type CompiledRules, type FilterConfig, type RuleId, type Verdict,
} from "./rules.ts";
import { NearDuplicateIndex, minhashSignature, type Signature } from "./minhash.ts";
import { inspectBytes, measureText, sha256Utf8, type TextFacts } from "./text.ts";
import {
  compareCodepoints, spdxKey,
  type CommitSha, type EntryKind, type RecordId, type RelPath, type RepoRef, type RepoSlug, type Sha256Hex, type SpdxId,
} from "./types.ts";

export interface TreeEntry {
  readonly path: RelPath;
  readonly kind: EntryKind;
  /** Blob size, known before any byte is read. 0 for anything but a file. */
  readonly sizeBytes: number;
}

/**
 * One commit's files as a flat list. Core sorts it, evaluates directory rules from path
 * prefixes, and gives every entry exactly one outcome, so no walk protocol is needed.
 */
export interface Tree {
  readonly entries: readonly TreeEntry[];
  /** Raw bytes of a `file` entry. Called at most once per entry, after the size rule passes. */
  read(path: RelPath): Promise<Uint8Array>;
}

export interface Snapshot {
  readonly commitSha: CommitSha;
  readonly tree: Tree;
  /** Releases the clone. Idempotent. Core always calls it. */
  close(): Promise<void>;
}

export type LicenseInfo =
  | { readonly status: "spdx"; readonly spdx: SpdxId }
  /** GitHub found no license file: all rights reserved. */
  | { readonly status: "none" }
  /** GitHub found a license it could not classify (NOASSERTION). */
  | { readonly status: "unrecognized" };

export interface RepoMeta {
  readonly fullName: RepoSlug;
  readonly defaultBranch: string;
  /** For an explicit ref, the license at that ref. */
  readonly license: LicenseInfo;
}

/**
 * One repo, in batch order. Core calls `meta()`, then the license gate, then `checkout()`
 * only if admitted, so a rejected repo is never cloned.
 */
export interface RepoCandidate {
  readonly requested: RepoRef;
  meta(): Promise<RepoMeta>;
  checkout(meta: RepoMeta, ref: string): Promise<Snapshot>;
}

/** Candidates in the order the user listed them. That order decides dedup winners. */
export type RepoSource = AsyncIterable<RepoCandidate>;

/**
 * Where curated output goes. Every tree entry of every curated repo produces exactly one
 * call, `append` or `noteSkip`. Nothing is visible to a reader until `commit` returns.
 */
export interface DatasetSink {
  /** Awaiting it is the backpressure. */
  append(record: DatasetRecord): Promise<void>;
  noteSkip(entry: SkipEntry): Promise<void>;
  /** Seals all output, asks `finalize` for the manifest, and publishes the manifest last. */
  commit(finalize: (output: OutputSummary) => Manifest): Promise<Manifest>;
  /** Discards everything staged. Idempotent, and safe after a failed commit. */
  abort(): Promise<void>;
}

/** Validated options for one run. Built by the CLI, trusted here. */
export interface RunPlan {
  readonly repos: readonly RepoRef[];
  /** Lowercased SPDX ids. Null admits every repo, unlicensed ones included. */
  readonly licenseAllow: ReadonlySet<string> | null;
  readonly format: OutputFormat;
  readonly shardBytes: number;
  readonly filter: FilterConfig;
}

export type ProgressEvent =
  | { readonly kind: "repo-start"; readonly index: number; readonly total: number; readonly repo: RepoSlug }
  | { readonly kind: "repo-done"; readonly result: RepoResult }
  | { readonly kind: "skip"; readonly repo: RepoSlug; readonly path: RelPath; readonly rule: RuleId };

export interface CurationRun {
  readonly plan: RunPlan;
  readonly source: RepoSource;
  readonly sink: DatasetSink;
  readonly tool: ToolInfo;
  /** Checked between files. Aborting means no new manifest and the previous dataset untouched. */
  readonly signal?: AbortSignal;
  readonly onProgress?: (event: ProgressEvent) => void;
}

/**
 * Runs the whole pipeline and returns the manifest the sink committed.
 *
 * A metadata or checkout failure is recorded and the run continues. A repo that reaches
 * curation cannot fail, because every per-file problem is a skip rule. Anything thrown
 * past that (sink I/O, abort) aborts the sink and rethrows.
 */
export async function runCuration(run: CurationRun): Promise<Manifest> {
  const ctx: RunContext = { run, rules: compileRules(run.plan.filter), firstKept: new Map(), nearIndex: new NearDuplicateIndex() };
  const results: RepoResult[] = [];
  try {
    for await (const candidate of run.source) {
      run.signal?.throwIfAborted();
      run.onProgress?.({ kind: "repo-start", index: results.length, total: run.plan.repos.length, repo: candidate.requested.slug });
      const result = await curateCandidate(candidate, ctx);
      results.push(result);
      run.onProgress?.({ kind: "repo-done", result });
    }
    run.signal?.throwIfAborted();
    return await run.sink.commit((output) => ({
      schema_version: MANIFEST_SCHEMA_VERSION,
      tool: run.tool,
      plan: describePlan(run.plan),
      filter: describeFilter(run.plan.filter),
      repos: results,
      totals: totalsOf(results),
      output,
    }));
  } catch (error) {
    await run.sink.abort();
    throw error;
  }
}

/** A rejected repo is never cloned. */
function admits(licenseAllow: ReadonlySet<string> | null, license: LicenseInfo): boolean {
  if (licenseAllow === null) return true;
  return license.status === "spdx" && licenseAllow.has(spdxKey(license.spdx));
}

interface RunContext {
  readonly run: CurationRun;
  readonly rules: CompiledRules;
  /**
   * Normalized-content sha256 to the record that kept it. One per run and written only by
   * curateSnapshot, so "first occurrence" means batch order, then code point path order.
   */
  readonly firstKept: Map<Sha256Hex, RecordId>;
  /** MinHash signatures of kept records, in the same order. Empty when near-duplicate is disabled. */
  readonly nearIndex: NearDuplicateIndex<RecordId>;
}

async function curateCandidate(candidate: RepoCandidate, ctx: RunContext): Promise<RepoResult> {
  const { requested } = candidate;
  let meta: RepoMeta;
  try {
    meta = await candidate.meta();
  } catch (error) {
    return { repo: requested.slug, status: "failed", requested_ref: requested.ref, stage: "metadata", error: messageOf(error) };
  }
  if (!admits(ctx.run.plan.licenseAllow, meta.license)) {
    return { repo: meta.fullName, status: "license_rejected", requested_ref: requested.ref, ...licenseFields(meta.license) };
  }
  let snapshot: Snapshot;
  try {
    snapshot = await candidate.checkout(meta, requested.ref ?? meta.defaultBranch);
  } catch (error) {
    return { repo: meta.fullName, status: "failed", requested_ref: requested.ref, stage: "checkout", error: messageOf(error) };
  }
  try {
    return await curateSnapshot(meta, requested, snapshot, ctx);
  } finally {
    await snapshot.close();
  }
}

/** Every entry gets exactly one outcome, in code point path order. Memory holds one file at a time. */
async function curateSnapshot(meta: RepoMeta, requested: RepoRef, snapshot: Snapshot, ctx: RunContext): Promise<RepoResult> {
  const { run, rules, firstKept, nearIndex } = ctx;
  const repo = meta.fullName;
  const license = licenseFields(meta.license);
  const dirVerdict = dirVerdicts(rules);
  const entries = [...snapshot.tree.entries].sort((a, b) => compareCodepoints(a.path, b.path));
  const skipped: { [R in RuleId]?: number } = {};
  let kept = 0;
  let keptBytes = 0;
  for (const entry of entries) {
    run.signal?.throwIfAborted();
    const outcome = await classify(entry, snapshot.tree, rules, dirVerdict, firstKept, nearIndex);
    if ("ruleId" in outcome) {
      skipped[outcome.ruleId] = (skipped[outcome.ruleId] ?? 0) + 1;
      const { detail } = outcome.hit;
      await run.sink.noteSkip({ repo, path: entry.path, rule: outcome.ruleId, ...(detail === undefined ? {} : { detail }) });
      run.onProgress?.({ kind: "skip", repo, path: entry.path, rule: outcome.ruleId });
      continue;
    }
    const record = makeRecord({ repo, commitSha: snapshot.commitSha, path: entry.path, license: license.license, text: outcome.text, sha256: outcome.sha256 });
    firstKept.set(outcome.sha256, record.id);
    if (outcome.signature !== null) nearIndex.add(outcome.signature, record.id);
    kept++;
    keptBytes += record.size_bytes;
    await run.sink.append(record);
  }
  return {
    repo,
    status: "ok",
    requested_ref: requested.ref,
    commit_sha: snapshot.commitSha,
    ...license,
    entries: entries.length,
    kept,
    kept_bytes: keptBytes,
    skipped: sumSkips([skipped]),
  };
}

type Classification =
  | Verdict
  /** `signature` is null when no corpus rule asked for one, or the file is too short to fingerprint. */
  | { readonly text: TextFacts; readonly sha256: Sha256Hex; readonly signature: Signature | null };

async function classify(
  entry: TreeEntry,
  tree: Tree,
  rules: CompiledRules,
  dirVerdict: (path: RelPath) => Verdict | null,
  firstKept: ReadonlyMap<Sha256Hex, RecordId>,
  nearIndex: NearDuplicateIndex<RecordId>,
): Promise<Classification> {
  const listed = dirVerdict(entry.path) ?? firstHit(rules, "entry", entryFacts(entry));
  if (listed !== null) return listed;

  let bytes: BytesFacts;
  try {
    bytes = { readError: null, ...inspectBytes(await tree.read(entry.path)) };
  } catch (error) {
    bytes = { readError: messageOf(error), looksBinary: false, text: null };
  }
  const read = firstHit(rules, "bytes", bytes);
  if (read !== null) return read;

  // Non-null: unreadable, binary and invalid-utf8 are not switchable, so one of them hit otherwise.
  const text = measureText(bytes.text!);
  const textual = firstHit(rules, "text", { ...text, prose: isProse(entry.path), structuredData: isStructuredData(entry.path) });
  if (textual !== null) return textual;

  const sha256 = sha256Utf8(text.content);
  // Computed on first use, so a run without near-duplicate never fingerprints a file.
  let signature: Signature | null | undefined;
  const nearest = () => {
    if (signature === undefined) signature = minhashSignature(text.content);
    return signature === null ? null : nearIndex.nearest(signature);
  };
  const corpus = firstHit(rules, "corpus", { sha256, firstSeen: firstKept.get(sha256) ?? null, nearest });
  return corpus ?? { text, sha256, signature: signature ?? null };
}

/**
 * Directory rules, evaluated once per directory from path prefixes. The outermost pruned
 * ancestor wins, so a file under `vendor/node_modules/` is counted as vendored-dir.
 */
function dirVerdicts(rules: CompiledRules): (path: RelPath) => Verdict | null {
  const memo = new Map<string, Verdict | null>();
  return (path) => {
    for (let slash = path.indexOf("/"); slash >= 0; slash = path.indexOf("/", slash + 1)) {
      const dir = path.slice(0, slash);
      let verdict = memo.get(dir);
      if (verdict === undefined) {
        const name = dir.slice(dir.lastIndexOf("/") + 1);
        verdict = firstHit(rules, "dir", { path: dir as RelPath, name, nameLower: name.toLowerCase() });
        memo.set(dir, verdict);
      }
      if (verdict !== null) return verdict;
    }
    return null;
  };
}

function entryFacts(entry: TreeEntry) {
  const name = entry.path.slice(entry.path.lastIndexOf("/") + 1);
  const nameLower = name.toLowerCase();
  const dot = nameLower.lastIndexOf(".");
  return { path: entry.path, kind: entry.kind, name, nameLower, ext: dot > 0 ? nameLower.slice(dot) : "", sizeBytes: entry.sizeBytes };
}

function licenseFields(info: LicenseInfo): { readonly license: SpdxId | null; readonly license_status: LicenseStatus } {
  return info.status === "spdx" ? { license: info.spdx, license_status: "spdx" } : { license: null, license_status: info.status };
}

function describePlan(plan: RunPlan): PlanDescription {
  return {
    format: plan.format,
    shard_bytes: plan.shardBytes,
    license_allow: plan.licenseAllow === null ? null : [...plan.licenseAllow].sort(compareCodepoints),
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
