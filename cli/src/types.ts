declare const brand: unique symbol;
export type Brand<T, B extends string> = T & { readonly [brand]: B };

/** "owner/name". After metadata resolution it is GitHub's canonical `full_name` casing. */
export type RepoSlug = Brand<string, "RepoSlug">;
/** 40 lowercase hex chars, from `git rev-parse`. */
export type CommitSha = Brand<string, "CommitSha">;
/** 64 lowercase hex chars. */
export type Sha256Hex = Brand<string, "Sha256Hex">;
/** Repo-relative path with "/" separators and no "", "." or ".." segments. */
export type RelPath = Brand<string, "RelPath">;
/** 32 lowercase hex chars, a pure function of (repo, commit, path). */
export type RecordId = Brand<string, "RecordId">;
/** SPDX license id in GitHub's casing, e.g. "MIT", "Apache-2.0". */
export type SpdxId = Brand<string, "SpdxId">;

export type Result<T, E = string> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

/** "unrepresentable" is a path that is not valid UTF-8. */
export type EntryKind = "file" | "symlink" | "submodule" | "unrepresentable";

/** A repo plus an optional branch or tag, written `owner/name@ref`. */
export interface RepoRef {
  readonly slug: RepoSlug;
  readonly ref: string | null;
}

const SLUG = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;
const BAD_REF = /[\s~^:?*[\\\x00-\x1f\x7f]|\.\.|@\{|^-|^\/|\/$|\.lock$/;

/** Accepts `owner/name`, `owner/name@ref`, and the same behind `https://github.com/`. */
export function parseRepoRef(input: string): Result<RepoRef> {
  const text = input.trim().replace(/^(?:https?:\/\/)?github\.com\//i, "");
  const at = text.indexOf("@");
  const match = SLUG.exec(at < 0 ? text : text.slice(0, at));
  const ref = at < 0 ? null : text.slice(at + 1);
  if (match === null || match[1] === "." || match[1] === ".." || match[2] === "." || match[2] === "..") {
    return { ok: false, error: `expected owner/name or owner/name@ref, got "${input}"` };
  }
  if (ref !== null && (ref === "" || BAD_REF.test(ref))) {
    return { ok: false, error: `"${ref}" is not a valid branch or tag name in "${input}"` };
  }
  return { ok: true, value: { slug: `${match[1]}/${match[2]}` as RepoSlug, ref } };
}

export function parseCommitSha(input: string): CommitSha {
  const sha = input.trim();
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`expected a 40-character commit sha, got "${sha}"`);
  return sha as CommitSha;
}

export function parseRelPath(input: string): RelPath {
  if (input.split("/").some((segment) => segment === "" || segment === "." || segment === "..")) {
    throw new Error(`not a repository-relative path: ${JSON.stringify(input)}`);
  }
  return input as RelPath;
}

/** Case-insensitive comparison key for SPDX ids from `--license`. */
export function spdxKey(id: string): string {
  return id.toLowerCase();
}

/**
 * Orders strings by Unicode code point, which equals UTF-8 byte order and git's tree order.
 * Plain `<` on JS strings compares UTF-16 code units, which puts astral characters before
 * U+E000..U+FFFF, and `localeCompare` depends on the ICU locale.
 */
export function compareCodepoints(a: string, b: string): number {
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const x = a.charCodeAt(i);
    const y = b.charCodeAt(i);
    if (x === y) continue;
    const xSurrogate = x >= 0xd800 && x <= 0xdfff;
    const ySurrogate = y >= 0xd800 && y <= 0xdfff;
    if (xSurrogate !== ySurrogate) return xSurrogate ? 1 : -1;
    return x - y;
  }
  return a.length - b.length;
}
