// DatasetSink on the filesystem. After a committed run the directory holds:
//
//   manifest.json                        written last: the single commit point
//   data-00000-3f9a0c41d2e87b15.jsonl    shards named by their content hash
//   skipped-5e0b2d9c1a7f3e48.jsonl       one line per skipped entry
//
// Content-addressed names mean a run never overwrites a file the current manifest lists
// with different bytes, so the only visible transition is the manifest rename, which is
// atomic on NTFS and POSIX alike. A rerun over the same inputs renames identical files
// onto themselves, and GC deletes nothing.

import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import type { FileHandle } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { DatasetSink } from "./curate.ts";
import {
  FORMATS, MANIFEST_FILE, encodeSkip,
  type DatasetRecord, type Manifest, type OutputFormat, type OutputSummary, type ShardInfo, type SkipEntry,
} from "./dataset.ts";
import type { Sha256Hex } from "./types.ts";

export interface ShardSinkOptions {
  readonly dir: string;
  readonly format: OutputFormat;
  /** Upper bound per shard. A single record larger than this gets a shard to itself. */
  readonly shardBytes: number;
}

const LOCK_FILE = ".repocurator.lock";
const STAGING_PREFIX = ".repocurator-staging-";
/** GC only ever deletes names like these. Anything else in the directory is left alone. */
const OWNED_FILE = /^(?:data-\d{5,}-[0-9a-f]{16}\.(?:jsonl|txt)|skipped-[0-9a-f]{16}\.jsonl)$/;
const WRITE_BUFFER_BYTES = 1 << 20;

/**
 * Takes the directory's lock, removes staging left by crashed runs, and stages inside
 * the output directory so every rename stays on one volume.
 */
export async function openShardSink(options: ShardSinkOptions): Promise<DatasetSink> {
  await fs.mkdir(options.dir, { recursive: true });
  const lockPath = path.join(options.dir, LOCK_FILE);
  await takeLock(lockPath);
  try {
    for (const name of await fs.readdir(options.dir)) {
      if (name.startsWith(STAGING_PREFIX)) await removeDir(path.join(options.dir, name));
    }
    const staging = await fs.mkdtemp(path.join(options.dir, STAGING_PREFIX));
    return new ShardSink(options, staging, lockPath);
  } catch (error) {
    await fs.rm(lockPath, { force: true });
    throw error;
  }
}

/** Two runs into one directory would each GC the other's shards. A dead pid's lock is taken over. */
async function takeLock(lockPath: string): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await fs.writeFile(lockPath, `${JSON.stringify({ pid: process.pid })}\n`, { flag: "wx" });
      return;
    } catch (error) {
      if (codeOf(error) !== "EEXIST") throw error;
    }
    const holder = await readLockPid(lockPath);
    if (holder !== null && isAlive(holder)) {
      throw new Error(`${path.dirname(lockPath)} is in use by another repocurator run (pid ${holder}); delete ${lockPath} if that process is gone`);
    }
    await fs.rm(lockPath, { force: true });
  }
  throw new Error(`could not take ${lockPath}: another run took it first`);
}

async function readLockPid(lockPath: string): Promise<number | null> {
  try {
    const pid: unknown = JSON.parse(await fs.readFile(lockPath, "utf8")).pid;
    return typeof pid === "number" && Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return codeOf(error) === "EPERM";
  }
}

/** An append-only staging file that hashes as it writes and is named by its hash when sealed. */
class SealableFile {
  readonly #path: string;
  readonly #hash = createHash("sha256");
  #handle: FileHandle | null = null;
  #buffered: string[] = [];
  #bufferedBytes = 0;
  bytes = 0;
  lines = 0;

  constructor(stagingPath: string) {
    this.#path = stagingPath;
  }

  async write(line: string): Promise<void> {
    const size = Buffer.byteLength(line, "utf8");
    this.#hash.update(line, "utf8");
    this.#buffered.push(line);
    this.#bufferedBytes += size;
    this.bytes += size;
    this.lines++;
    if (this.#bufferedBytes >= WRITE_BUFFER_BYTES) await this.#flush();
  }

  async seal(nameFor: (sha256: Sha256Hex) => string): Promise<{ file: string; bytes: number; lines: number; sha256: Sha256Hex }> {
    await this.#flush();
    const handle = this.#handle!;
    this.#handle = null;
    await handle.sync();
    await handle.close();
    const sha256 = this.#hash.digest("hex") as Sha256Hex;
    const file = nameFor(sha256);
    await fs.rename(this.#path, path.join(path.dirname(this.#path), file));
    return { file, bytes: this.bytes, lines: this.lines, sha256 };
  }

  async discard(): Promise<void> {
    const handle = this.#handle;
    this.#handle = null;
    await handle?.close();
  }

  async #flush(): Promise<void> {
    this.#handle ??= await fs.open(this.#path, "w");
    if (this.#buffered.length === 0) return;
    const chunk = this.#buffered.join("");
    this.#buffered = [];
    this.#bufferedBytes = 0;
    await this.#handle.writeFile(chunk, "utf8");
  }
}

class ShardSink implements DatasetSink {
  readonly #options: ShardSinkOptions;
  readonly #staging: string;
  readonly #lockPath: string;
  readonly #sealed: ShardInfo[] = [];
  #current: SealableFile | null = null;
  #ledger: SealableFile | null = null;
  #committing = false;
  #cleanup: Promise<void> | null = null;

  constructor(options: ShardSinkOptions, staging: string, lockPath: string) {
    this.#options = options;
    this.#staging = staging;
    this.#lockPath = lockPath;
  }

  async append(record: DatasetRecord): Promise<void> {
    const line = FORMATS[this.#options.format].encode(record);
    const size = Buffer.byteLength(line, "utf8");
    if (this.#current !== null && this.#current.bytes > 0 && this.#current.bytes + size > this.#options.shardBytes) {
      await this.#sealCurrent();
    }
    this.#current ??= new SealableFile(path.join(this.#staging, `part-${this.#sealed.length}`));
    await this.#current.write(line);
  }

  async noteSkip(entry: SkipEntry): Promise<void> {
    this.#ledger ??= new SealableFile(path.join(this.#staging, "skipped.part"));
    await this.#ledger.write(encodeSkip(entry));
  }

  /**
   * Seals everything, moves shards and the ledger into the directory, then writes and
   * renames manifest.json. A crash before that rename leaves the old manifest and every
   * file it lists intact; the new files are unlisted orphans that the next run's GC removes.
   */
  async commit(finalize: (output: OutputSummary) => Manifest): Promise<Manifest> {
    if (this.#committing || this.#cleanup !== null) throw new Error("dataset sink already committed or aborted");
    this.#committing = true;
    const { dir, format } = this.#options;
    if (this.#current !== null) await this.#sealCurrent();
    const ledger = this.#ledger === null ? null : await this.#ledger.seal((sha) => `skipped-${sha.slice(0, 16)}.jsonl`);
    this.#ledger = null;

    const published = new Set([...this.#sealed.map((shard) => shard.file), ...(ledger === null ? [] : [ledger.file])]);
    for (const file of published) await renameWithRetry(path.join(this.#staging, file), path.join(dir, file));

    const manifest = finalize({
      format,
      shards: [...this.#sealed],
      skip_ledger: ledger?.file ?? null,
      dataset_digest: createHash("sha256").update(this.#sealed.map((shard) => shard.sha256).join("\n")).digest("hex") as Sha256Hex,
    });
    const staged = path.join(this.#staging, MANIFEST_FILE);
    const handle = await fs.open(staged, "w");
    try {
      await handle.writeFile(`${JSON.stringify(manifest, null, 2)}\n`, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
    await renameWithRetry(staged, path.join(dir, MANIFEST_FILE));

    for (const name of await fs.readdir(dir)) {
      if (OWNED_FILE.test(name) && !published.has(name)) await fs.rm(path.join(dir, name), { force: true });
    }
    await this.#release();
    return manifest;
  }

  async abort(): Promise<void> {
    await this.#current?.discard();
    await this.#ledger?.discard();
    await this.#release();
  }

  #release(): Promise<void> {
    return (this.#cleanup ??= (async () => {
      await removeDir(this.#staging);
      await fs.rm(this.#lockPath, { force: true });
    })());
  }

  async #sealCurrent(): Promise<void> {
    const current = this.#current!;
    this.#current = null;
    const index = this.#sealed.length;
    const ext = FORMATS[this.#options.format].ext;
    const sealed = await current.seal((sha) => `data-${String(index).padStart(5, "0")}-${sha.slice(0, 16)}.${ext}`);
    this.#sealed.push({ file: sealed.file, records: sealed.lines, bytes: sealed.bytes, sha256: sealed.sha256 });
  }
}

/** Antivirus and the search indexer briefly hold fresh files open on Windows. */
async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (error) {
      const code = codeOf(error);
      if (attempt >= 8 || (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES")) throw error;
      await sleep(250);
    }
  }
}

async function removeDir(dir: string): Promise<void> {
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

function codeOf(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error ? String(error.code) : undefined;
}
