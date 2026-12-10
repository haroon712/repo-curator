// The published format: record lines, skip-ledger lines, and manifest.json. Each row type
// has one constructor, so field order and field meaning are defined in one place.

import { createHash } from "node:crypto";
import { RULE_IDS, type FilterDescription, type RuleId } from "./rules.ts";
import type { TextFacts } from "./text.ts";
import type { CommitSha, RecordId, RelPath, RepoSlug, Sha256Hex, SpdxId } from "./types.ts";

export const RECORD_SCHEMA_VERSION = 1;
export const MANIFEST_SCHEMA_VERSION = 1;
export const MANIFEST_FILE = "manifest.json";

/** One kept file. JSON key order is the order below. */
export interface DatasetRecord {
  readonly schema_version: typeof RECORD_SCHEMA_VERSION;
  /** sha256("github.com/{repo}@{commit_sha}:{path}"), first 32 hex chars. */
  readonly id: RecordId;
  readonly repo: RepoSlug;
  readonly commit_sha: CommitSha;
  readonly path: RelPath;
  /** From the extension or a well-known file name; null when unknown. */
  readonly language: string | null;
  /** Repo-level SPDX id from GitHub; null for no license or one GitHub could not classify. */
  readonly license: SpdxId | null;
  /** UTF-8 byte length of `content`. */
  readonly size_bytes: number;
  readonly lines: number;
  /** sha256 of the UTF-8 bytes of `content`, so any consumer can verify a row. */
  readonly sha256: Sha256Hex;
  /** Normalized: no BOM, LF line endings. */
  readonly content: string;
}

export function makeRecord(input: {
  readonly repo: RepoSlug;
  readonly commitSha: CommitSha;
  readonly path: RelPath;
  readonly license: SpdxId | null;
  readonly text: TextFacts;
  readonly sha256: Sha256Hex;
}): DatasetRecord {
  return {
    schema_version: RECORD_SCHEMA_VERSION,
    id: recordId(input.repo, input.commitSha, input.path),
    repo: input.repo,
    commit_sha: input.commitSha,
    path: input.path,
    language: inferLanguage(input.path),
    license: input.license,
    size_bytes: input.text.utf8Bytes,
    lines: input.text.lines,
    sha256: input.sha256,
    content: input.text.content,
  };
}

function recordId(repo: RepoSlug, commitSha: CommitSha, path: RelPath): RecordId {
  return createHash("sha256").update(`github.com/${repo}@${commitSha}:${path}`, "utf8").digest("hex").slice(0, 32) as RecordId;
}

/** One skipped tree entry. Every entry of a curated repo is either a record or one of these. */
export interface SkipEntry {
  readonly repo: RepoSlug;
  readonly path: RelPath;
  readonly rule: RuleId;
  readonly detail?: string;
}

export function encodeSkip(entry: SkipEntry): string {
  return `${JSON.stringify(entry)}\n`;
}

/** JSONL is the dataset. TXT is a concatenation for reading, with the same shards, ledger and manifest. */
export const FORMATS = {
  jsonl: { ext: "jsonl", encode: (record: DatasetRecord): string => `${JSON.stringify(record)}\n` },
  txt: { ext: "txt", encode: (record: DatasetRecord): string => `===== FILE: ${record.repo}:${record.path} =====\n${record.content}\n\n` },
} as const;
export type OutputFormat = keyof typeof FORMATS;
export const OUTPUT_FORMATS = Object.keys(FORMATS) as OutputFormat[];

const BY_EXTENSION: ReadonlyMap<string, string> = new Map(Object.entries({
  ".c": "c", ".h": "c", ".cc": "cpp", ".cpp": "cpp", ".cxx": "cpp", ".hpp": "cpp",
  ".cs": "csharp", ".css": "css", ".scss": "scss", ".dart": "dart", ".ex": "elixir", ".exs": "elixir",
  ".go": "go", ".hs": "haskell", ".html": "html", ".java": "java",
  ".js": "javascript", ".mjs": "javascript", ".cjs": "javascript", ".jsx": "javascript",
  ".json": "json", ".kt": "kotlin", ".kts": "kotlin", ".lua": "lua", ".m": "objective-c",
  ".md": "markdown", ".php": "php", ".pl": "perl", ".proto": "protobuf", ".ps1": "powershell",
  ".py": "python", ".r": "r", ".rb": "ruby", ".rs": "rust", ".rst": "restructuredtext", ".adoc": "asciidoc", ".scala": "scala",
  ".sh": "shell", ".bash": "shell", ".sql": "sql", ".svelte": "svelte", ".swift": "swift", ".toml": "toml",
  ".ts": "typescript", ".tsx": "typescript", ".mts": "typescript", ".cts": "typescript",
  ".txt": "text", ".vue": "vue", ".xml": "xml", ".yaml": "yaml", ".yml": "yaml", ".zig": "zig",
}));

const BY_FILE_NAME: ReadonlyMap<string, string> = new Map(Object.entries({
  dockerfile: "dockerfile", makefile: "makefile", gemfile: "ruby", rakefile: "ruby", "cmakelists.txt": "cmake",
  license: "text", licence: "text", copying: "text", notice: "text", authors: "text", readme: "text",
}));

function inferLanguage(path: RelPath): string | null {
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  const dot = name.lastIndexOf(".");
  return BY_FILE_NAME.get(name) ?? (dot > 0 ? BY_EXTENSION.get(name.slice(dot)) : undefined) ?? null;
}

const PROSE_LANGUAGES: ReadonlySet<string> = new Set(["markdown", "text", "restructuredtext", "asciidoc"]);

/** Prose often keeps a whole paragraph on one line, so the line-length rules skip it. */
export function isProse(path: RelPath): boolean {
  const language = inferLanguage(path);
  return language !== null && PROSE_LANGUAGES.has(language);
}

const STRUCTURED_DATA_LANGUAGES: ReadonlySet<string> = new Set(["json", "yaml", "toml", "xml"]);

/** Config and data formats, where every line being a literal is the normal shape. */
export function isStructuredData(path: RelPath): boolean {
  const language = inferLanguage(path);
  return language !== null && STRUCTURED_DATA_LANGUAGES.has(language);
}

export interface ToolInfo {
  readonly name: "repocurator";
  /** Read from package.json at startup. */
  readonly version: string;
}

/** Entries skipped per rule, in table order. An absent key means zero. */
export type SkipCounts = { readonly [R in RuleId]?: number };

export type LicenseStatus = "spdx" | "none" | "unrecognized";

export type RepoResult =
  | {
      readonly repo: string;
      readonly status: "ok";
      readonly requested_ref: string | null;
      readonly commit_sha: CommitSha;
      readonly license: SpdxId | null;
      readonly license_status: LicenseStatus;
      readonly entries: number;
      readonly kept: number;
      readonly kept_bytes: number;
      /** kept + sum(skipped) === entries. */
      readonly skipped: SkipCounts;
    }
  | {
      readonly repo: string;
      readonly status: "license_rejected";
      readonly requested_ref: string | null;
      readonly license: SpdxId | null;
      readonly license_status: LicenseStatus;
    }
  | {
      readonly repo: string;
      readonly status: "failed";
      readonly requested_ref: string | null;
      readonly stage: "metadata" | "checkout";
      readonly error: string;
    };

export interface ShardInfo {
  /** `data-00000-<first 16 hex of sha256>.<ext>`: a name never changes meaning. */
  readonly file: string;
  readonly records: number;
  readonly bytes: number;
  readonly sha256: Sha256Hex;
}

export interface OutputSummary {
  readonly format: OutputFormat;
  readonly shards: readonly ShardInfo[];
  /** `skipped-<hash>.jsonl`, one SkipEntry per line; null when nothing was skipped. */
  readonly skip_ledger: string | null;
  /** sha256 over the shard hashes in order: equal digests mean equal datasets. */
  readonly dataset_digest: Sha256Hex;
}

/** The run's options as recorded. Nothing machine-specific, such as the output directory. */
export interface PlanDescription {
  readonly format: OutputFormat;
  readonly shard_bytes: number;
  readonly license_allow: readonly string[] | null;
}

export interface Totals {
  readonly repos: number;
  readonly repos_ok: number;
  readonly repos_license_rejected: number;
  readonly repos_failed: number;
  readonly entries: number;
  readonly records: number;
  readonly record_bytes: number;
  readonly skipped: SkipCounts;
}

/** No timestamps, so a rerun over the same commits writes a byte-identical manifest. */
export interface Manifest {
  readonly schema_version: typeof MANIFEST_SCHEMA_VERSION;
  readonly tool: ToolInfo;
  readonly plan: PlanDescription;
  readonly filter: FilterDescription;
  readonly repos: readonly RepoResult[];
  readonly totals: Totals;
  readonly output: OutputSummary;
}

export function sumSkips(counts: readonly SkipCounts[]): SkipCounts {
  const total: { [R in RuleId]?: number } = {};
  for (const id of RULE_IDS) {
    const n = counts.reduce((sum, c) => sum + (c[id] ?? 0), 0);
    if (n > 0) total[id] = n;
  }
  return total;
}

/** A license worth a second look before publishing. Derived from the results, never stored. */
export interface LicenseAdvisory {
  readonly kind: "unlicensed" | "unrecognized" | "copyleft";
  /** owner/name, with @ref when one was requested. */
  readonly repos: readonly string[];
  readonly message: string;
}

const COPYLEFT = /^(?:A|L)?GPL-|^MPL-|^EPL-|^EUPL-|^OSL-|^CC-BY-SA-/i;

/** Only repos that put files in the dataset count. Rejected and failed repos contributed nothing. */
export function licenseAdvisories(repos: readonly RepoResult[]): LicenseAdvisory[] {
  const kept = repos.flatMap((r) => (r.status === "ok" && r.kept > 0 ? [r] : []));
  const label = (r: (typeof kept)[number]) => (r.requested_ref === null ? r.repo : `${r.repo}@${r.requested_ref}`);
  const count = (n: number) => (n === 1 ? "1 repo has" : `${n} repos have`);
  const advisories: LicenseAdvisory[] = [];

  const unlicensed = kept.filter((r) => r.license_status === "none");
  if (unlicensed.length > 0) {
    advisories.push({
      kind: "unlicensed",
      repos: unlicensed.map(label),
      message: `${count(unlicensed.length)} no license, so the code is all rights reserved by default. ` +
        "To keep only permissively licensed repos, pass --license mit,apache-2.0 (Allowed licenses in the UI).",
    });
  }
  const unrecognized = kept.filter((r) => r.license_status === "unrecognized");
  if (unrecognized.length > 0) {
    advisories.push({
      kind: "unrecognized",
      repos: unrecognized.map(label),
      message: `${count(unrecognized.length)} a license GitHub could not identify. Check those terms yourself before publishing.`,
    });
  }
  const copyleft = kept.filter((r) => r.license !== null && COPYLEFT.test(r.license));
  if (copyleft.length > 0) {
    const ids = [...new Set(copyleft.map((r) => r.license))].join(", ");
    advisories.push({
      kind: "copyleft",
      repos: copyleft.map(label),
      message: `${count(copyleft.length)} a copyleft license (${ids}). Whether its terms carry over to a dataset or to a model trained on it is unsettled, so check before publishing.`,
    });
  }
  return advisories;
}

export function totalsOf(repos: readonly RepoResult[]): Totals {
  const ok = repos.flatMap((r) => (r.status === "ok" ? [r] : []));
  return {
    repos: repos.length,
    repos_ok: ok.length,
    repos_license_rejected: repos.filter((r) => r.status === "license_rejected").length,
    repos_failed: repos.filter((r) => r.status === "failed").length,
    entries: ok.reduce((sum, r) => sum + r.entries, 0),
    records: ok.reduce((sum, r) => sum + r.kept, 0),
    record_bytes: ok.reduce((sum, r) => sum + r.kept_bytes, 0),
    skipped: sumSkips(ok.map((r) => r.skipped)),
  };
}
