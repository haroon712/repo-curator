// THE filter table. CLI flags, `--disable` choices, `repocurator rules`, the manifest's
// filter block, skip-count keys and the RuleId type are all derived from RULES.
//
// Rules run by stage (STAGES order), then by position within a stage. The first rule
// that hits is the file's only skip reason, so position is attribution priority:
// `.env` is counted as env-file, not config-dotfile.

import type { TextFacts, ByteInspection } from "./text.ts";
import type { EntryKind, RecordId, RelPath, Result, Sha256Hex } from "./types.ts";

export const STAGES = ["dir", "entry", "bytes", "text", "corpus"] as const;
export type Stage = (typeof STAGES)[number];

/** One ancestor directory of a file. A hit prunes every file below it without reading it. */
export interface DirFacts {
  readonly path: RelPath;
  readonly name: string;
  readonly nameLower: string;
}

/** Known from the tree listing alone. */
export interface EntryFacts {
  readonly path: RelPath;
  readonly kind: EntryKind;
  readonly name: string;
  readonly nameLower: string;
  /** Lowercased final extension including the dot, or "". */
  readonly ext: string;
  readonly sizeBytes: number;
}

/** After one read bounded by max-file-bytes. */
export interface BytesFacts extends ByteInspection {
  readonly readError: string | null;
}

export interface TextStageFacts extends TextFacts {
  /** Markdown, plain text and similar, where unwrapped paragraphs are normal. */
  readonly prose: boolean;
  /** JSON, YAML, TOML and XML, where every line being a literal is normal. */
  readonly structuredData: boolean;
}

/** The most similar record kept earlier in this run, by exact Jaccard similarity of shingle sets. */
export interface NearMatch {
  readonly id: RecordId;
  readonly similarity: number;
}

export interface CorpusFacts {
  readonly sha256: Sha256Hex;
  /** The record that already kept this content in this run, if any. */
  readonly firstSeen: RecordId | null;
  /**
   * Lazy, because the fingerprint costs a pass over every token: a run with
   * near-duplicate disabled never computes one. Null for files too short to fingerprint.
   */
  readonly nearest: () => NearMatch | null;
}

export interface FactsByStage {
  readonly dir: DirFacts;
  readonly entry: EntryFacts;
  readonly bytes: BytesFacts;
  readonly text: TextStageFacts;
  readonly corpus: CorpusFacts;
}

export type ParamSpec =
  | { readonly kind: "int"; readonly default: number; readonly min: number; readonly describe: string }
  /** Accepts "1048576", "512KiB", "2MiB", "1GiB". */
  | { readonly kind: "bytes"; readonly default: number; readonly max: number; readonly describe: string }
  /** A share in [0, 1]. */
  | { readonly kind: "ratio"; readonly default: number; readonly describe: string };

/**
 * Param keys are camelCase and unique across rules. The CLI flag is the kebab-case of the
 * key, and commander maps that flag back to the same key, so no mapping table exists.
 */
export type ParamSpecs = { readonly [key: string]: ParamSpec };
export type ParamValues<P extends ParamSpecs> = { readonly [K in keyof P]: number };

/**
 * A detail is a detector id, an entry kind, or the id of the record a duplicate matched.
 * Never a matched value, so the ledger and manifest cannot leak a secret.
 */
export interface Hit {
  readonly detail?: string;
}
const HIT: Hit = Object.freeze({});

export interface RuleDef<Id extends string, S extends Stage, Sw extends boolean, P extends ParamSpecs> {
  readonly id: Id;
  readonly stage: S;
  readonly reason: string;
  /** false: the rule protects an invariant the pipeline relies on. Its params can still be tuned. */
  readonly switchable: Sw;
  readonly params: P;
  /** Closed vocabulary of `Hit.detail` tokens, when the rule has one. */
  readonly details?: readonly string[];
  readonly test: (facts: FactsByStage[S], params: ParamValues<P>) => Hit | null;
}

function defineRule<const Id extends string, const S extends Stage, const Sw extends boolean, const P extends ParamSpecs = {}>(
  def: RuleDef<Id, S, Sw, P>,
): RuleDef<Id, S, Sw, P> {
  return def;
}

const names = (...xs: string[]): ReadonlySet<string> => new Set(xs.map((x) => x.toLowerCase()));
const inSet = (set: ReadonlySet<string>) => (facts: { readonly nameLower: string }) => (set.has(facts.nameLower) ? HIT : null);

const VCS_DIRS = names(".git", ".hg", ".svn", ".bzr");
const DEPENDENCY_DIRS = names(
  "node_modules", "bower_components", "jspm_packages", "site-packages", "__pycache__",
  ".venv", "venv", "env", ".tox", ".nox", ".mypy_cache", ".pytest_cache", ".ruff_cache",
  ".gradle", "Pods", ".bundle",
);
// No "bin": in Node and Ruby packages it usually holds hand-written entry scripts.
const BUILD_OUTPUT_DIRS = names(
  "dist", "build", "out", "target", "obj", "coverage", "_build",
  ".next", ".nuxt", ".svelte-kit", ".parcel-cache", ".turbo",
);
const VENDORED_DIRS = names("vendor", "third_party", "third-party", "thirdparty", "external", "extern");
const IDE_DIRS = names(".idea", ".vscode", ".vs", ".fleet", ".settings");
const FIXTURE_DIRS = names("fixtures", "__fixtures__", "testdata", "test_data", "test-data", "__snapshots__");
/** Data by format at any size: tables, records, vector paths, test snapshots, notebook JSON. */
const DATA_FORMAT_EXTS = names(
  ".csv", ".tsv", ".ndjson", ".jsonl", ".geojson", ".topojson", ".svg", ".snap", ".ipynb", ".har", ".xlf", ".xliff",
);
/** Config when small, data dumps when large. */
const STRUCTURED_EXTS = names(".json", ".xml", ".yaml", ".yml", ".toml", ".plist", ".resx", ".po");
/** The share rules need enough lines for a share to mean something. */
const MIN_LINES_FOR_SHARE = 10;
const LOCKFILES = names(
  "package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb", "bun.lock",
  "Cargo.lock", "poetry.lock", "Pipfile.lock", "uv.lock", "pdm.lock", "Gemfile.lock",
  "composer.lock", "go.sum", "mix.lock", "pubspec.lock", "Podfile.lock", "flake.lock",
  "packages.lock.json", "gradle.lockfile",
);
const OS_JUNK = names(".DS_Store", "Thumbs.db", "desktop.ini");
const COMPILED_PYTHON_EXTS = names(".pyc", ".pyo", ".pyd");
const MINIFIED_NAME = /(?:[.-]min\.(?:js|mjs|cjs|css)|\.bundle\.js|\.(?:js|css)\.map)$/;
const GENERATED_NAME =
  /(?:\.pb\.(?:go|cc|h)|_pb2(?:_grpc)?\.py|\.g\.dart|\.freezed\.dart|\.designer\.cs|\.generated\.[a-z0-9]+)$/;
const GENERATED_MARKER = /@generated\b|\bDO NOT EDIT\b|\bauto-?generated\b/i;
const GENERATED_MARKER_WINDOW = 1024;

/** The id is the only thing ever recorded. Patterns are non-global, so `test` keeps no state. */
export const SECRET_DETECTORS = [
  { id: "aws-access-key-id", pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { id: "github-token", pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/ },
  { id: "private-key-block", pattern: /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY(?: BLOCK)?-----/ },
  { id: "slack-token", pattern: /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/ },
  {
    id: "generic-api-key",
    pattern: /\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*["'][A-Za-z0-9_\-+/=]{16,}["']/i,
  },
] as const;

export const RULES = [
  defineRule({ id: "vcs-dir", stage: "dir", switchable: true, params: {}, test: inSet(VCS_DIRS),
    reason: "version-control metadata directory" }),
  defineRule({ id: "dependency-dir", stage: "dir", switchable: true, params: {}, test: inSet(DEPENDENCY_DIRS),
    reason: "installed dependencies or interpreter caches" }),
  defineRule({ id: "build-output-dir", stage: "dir", switchable: true, params: {}, test: inSet(BUILD_OUTPUT_DIRS),
    reason: "build or coverage output directory" }),
  defineRule({ id: "vendored-dir", stage: "dir", switchable: true, params: {}, test: inSet(VENDORED_DIRS),
    reason: "vendored third-party code, which carries its own provenance and license" }),
  defineRule({ id: "ide-dir", stage: "dir", switchable: true, params: {}, test: inSet(IDE_DIRS),
    reason: "editor or IDE workspace directory" }),
  defineRule({ id: "fixture-dir", stage: "dir", switchable: true, params: {}, test: inSet(FIXTURE_DIRS),
    reason: "test fixtures, test data, or snapshot directory: inputs and recorded outputs, not code" }),

  defineRule({ id: "not-regular-file", stage: "entry", switchable: false, params: {},
    details: ["symlink", "submodule", "unrepresentable"],
    test: (f) => (f.kind === "file" ? null : { detail: f.kind }),
    reason: "symlink, submodule, or a path that is not valid UTF-8; never followed" }),
  defineRule({ id: "env-file", stage: "entry", switchable: true, params: {},
    test: (f) => (f.nameLower === ".env" || f.nameLower === ".envrc" || f.nameLower.startsWith(".env.") ? HIT : null),
    reason: "environment file, likely to hold credentials" }),
  defineRule({ id: "lockfile", stage: "entry", switchable: true, params: {}, test: inSet(LOCKFILES),
    reason: "package manager lockfile" }),
  defineRule({ id: "compiled-python", stage: "entry", switchable: true, params: {},
    test: (f) => (COMPILED_PYTHON_EXTS.has(f.ext) ? HIT : null),
    reason: "compiled Python bytecode" }),
  defineRule({ id: "os-junk", stage: "entry", switchable: true, params: {}, test: inSet(OS_JUNK),
    reason: "operating system metadata file" }),
  defineRule({ id: "config-dotfile", stage: "entry", switchable: true, params: {},
    test: (f) => (f.name.startsWith(".") ? HIT : null),
    reason: "tool or editor dotfile (.editorconfig, .npmrc, .gitattributes, ...)" }),
  defineRule({ id: "minified-name", stage: "entry", switchable: true, params: {},
    test: (f) => (MINIFIED_NAME.test(f.nameLower) ? HIT : null),
    reason: "minified bundle or source map, by file name" }),
  defineRule({ id: "generated-name", stage: "entry", switchable: true, params: {},
    test: (f) => (GENERATED_NAME.test(f.nameLower) ? HIT : null),
    reason: "generated code, by file name (protobuf, dart codegen, designer files)" }),
  defineRule({ id: "data-file", stage: "entry", switchable: true,
    params: { maxDataFileBytes: { kind: "bytes", default: 32 * 1024, max: 256 * 1024 * 1024, describe: "largest JSON, XML, YAML or TOML file kept" } },
    details: ["data-format", "large-structured"],
    test: (f, p) => {
      if (DATA_FORMAT_EXTS.has(f.ext)) return { detail: "data-format" };
      return STRUCTURED_EXTS.has(f.ext) && f.sizeBytes > p.maxDataFileBytes ? { detail: "large-structured" } : null;
    },
    reason: "data rather than code: a data format (CSV, SVG, notebook, snapshot), or JSON, XML, YAML or TOML over the size limit" }),
  defineRule({ id: "max-file-bytes", stage: "entry", switchable: false,
    params: { maxFileBytes: { kind: "bytes", default: 1024 * 1024, max: 256 * 1024 * 1024, describe: "largest file read into memory" } },
    test: (f, p) => (f.sizeBytes > p.maxFileBytes ? HIT : null),
    reason: "file larger than the size limit; this bound keeps memory at one file" }),

  defineRule({ id: "unreadable", stage: "bytes", switchable: false, params: {},
    test: (f) => (f.readError === null ? null : HIT),
    reason: "the blob could not be read" }),
  defineRule({ id: "binary", stage: "bytes", switchable: false, params: {},
    test: (f) => (f.looksBinary ? HIT : null),
    reason: "binary content (a NUL byte, or mostly control bytes, in the first 8 KiB)" }),
  defineRule({ id: "invalid-utf8", stage: "bytes", switchable: false, params: {},
    test: (f) => (f.text === null ? HIT : null),
    reason: "not valid UTF-8; skipped rather than silently corrupted with U+FFFD" }),

  defineRule({ id: "empty", stage: "text", switchable: true, params: {},
    test: (f) => (f.nonWhitespaceChars === 0 ? HIT : null),
    reason: "empty or whitespace-only file" }),
  defineRule({ id: "secret", stage: "text", switchable: true, params: {},
    details: SECRET_DETECTORS.map((d) => d.id),
    test: (f) => {
      const detector = SECRET_DETECTORS.find((d) => d.pattern.test(f.content));
      return detector === undefined ? null : { detail: detector.id };
    },
    reason: "likely credential; the whole file is dropped and only the detector id is recorded" }),
  defineRule({ id: "generated-marker", stage: "text", switchable: true, params: {},
    test: (f) => (GENERATED_MARKER.test(f.content.slice(0, GENERATED_MARKER_WINDOW)) ? HIT : null),
    reason: "generated code, by a header marker such as @generated or DO NOT EDIT" }),
  defineRule({ id: "max-line-length", stage: "text", switchable: true,
    params: { maxLineLength: { kind: "int", default: 1000, min: 1, describe: "longest allowed line, in code points" } },
    test: (f, p) => (!f.prose && f.maxLineLength > p.maxLineLength ? HIT : null),
    reason: "a very long line suggests minified code or embedded data; prose files are exempt" }),
  defineRule({ id: "avg-line-length", stage: "text", switchable: true,
    params: { maxAvgLineLength: { kind: "int", default: 100, min: 1, describe: "largest allowed mean line length" } },
    test: (f, p) => (!f.prose && f.avgLineLength > p.maxAvgLineLength ? HIT : null),
    reason: "long average lines suggest data or machine output rather than code; prose files are exempt" }),
  defineRule({ id: "min-alnum-share", stage: "text", switchable: true,
    params: { minAlnumShare: { kind: "ratio", default: 0.25, describe: "smallest allowed share of letters and digits" } },
    test: (f, p) => (f.alnumShare < p.minAlnumShare ? HIT : null),
    reason: "few letters or digits suggests encoded blobs, ASCII art, or tables" }),
  defineRule({ id: "encoded-blob", stage: "text", switchable: true,
    params: { maxEncodedRun: { kind: "int", default: 256, min: 1, describe: "longest allowed run of base64-alphabet characters" } },
    test: (f, p) => (f.longestEncodedRun > p.maxEncodedRun ? HIT : null),
    reason: "an unbroken run of base64 or hex characters is an inlined image, font, or binary; prose files are not exempt" }),
  defineRule({ id: "repeated-lines", stage: "text", switchable: true,
    params: { maxRepeatedLineShare: { kind: "ratio", default: 0.75, describe: "largest allowed share of lines that repeat an earlier line" } },
    test: (f, p) => (f.nonBlankLines >= MIN_LINES_FOR_SHARE && f.repeatedLineShare > p.maxRepeatedLineShare ? HIT : null),
    reason: "most lines repeat earlier ones: logs, tables, or machine-written sequences; files under 10 lines are exempt" }),
  defineRule({ id: "literal-lines", stage: "text", switchable: true,
    params: { maxLiteralLineShare: { kind: "ratio", default: 0.8, describe: "largest allowed share of lines that are only literals" } },
    test: (f, p) =>
      !f.prose && !f.structuredData && f.nonBlankLines >= MIN_LINES_FOR_SHARE && f.literalLineShare > p.maxLiteralLineShare ? HIT : null,
    reason: "most lines are only numbers, strings and commas: an embedded table or byte array in a code file; prose, JSON, YAML, TOML and XML are exempt" }),

  defineRule({ id: "duplicate", stage: "corpus", switchable: true, params: {},
    test: (f) => (f.firstSeen === null ? null : { detail: f.firstSeen }),
    reason: "exact duplicate of normalized content already kept earlier in this run" }),
  defineRule({ id: "near-duplicate", stage: "corpus", switchable: true,
    params: { nearDuplicateThreshold: { kind: "ratio", default: 0.85, describe: "Jaccard similarity of 5-token shingle sets at which a file counts as a near-duplicate" } },
    test: (f, p) => {
      const match = f.nearest();
      return match !== null && match.similarity >= p.nearDuplicateThreshold ? { detail: match.id } : null;
    },
    reason: "near-duplicate of a record kept earlier in this run: MinHash finds candidates, exact Jaccard over 5-token shingles decides; files under 20 tokens are only checked for exact duplicates" }),
] as const;

type AnyRule = (typeof RULES)[number];
export type RuleId = AnyRule["id"];
/** The only ids `--disable` accepts; disabling an invariant rule does not compile. */
export type SwitchableRuleId = Extract<AnyRule, { readonly switchable: true }>["id"];
type ParamKeyOf<R> = R extends { readonly params: infer P } ? keyof P & string : never;
export type ParamKey = ParamKeyOf<AnyRule>;

/** RULES as one element type, for code that walks the table without caring which row it is on. */
interface TableRow {
  readonly id: RuleId;
  readonly stage: Stage;
  readonly reason: string;
  readonly switchable: boolean;
  readonly params: ParamSpecs;
  readonly details?: readonly string[];
  readonly test: (facts: never, params: never) => Hit | null;
}
const TABLE: readonly TableRow[] = RULES;

export const RULE_IDS: readonly RuleId[] = TABLE.map((rule) => rule.id);
export const SWITCHABLE_RULE_IDS: readonly SwitchableRuleId[] = TABLE.filter((rule) => rule.switchable).map(
  (rule) => rule.id as SwitchableRuleId,
);

export interface ParamFlag {
  readonly key: ParamKey;
  readonly flag: `--${string}`;
  readonly ruleId: RuleId;
  readonly spec: ParamSpec;
}

const kebab = (key: string): string => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const camel = (flag: string): string => flag.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const snake = (key: string): string => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** Building this at module load also rejects a malformed table before any command runs. */
export const PARAM_FLAGS: readonly ParamFlag[] = buildParamFlags();

function buildParamFlags(): ParamFlag[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const keys = new Set<string>();
  let previousStage = 0;
  for (const rule of TABLE) {
    if (ids.has(rule.id)) problems.push(`duplicate rule id ${rule.id}`);
    ids.add(rule.id);
    const stage = STAGES.indexOf(rule.stage);
    if (stage < previousStage) problems.push(`rule ${rule.id} is listed after a later stage`);
    previousStage = stage;
    for (const key of Object.keys(rule.params)) {
      if (keys.has(key)) problems.push(`duplicate param ${key}`);
      keys.add(key);
      if (camel(kebab(key)) !== key) problems.push(`param ${key} does not round-trip through --${kebab(key)}`);
    }
  }
  if (problems.length > 0) throw new Error(`malformed rule table: ${problems.join("; ")}`);
  return TABLE.flatMap((rule) =>
    Object.entries(rule.params).map(([key, spec]) => ({ key: key as ParamKey, flag: `--${kebab(key)}` as const, ruleId: rule.id, spec })),
  );
}

export interface FilterConfig {
  readonly disabled: ReadonlySet<SwitchableRuleId>;
  readonly params: { readonly [K in ParamKey]: number };
}

export function defaultFilterConfig(): FilterConfig {
  return {
    disabled: new Set(),
    params: Object.fromEntries(PARAM_FLAGS.map((p) => [p.key, p.spec.default])) as FilterConfig["params"],
  };
}

/** Raw strings as commander hands them over. */
export interface FilterFlags {
  readonly disable: readonly string[];
  readonly params: { readonly [K in ParamKey]?: string | undefined };
}

/** The boundary for filter settings. Returns every error at once. */
export function resolveFilterConfig(flags: FilterFlags): Result<FilterConfig, string[]> {
  const errors: string[] = [];
  const disabled = new Set<SwitchableRuleId>();
  for (const id of flags.disable.flatMap((value) => value.split(",")).map((value) => value.trim()).filter(Boolean)) {
    const rule = TABLE.find((r) => r.id === id);
    if (rule === undefined) {
      errors.push(`--disable: unknown rule "${id}"; rules that can be disabled: ${SWITCHABLE_RULE_IDS.join(", ")}`);
    } else if (!rule.switchable) {
      errors.push(`--disable: "${id}" cannot be disabled because the pipeline relies on it (${rule.reason})`);
    } else {
      disabled.add(rule.id as SwitchableRuleId);
    }
  }
  const params: { [K in ParamKey]?: number } = {};
  for (const p of PARAM_FLAGS) {
    const raw = flags.params[p.key];
    if (raw === undefined) {
      params[p.key] = p.spec.default;
      continue;
    }
    const parsed = parseParam(p.spec, raw);
    if (parsed.ok) params[p.key] = parsed.value;
    else errors.push(`${p.flag}: ${parsed.error}`);
  }
  if (errors.length > 0) return { ok: false, error: errors };
  return { ok: true, value: { disabled, params: params as FilterConfig["params"] } };
}

const BYTE_UNITS: ReadonlyMap<string, number> = new Map([
  ["", 1], ["b", 1], ["kib", 1024], ["mib", 1024 ** 2], ["gib", 1024 ** 3], ["kb", 1e3], ["mb", 1e6], ["gb", 1e9],
]);

/** "1048576", "512KiB", "2MiB", "1GiB", "10MB". Null when unparseable. */
export function parseBytes(raw: string): number | null {
  const match = /^(\d+)\s*([a-z]*)$/i.exec(raw.trim());
  const unit = match === null ? undefined : BYTE_UNITS.get(match[2]!.toLowerCase());
  if (match === null || unit === undefined) return null;
  const value = Number(match[1]) * unit;
  return Number.isSafeInteger(value) ? value : null;
}

export function formatBytes(value: number): string {
  for (const [unit, size] of [["GiB", 1024 ** 3], ["MiB", 1024 ** 2], ["KiB", 1024]] as const) {
    if (value >= size && value % size === 0) return `${value / size}${unit}`;
  }
  return String(value);
}

export function parseParam(spec: ParamSpec, raw: string): Result<number> {
  const text = raw.trim();
  switch (spec.kind) {
    case "int": {
      const value = Number(text);
      return text !== "" && Number.isInteger(value) && value >= spec.min
        ? { ok: true, value }
        : { ok: false, error: `expected a whole number of at least ${spec.min}, got "${raw}"` };
    }
    case "bytes": {
      const value = parseBytes(text);
      return value !== null && value >= 1 && value <= spec.max
        ? { ok: true, value }
        : { ok: false, error: `expected a size such as 1048576, 512KiB or 2MiB, at most ${formatBytes(spec.max)}, got "${raw}"` };
    }
    case "ratio": {
      const value = Number(text);
      return text !== "" && value >= 0 && value <= 1
        ? { ok: true, value }
        : { ok: false, error: `expected a number from 0 to 1, got "${raw}"` };
    }
  }
}

export function formatParam(spec: ParamSpec, value: number): string {
  return spec.kind === "bytes" ? formatBytes(value) : String(value);
}

export interface CompiledRule<S extends Stage> {
  readonly id: RuleId;
  readonly test: (facts: FactsByStage[S]) => Hit | null;
}
export type CompiledRules = { readonly [S in Stage]: readonly CompiledRule<S>[] };

/** Drops disabled rules and binds each test to its params, once per run. */
export function compileRules(config: FilterConfig): CompiledRules {
  const compiled: { [S in Stage]: CompiledRule<S>[] } = { dir: [], entry: [], bytes: [], text: [], corpus: [] };
  const disabled: ReadonlySet<string> = config.disabled;
  for (const rule of TABLE) {
    if (disabled.has(rule.id)) continue;
    const params = Object.fromEntries(Object.keys(rule.params).map((key) => [key, config.params[key as ParamKey]]));
    const test = rule.test as (facts: unknown, params: unknown) => Hit | null;
    (compiled[rule.stage] as CompiledRule<Stage>[]).push({ id: rule.id, test: (facts) => test(facts, params) });
  }
  return compiled;
}

export interface Verdict {
  readonly ruleId: RuleId;
  readonly hit: Hit;
}

/** First enabled rule of `stage` that hits, in table order. Null means the stage passes. */
export function firstHit<S extends Stage>(rules: CompiledRules, stage: S, facts: FactsByStage[S]): Verdict | null {
  for (const rule of rules[stage]) {
    const hit = rule.test(facts);
    if (hit !== null) return { ruleId: rule.id, hit };
  }
  return null;
}

export interface RuleDescription {
  readonly id: RuleId;
  readonly stage: Stage;
  readonly enabled: boolean;
  readonly switchable: boolean;
  /** snake_case keys, effective values. */
  readonly params: { readonly [key: string]: number };
  readonly details?: readonly string[];
  readonly reason: string;
}

/** The manifest's `filter` block, also printed by `repocurator rules --json`. */
export interface FilterDescription {
  readonly rules: readonly RuleDescription[];
}

export function describeFilter(config: FilterConfig): FilterDescription {
  const disabled: ReadonlySet<string> = config.disabled;
  return {
    rules: TABLE.map((rule) => ({
      id: rule.id,
      stage: rule.stage,
      enabled: !disabled.has(rule.id),
      switchable: rule.switchable,
      params: Object.fromEntries(Object.keys(rule.params).map((key) => [snake(key), config.params[key as ParamKey]])),
      ...(rule.details === undefined ? {} : { details: rule.details }),
      reason: rule.reason,
    })),
  };
}
