// Snapshots are read from git's object database, never from a worktree:
//
//   git clone --depth 1 --no-checkout --single-branch --branch <ref> <remote> <dir>
//   git rev-parse --verify HEAD^{commit}      -> commit_sha
//   git ls-tree -r -l -z --full-tree HEAD     -> mode, oid, size and path of every entry
//   git cat-file --batch                      -> blob bytes on demand, one long-lived child
//
// A Windows run therefore reads the same bytes as a POSIX run: no autocrlf rewriting, no
// symlinks turned into text files, no case-colliding paths dropped by NTFS, and no
// reserved names (con.h, aux.c) failing a checkout. Every size is known before any read.

import { spawn, type ChildProcessByStdio } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Readable, Writable } from "node:stream";
import type { Snapshot, TreeEntry } from "./curate.ts";
import { parseCommitSha, parseRelPath, type EntryKind, type RelPath, type RepoSlug } from "./types.ts";

export interface Git {
  /** Shallow-fetches `ref` of `slug` into a fresh temp dir. Closing the snapshot removes it. */
  checkout(request: { readonly slug: RepoSlug; readonly ref: string }): Promise<Snapshot>;
}

export interface GitOptions {
  readonly bin?: string;
  /** The URL is `${remoteBase}${slug}.git`. Tests pass a file:// URL to a local bare repo. */
  readonly remoteBase?: string;
  readonly tmpRoot?: string;
  readonly onStderr?: (line: string) => void;
}

// A private or missing repo must fail, not open a credential prompt or a GUI dialog.
const GIT_ENV = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" };

export function createGit(options: GitOptions = {}): Git {
  const bin = options.bin ?? "git";
  const remoteBase = options.remoteBase ?? "https://github.com/";
  const tmpRoot = options.tmpRoot ?? os.tmpdir();
  const git = (args: readonly string[]) => run(bin, args, options.onStderr);
  return {
    async checkout({ slug, ref }) {
      const tmp = await fs.mkdtemp(path.join(tmpRoot, "repocurator-"));
      const dir = path.join(tmp, "repo");
      try {
        await git(["clone", "--depth", "1", "--no-checkout", "--single-branch", "--branch", ref, "--", `${remoteBase}${slug}.git`, dir]);
        const commitSha = parseCommitSha((await git(["-C", dir, "rev-parse", "--verify", "HEAD^{commit}"])).toString("utf8"));
        const { entries, oidByPath } = parseLsTree(await git(["-C", dir, "ls-tree", "-r", "-l", "-z", "--full-tree", "HEAD"]));
        const reader = new CatFileReader(bin, dir);
        let closing: Promise<void> | null = null;
        return {
          commitSha,
          tree: {
            entries,
            read: (p) => {
              const oid = oidByPath.get(p);
              return oid === undefined ? Promise.reject(new Error(`${p} is not a file in this tree`)) : reader.read(oid);
            },
          },
          close: () => (closing ??= reader.close().finally(() => removeDir(tmp))),
        };
      } catch (error) {
        await removeDir(tmp);
        throw error;
      }
    },
  };
}

const UTF8_PATH = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const LOSSY_PATH = new TextDecoder("utf-8", { ignoreBOM: true });

/**
 * Parses `ls-tree -r -l -z` records: "<mode> SP <type> SP <oid> SP+ <size> TAB <path> NUL".
 * A path that is not valid UTF-8 is kept as kind "unrepresentable" (decoded lossily for
 * display), so it is still counted and ledgered.
 */
function parseLsTree(output: Uint8Array): { entries: TreeEntry[]; oidByPath: Map<RelPath, string> } {
  const buffer = Buffer.from(output.buffer, output.byteOffset, output.byteLength);
  const entries: TreeEntry[] = [];
  const oidByPath = new Map<RelPath, string>();
  let start = 0;
  while (start < buffer.length) {
    let end = buffer.indexOf(0, start);
    if (end < 0) end = buffer.length;
    const tab = buffer.indexOf(0x09, start);
    if (tab < 0 || tab > end) throw new Error(`unexpected git ls-tree output: ${buffer.toString("utf8", start, end)}`);
    const [mode = "", , oid = "", size = ""] = buffer.toString("latin1", start, tab).split(/ +/);
    const rawPath = buffer.subarray(tab + 1, end);
    start = end + 1;

    let text: string;
    let kind: EntryKind;
    try {
      text = UTF8_PATH.decode(rawPath);
      kind = mode === "120000" ? "symlink" : mode === "160000" ? "submodule" : "file";
    } catch {
      text = LOSSY_PATH.decode(rawPath);
      kind = "unrepresentable";
    }
    const entryPath = parseRelPath(text);
    entries.push({ path: entryPath, kind, sizeBytes: kind === "file" ? Number(size) : 0 });
    if (kind === "file") oidByPath.set(entryPath, oid);
  }
  return { entries, oidByPath };
}

interface PendingRead {
  readonly resolve: (bytes: Uint8Array) => void;
  readonly reject: (error: Error) => void;
  body: Buffer | null;
  filled: number;
}

/**
 * Request and response over one `git cat-file --batch` child. Each request writes
 * "<oid>\n" and gets back "<oid> <type> <size>\n", then <size> bytes, then "\n".
 */
class CatFileReader {
  readonly #bin: string;
  readonly #dir: string;
  readonly #queue: PendingRead[] = [];
  #child: ChildProcessByStdio<Writable, Readable, Readable> | null = null;
  #exited: Promise<void> = Promise.resolve();
  #dead: Error | null = null;
  #header: Buffer = Buffer.alloc(0);
  #stderr = "";

  constructor(bin: string, dir: string) {
    this.#bin = bin;
    this.#dir = dir;
  }

  read(oid: string): Promise<Uint8Array> {
    const child = this.#start();
    if (this.#dead !== null) return Promise.reject(this.#dead);
    return new Promise((resolve, reject) => {
      this.#queue.push({ resolve, reject, body: null, filled: 0 });
      child.stdin.write(`${oid}\n`);
    });
  }

  /** Waits for the child to exit, because Windows cannot delete the clone while it runs. */
  async close(): Promise<void> {
    this.#child?.stdin.end();
    await this.#exited;
  }

  #start(): ChildProcessByStdio<Writable, Readable, Readable> {
    if (this.#child !== null) return this.#child;
    const child = spawn(this.#bin, ["-C", this.#dir, "cat-file", "--batch"], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true, env: GIT_ENV });
    child.stdout.on("data", (chunk: Buffer) => this.#onData(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      this.#stderr = (this.#stderr + chunk.toString("utf8")).slice(-2000);
    });
    child.stdin.on("error", () => {});
    this.#exited = new Promise((resolve) => {
      child.on("error", (error) => this.#failAll(new Error(`could not run ${this.#bin}: ${error.message}`)));
      child.on("close", (code) => {
        this.#failAll(new Error(`git cat-file exited with code ${code}: ${this.#stderr.trim()}`));
        resolve();
      });
    });
    this.#child = child;
    return child;
  }

  #onData(chunk: Buffer): void {
    let offset = 0;
    while (offset < chunk.length) {
      const head = this.#queue[0];
      if (head === undefined) return;
      if (head.body === null) {
        const newline = chunk.indexOf(0x0a, offset);
        if (newline < 0) {
          this.#header = Buffer.concat([this.#header, chunk.subarray(offset)]);
          return;
        }
        const header = Buffer.concat([this.#header, chunk.subarray(offset, newline)]).toString("latin1");
        this.#header = Buffer.alloc(0);
        offset = newline + 1;
        const match = /^[0-9a-f]+ blob (\d+)$/.exec(header);
        if (match === null) {
          this.#queue.shift();
          head.reject(new Error(`git cat-file: ${header}`));
          continue;
        }
        head.body = Buffer.allocUnsafe(Number(match[1]));
      }
      if (head.filled < head.body.length) {
        const n = Math.min(head.body.length - head.filled, chunk.length - offset);
        chunk.copy(head.body, head.filled, offset, offset + n);
        head.filled += n;
        offset += n;
        if (head.filled < head.body.length) return;
      }
      if (offset >= chunk.length) return;
      offset += 1;
      this.#queue.shift();
      head.resolve(head.body);
    }
  }

  #failAll(error: Error): void {
    this.#dead ??= error;
    for (const pending of this.#queue.splice(0)) pending.reject(error);
  }
}

function run(bin: string, args: readonly string[], onStderr?: (line: string) => void): Promise<Buffer> {
  const subcommand = args[0] === "-C" ? args[2] : args[0];
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: GIT_ENV });
    const stdout: Buffer[] = [];
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stderr = (stderr + text).slice(-4000);
      if (onStderr) for (const line of text.split(/\r?\n/)) if (line.trim() !== "") onStderr(line.trim());
    });
    child.on("error", (error) => reject(new Error(`could not run ${bin}: ${error.message}`)));
    child.on("close", (code) => {
      if (code === 0) return resolve(Buffer.concat(stdout));
      const detail = stderr.trim().split(/\r?\n/).filter(Boolean).slice(-2).join(" ");
      reject(new Error(`git ${subcommand} failed (exit ${code})${detail === "" ? "" : `: ${detail}`}`));
    });
  });
}

/** Retries because Windows holds pack files briefly after the git child exits. */
async function removeDir(dir: string): Promise<void> {
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
