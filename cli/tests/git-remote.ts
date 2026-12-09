// A local bare repo cloned over file:// and a fake GitHub client, so tests that run real
// git need no network. Used by the e2e and ui tests.

import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { LicenseInfo } from "../src/curate.ts";
import type { GitHubClient } from "../src/github.ts";
import type { RepoSlug } from "../src/types.ts";
import { CASES, filesOf, materialize, type FixtureFiles } from "./fixture.ts";

export interface FixtureRemote {
  /** Pass as `createGit({ remoteBase })`. */
  readonly remoteBase: string;
  /** Commit of `main`, which holds the defect cases. */
  readonly head: string;
  /** Commit of tag `v1`, which holds one README. */
  readonly tagged: string;
}

/** Runs git isolated from the user's config, so the fixture is the same on every machine. */
function git(configDir: string, args: readonly string[], env: Record<string, string>, input?: Uint8Array): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("git", args, {
      env: { ...process.env, ...env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(configDir, "empty.gitconfig") },
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(stdout.trim()) : reject(new Error(`git ${args.join(" ")}: ${stderr}`))));
    child.stdin.end(input);
  });
}

/**
 * One `git fast-import` stream per fixture: blobs, then a root commit on `ref`. Plumbing
 * only, so a symlink entry needs no Windows privilege and nothing is ever checked out.
 */
function fastImportStream(ref: string, files: FixtureFiles, firstMark: number): Buffer[] {
  const parts: Buffer[] = [];
  const modes: string[] = [];
  let mark = firstMark;
  for (const [filePath, file] of Object.entries(files)) {
    if (typeof file === "object" && "unreadable" in file) throw new Error(`${filePath} cannot live in a git tree`);
    const isLink = typeof file === "object" && "symlinkTo" in file;
    const bytes = isLink ? new TextEncoder().encode(file.symlinkTo) : materialize(file);
    parts.push(Buffer.from(`blob\nmark :${mark}\ndata ${bytes.length}\n`), Buffer.from(bytes), Buffer.from("\n"));
    modes.push(`M ${isLink ? "120000" : "100644"} :${mark} ${filePath}\n`);
    mark++;
  }
  const who = "fixture <fixture@example.test> 1767225600 +0000";
  parts.push(Buffer.from(`commit ${ref}\nauthor ${who}\ncommitter ${who}\ndata 7\nfixture\n${modes.join("")}\n`));
  return parts;
}

/** `<dir>/acme/defects.git` with `main` holding the defect cases and tag `v1` holding one file. */
export async function bareFixtureRemote(dir: string): Promise<FixtureRemote> {
  await fs.writeFile(path.join(dir, "empty.gitconfig"), "");
  const gitDir = path.join(dir, "acme", "defects.git");
  await git(dir, ["init", "--bare", "--quiet", "-b", "main", gitDir], {});
  const stream = Buffer.concat([
    ...fastImportStream("refs/heads/main", filesOf(CASES, { gitOnly: true }), 1),
    ...fastImportStream("refs/tags/v1", { "README.md": "# v1\n" }, 1000),
  ]);
  await git(dir, ["fast-import", "--quiet"], { GIT_DIR: gitDir }, stream);
  return {
    remoteBase: `${pathToFileURL(dir).href}/`,
    head: await git(dir, ["rev-parse", "refs/heads/main"], { GIT_DIR: gitDir }),
    tagged: await git(dir, ["rev-parse", "refs/tags/v1"], { GIT_DIR: gitDir }),
  };
}

export function fakeGitHub(licenses: Record<string, LicenseInfo>): GitHubClient & { calls: string[] } {
  const calls: string[] = [];
  return {
    authenticated: true,
    calls,
    async getRepo(slug: RepoSlug, ref: string | null) {
      calls.push(ref === null ? slug : `${slug}@${ref}`);
      const license = licenses[slug];
      if (license === undefined) throw new Error("GitHub API: Not Found (HTTP 404)");
      return { fullName: slug, defaultBranch: "main", license };
    },
    rateLimit: async () => null,
    whoami: async () => ({ login: "fixture" }),
  };
}
