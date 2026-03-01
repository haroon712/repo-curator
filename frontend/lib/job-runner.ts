import { spawn } from "child_process";
import { createHash } from "crypto";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { createAdminClient } from "@/utils/supabase/admin";

type JobRow = {
  id: string;
  owner_id: string;
  status: string;
  config: {
    branch?: string;
    shallow_clone?: boolean;
    output_format?: string;
  } | null;
};

type JobTargetRow = {
  id: number;
  job_id: string;
  repo_full_name: string;
  position: number;
  status: string;
};

const runningJobs = new Set<string>();
const WORK_ROOT = process.env.JOB_WORKSPACE_DIR || path.join(os.tmpdir(), "repo-curator-job-workspace");
const MAX_FILE_CONTENT_BYTES = parsePositiveInt(process.env.JOB_MAX_FILE_CONTENT_BYTES, 200_000);
const MAX_FILE_READ_BYTES = parsePositiveInt(process.env.JOB_MAX_FILE_READ_BYTES, 2_000_000);
const UPSERT_BATCH_SIZE = 200;
const SKIP_DIR_NAMES = new Set([
  ".git",
  ".next",
  "node_modules",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  ".tox",
  ".venv",
  "venv",
  "env",
  "site-packages",
  "dist",
  "build",
  "coverage"
]);
const SKIP_EXACT_FILE_NAMES = new Set([
  ".ds_store",
  "thumbs.db",
  ".python-version",
  ".envrc"
]);
const SKIP_FILE_SUFFIXES = [".pyc", ".pyo", ".pyd"];

function nowIso() {
  return new Date().toISOString();
}

function parsePositiveInt(value: string | undefined, fallback: number) {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) return fallback;
  return parsed;
}

function sanitizeRepoName(repo: string) {
  return repo.replace(/[^\w.-]/g, "_");
}

function normalizeDbPath(value: string) {
  return value.replace(/\\/g, "/");
}

function shouldSkipDirectory(name: string) {
  return SKIP_DIR_NAMES.has(name.toLowerCase());
}

function shouldSkipFile(filePath: string) {
  const normalized = normalizeDbPath(filePath).toLowerCase();
  const basename = path.basename(normalized);
  if (basename === ".env" || basename.startsWith(".env.")) return true;
  if (SKIP_EXACT_FILE_NAMES.has(basename)) return true;
  if (SKIP_FILE_SUFFIXES.some((suffix) => basename.endsWith(suffix))) return true;
  return false;
}

function isLikelyBinary(buffer: Buffer) {
  if (buffer.length === 0) return false;
  const sampleLength = Math.min(buffer.length, 8192);
  let suspicious = 0;
  for (let index = 0; index < sampleLength; index += 1) {
    const byte = buffer[index];
    if (byte === 0) return true;
    if (byte < 7 || (byte > 14 && byte < 32)) suspicious += 1;
  }
  return suspicious / sampleLength > 0.3;
}

async function ensureScrapeResult(job: JobRow, totalRepos: number) {
  const supabase = createAdminClient();
  try {
    const { data, error } = await supabase
      .from("scrape_results")
      .upsert(
        {
          job_id: job.id,
          owner_id: job.owner_id,
          status: job.status === "CANCELED" ? "CANCELED" : "QUEUED",
          output_format: job.config?.output_format ?? null,
          total_repos: totalRepos
        },
        { onConflict: "job_id" }
      )
      .select("id")
      .single();

    if (error || !data) return null;
    return data.id as string;
  } catch {
    return null;
  }
}

async function updateScrapeResult(scrapeResultId: string | null, patch: Record<string, unknown>) {
  if (!scrapeResultId) return;
  const supabase = createAdminClient();
  await supabase
    .from("scrape_results")
    .update({
      ...patch,
      updated_at: nowIso()
    })
    .eq("id", scrapeResultId);
}

async function updateScrapeResultByJobId(jobId: string, patch: Record<string, unknown>) {
  const supabase = createAdminClient();
  await supabase
    .from("scrape_results")
    .update({
      ...patch,
      updated_at: nowIso()
    })
    .eq("job_id", jobId);
}

async function upsertScrapedRepository(
  scrapeResultId: string | null,
  payload: {
    jobId: string;
    ownerId: string;
    repoFullName: string;
    status: "CLONING" | "COMPLETED" | "FAILED" | "CANCELED";
    fileCount?: number;
    error?: string | null;
    startedAt?: string;
    completedAt?: string;
    metadata?: Record<string, unknown>;
  }
) {
  if (!scrapeResultId) return;

  const supabase = createAdminClient();
  await supabase.from("scraped_repositories").upsert(
    {
      scrape_result_id: scrapeResultId,
      job_id: payload.jobId,
      owner_id: payload.ownerId,
      repo_full_name: payload.repoFullName,
      status: payload.status,
      file_count: payload.fileCount ?? null,
      error: payload.error ?? null,
      started_at: payload.startedAt ?? null,
      completed_at: payload.completedAt ?? null,
      metadata: payload.metadata ?? {}
    },
    { onConflict: "scrape_result_id,repo_full_name" }
  );
}

async function appendLog(jobId: string, level: "info" | "warn" | "error", message: string) {
  const supabase = createAdminClient();
  await supabase.from("job_logs").insert({
    job_id: jobId,
    level,
    message
  });
}

async function updateJob(jobId: string, patch: Record<string, unknown>) {
  const supabase = createAdminClient();
  await supabase
    .from("jobs")
    .update({
      ...patch,
      updated_at: nowIso(),
      last_heartbeat_at: nowIso()
    })
    .eq("id", jobId);
}

async function updateTarget(jobTargetId: number, patch: Record<string, unknown>) {
  const supabase = createAdminClient();
  await supabase.from("job_targets").update(patch).eq("id", jobTargetId);
}

async function getJobAndTargets(jobId: string) {
  const supabase = createAdminClient();
  const { data: job, error: jobError } = await supabase.from("jobs").select("*").eq("id", jobId).single();
  if (jobError || !job) {
    throw new Error(`Failed to fetch job ${jobId}`);
  }

  const { data: targets, error: targetsError } = await supabase
    .from("job_targets")
    .select("*")
    .eq("job_id", jobId)
    .order("position", { ascending: true });

  if (targetsError) {
    throw new Error(`Failed to fetch targets for job ${jobId}`);
  }

  return { job: job as JobRow, targets: (targets ?? []) as JobTargetRow[] };
}

async function getJobStatus(jobId: string) {
  const supabase = createAdminClient();
  const { data, error } = await supabase.from("jobs").select("status").eq("id", jobId).single();
  if (error || !data) return null;
  return data.status as string;
}

type ScrapedFileRow = {
  scrape_result_id: string;
  job_id: string;
  owner_id: string;
  repo_full_name: string;
  file_path: string;
  file_ext: string | null;
  byte_size: number;
  is_selected: boolean;
  content: string | null;
  content_truncated: boolean;
  content_sha256: string | null;
  updated_at: string;
};

async function clearScrapedFilesForRepo(scrapeResultId: string | null, repoFullName: string) {
  if (!scrapeResultId) return;
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("scraped_files")
    .delete()
    .eq("scrape_result_id", scrapeResultId)
    .eq("repo_full_name", repoFullName);
  if (error) {
    throw new Error(`Failed to clear old scraped files: ${error.message}`);
  }
}

async function upsertScrapedFiles(rows: ScrapedFileRow[]) {
  if (rows.length === 0) return;
  const supabase = createAdminClient();
  for (let start = 0; start < rows.length; start += UPSERT_BATCH_SIZE) {
    const batch = rows.slice(start, start + UPSERT_BATCH_SIZE);
    const { error } = await supabase
      .from("scraped_files")
      .upsert(batch, { onConflict: "scrape_result_id,repo_full_name,file_path" });
    if (error) {
      throw new Error(`Failed to persist scraped files: ${error.message}`);
    }
  }
}

async function ingestRepositoryFiles(options: {
  rootDir: string;
  scrapeResultId: string | null;
  jobId: string;
  ownerId: string;
  repoFullName: string;
}) {
  const stack = [options.rootDir];
  const rows: ScrapedFileRow[] = [];
  let discoveredCount = 0;
  let filteredOutCount = 0;
  let binaryCount = 0;
  let oversizedCount = 0;
  let truncatedCount = 0;
  const timestamp = nowIso();

  while (stack.length > 0) {
    const current = stack.pop()!;
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (shouldSkipDirectory(entry.name)) continue;
        stack.push(fullPath);
        continue;
      }
      if (!entry.isFile()) continue;

      discoveredCount += 1;
      const relativePath = normalizeDbPath(path.relative(options.rootDir, fullPath));
      if (shouldSkipFile(relativePath)) {
        filteredOutCount += 1;
        continue;
      }

      const extension = path.extname(relativePath).slice(1).toLowerCase() || null;
      const stat = await fs.stat(fullPath);
      const fileBytes = Number(stat.size);

      if (fileBytes > MAX_FILE_READ_BYTES) {
        oversizedCount += 1;
        if (options.scrapeResultId) {
          rows.push({
            scrape_result_id: options.scrapeResultId,
            job_id: options.jobId,
            owner_id: options.ownerId,
            repo_full_name: options.repoFullName,
            file_path: relativePath,
            file_ext: extension,
            byte_size: fileBytes,
            is_selected: true,
            content: null,
            content_truncated: true,
            content_sha256: null,
            updated_at: timestamp
          });
        }
        continue;
      }

      const buffer = await fs.readFile(fullPath);
      const sha256 = createHash("sha256").update(buffer).digest("hex");
      const isBinary = isLikelyBinary(buffer);
      if (isBinary) binaryCount += 1;

      let content: string | null = null;
      let truncated = false;
      if (!isBinary) {
        if (buffer.length > MAX_FILE_CONTENT_BYTES) {
          content = buffer.subarray(0, MAX_FILE_CONTENT_BYTES).toString("utf8");
          truncated = true;
          truncatedCount += 1;
        } else {
          content = buffer.toString("utf8");
        }
      }

      if (options.scrapeResultId) {
        rows.push({
          scrape_result_id: options.scrapeResultId,
          job_id: options.jobId,
          owner_id: options.ownerId,
          repo_full_name: options.repoFullName,
          file_path: relativePath,
          file_ext: extension,
          byte_size: fileBytes,
          is_selected: true,
          content,
          content_truncated: truncated,
          content_sha256: sha256,
          updated_at: timestamp
        });
      }
    }
  }

  await clearScrapedFilesForRepo(options.scrapeResultId, options.repoFullName);
  await upsertScrapedFiles(rows);

  return {
    discoveredCount,
    filteredOutCount,
    indexedCount: rows.length,
    persistedCount: rows.length,
    binaryCount,
    oversizedCount,
    truncatedCount
  };
}

function runGitClone(options: {
  repoFullName: string;
  destination: string;
  branch?: string;
  shallowClone?: boolean;
  onLog: (line: string, isError?: boolean) => Promise<void>;
}) {
  return new Promise<void>((resolve, reject) => {
    const args = ["clone"];
    if (options.shallowClone !== false) {
      args.push("--depth", "1");
    }
    if (options.branch) {
      args.push("--branch", options.branch, "--single-branch");
    }
    args.push(`https://github.com/${options.repoFullName}.git`, options.destination);

    const child = spawn("git", args, {
      stdio: ["ignore", "pipe", "pipe"]
    });

    child.stdout.on("data", (buffer) => {
      const lines = buffer.toString("utf8").split(/\r?\n/).filter(Boolean);
      for (const line of lines) {
        void options.onLog(line, false);
      }
    });

    child.stderr.on("data", (buffer) => {
      const lines = buffer.toString("utf8").split(/\r?\n/).filter(Boolean);
      for (const line of lines) {
        void options.onLog(line, true);
      }
    });

    child.on("error", (error) => reject(error));
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`git clone failed with exit code ${code}`));
    });
  });
}

async function processJob(jobId: string) {
  const { job, targets } = await getJobAndTargets(jobId);
  const scrapeResultId = await ensureScrapeResult(job, targets.length);

  if (targets.length === 0) {
    await appendLog(jobId, "error", "No targets found for job.");
    await updateJob(jobId, {
      status: "FAILED",
      progress: 100,
      completed_at: nowIso(),
      error: "No targets found."
    });
    await updateScrapeResult(scrapeResultId, {
      status: "FAILED",
      started_at: nowIso(),
      completed_at: nowIso(),
      total_repos: 0,
      successful_repos: 0,
      failed_repos: 0,
      files_total: 0,
      error: "No targets found."
    });
    return;
  }

  if (job.status === "CANCELED") {
    await appendLog(jobId, "warn", "Job already canceled before start.");
    await updateScrapeResult(scrapeResultId, {
      status: "CANCELED",
      started_at: nowIso(),
      completed_at: nowIso(),
      total_repos: targets.length,
      successful_repos: 0,
      failed_repos: 0,
      files_total: 0
    });
    return;
  }

  const startedAt = nowIso();
  await updateJob(jobId, {
    status: "CLONING",
    started_at: startedAt,
    current_step: "cloning",
    progress: 5,
    error: null
  });
  await updateScrapeResult(scrapeResultId, {
    status: "CLONING",
    started_at: startedAt,
    output_format: job.config?.output_format ?? null,
    total_repos: targets.length,
    successful_repos: 0,
    failed_repos: 0,
    files_total: 0,
    error: null
  });
  await appendLog(jobId, "info", `Job started with ${targets.length} target(s).`);

  const jobDir = path.join(WORK_ROOT, jobId);
  await fs.mkdir(jobDir, { recursive: true });

  let successCount = 0;
  let failedCount = 0;
  let filesTotal = 0;
  const warnings: string[] = [];
  const shallowClone = job.config?.shallow_clone !== false;
  const branch = job.config?.branch;

  try {
    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index];
      const currentStatus = await getJobStatus(jobId);
      if (currentStatus === "CANCELED") {
        const canceledAt = nowIso();
        await appendLog(jobId, "warn", "Job canceled by user.");
        await updateJob(jobId, {
          status: "CANCELED",
          completed_at: canceledAt,
          progress: 100,
          current_step: "canceled"
        });
        await upsertScrapedRepository(scrapeResultId, {
          jobId: job.id,
          ownerId: job.owner_id,
          repoFullName: target.repo_full_name,
          status: "CANCELED",
          startedAt: canceledAt,
          completedAt: canceledAt,
          metadata: {
            position: target.position,
            job_target_id: target.id
          }
        });
        await updateScrapeResult(scrapeResultId, {
          status: "CANCELED",
          completed_at: canceledAt,
          successful_repos: successCount,
          failed_repos: failedCount,
          files_total: filesTotal,
          warnings
        });
        return;
      }

      const repoSlug = sanitizeRepoName(target.repo_full_name);
      const destination = path.join(jobDir, `${index + 1}_${repoSlug}`);
      const targetStartedAt = nowIso();

      await updateTarget(target.id, { status: "CLONING", started_at: targetStartedAt });
      await upsertScrapedRepository(scrapeResultId, {
        jobId: job.id,
        ownerId: job.owner_id,
        repoFullName: target.repo_full_name,
        status: "CLONING",
        startedAt: targetStartedAt,
        metadata: {
          position: target.position,
          job_target_id: target.id
        }
      });
      await updateJob(jobId, {
        status: "CLONING",
        current_repo: target.repo_full_name,
        current_step: "cloning",
        progress: Math.max(5, Math.floor((index / targets.length) * 70))
      });
      await appendLog(jobId, "info", `Cloning ${target.repo_full_name}`);

      try {
        await runGitClone({
          repoFullName: target.repo_full_name,
          destination,
          branch,
          shallowClone,
          onLog: async (line, isError) => {
            await appendLog(jobId, isError ? "warn" : "info", `${target.repo_full_name}: ${line}`);
          }
        });

        await updateJob(jobId, {
          status: "EXTRACTING",
          current_step: "extracting",
          progress: Math.max(10, Math.floor(((index + 0.5) / targets.length) * 90))
        });
        const ingestion = await ingestRepositoryFiles({
          rootDir: destination,
          scrapeResultId,
          jobId: job.id,
          ownerId: job.owner_id,
          repoFullName: target.repo_full_name
        });
        await appendLog(
          jobId,
          "info",
          `${target.repo_full_name}: discovered ${ingestion.discoveredCount}, kept ${ingestion.indexedCount} after filters, persisted ${ingestion.persistedCount} records.`
        );
        if (
          ingestion.binaryCount > 0 ||
          ingestion.oversizedCount > 0 ||
          ingestion.truncatedCount > 0 ||
          ingestion.filteredOutCount > 0
        ) {
          await appendLog(
            jobId,
            "warn",
            `${target.repo_full_name}: filtered=${ingestion.filteredOutCount}, binary=${ingestion.binaryCount}, oversized=${ingestion.oversizedCount}, truncated=${ingestion.truncatedCount}.`
          );
        }
        const targetCompletedAt = nowIso();

        await updateTarget(target.id, {
          status: "COMPLETED",
          file_count: ingestion.indexedCount,
          completed_at: targetCompletedAt
        });
        await upsertScrapedRepository(scrapeResultId, {
          jobId: job.id,
          ownerId: job.owner_id,
          repoFullName: target.repo_full_name,
          status: "COMPLETED",
          fileCount: ingestion.indexedCount,
          startedAt: targetStartedAt,
          completedAt: targetCompletedAt,
          metadata: {
            position: target.position,
            job_target_id: target.id,
            discovered_files: ingestion.discoveredCount,
            filtered_files: ingestion.filteredOutCount,
            persisted_files: ingestion.persistedCount,
            binary_files: ingestion.binaryCount,
            oversized_files: ingestion.oversizedCount,
            truncated_files: ingestion.truncatedCount
          }
        });
        successCount += 1;
        filesTotal += ingestion.indexedCount;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown clone error.";
        const targetCompletedAt = nowIso();
        await appendLog(jobId, "error", `${target.repo_full_name}: ${message}`);
        await updateTarget(target.id, {
          status: "FAILED",
          error: message,
          completed_at: targetCompletedAt
        });
        await upsertScrapedRepository(scrapeResultId, {
          jobId: job.id,
          ownerId: job.owner_id,
          repoFullName: target.repo_full_name,
          status: "FAILED",
          error: message,
          startedAt: targetStartedAt,
          completedAt: targetCompletedAt,
          metadata: {
            position: target.position,
            job_target_id: target.id
          }
        });
        failedCount += 1;
        warnings.push(`${target.repo_full_name}: ${message}`);
      }
    }

    if (successCount === 0) {
      await updateJob(jobId, {
        status: "FAILED",
        progress: 100,
        completed_at: nowIso(),
        current_step: "failed",
        error: "All targets failed to clone.",
        warnings
      });
      await updateScrapeResult(scrapeResultId, {
        status: "FAILED",
        completed_at: nowIso(),
        successful_repos: successCount,
        failed_repos: failedCount,
        files_total: filesTotal,
        warnings,
        error: "All targets failed to clone."
      });
      await appendLog(jobId, "error", "Job failed: all targets failed.");
      return;
    }

    await updateJob(jobId, {
      status: "COMPLETED",
      progress: 100,
      completed_at: nowIso(),
      current_step: "finalized",
      warnings,
      error: null
    });
    await updateScrapeResult(scrapeResultId, {
      status: "COMPLETED",
      completed_at: nowIso(),
      successful_repos: successCount,
      failed_repos: failedCount,
      files_total: filesTotal,
      warnings,
      error: null
    });
    await appendLog(
      jobId,
      warnings.length > 0 ? "warn" : "info",
      `Job completed. success=${successCount}, failed=${failedCount}`
    );
  } finally {
    await fs.rm(jobDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export function startJobRunner(jobId: string) {
  if (runningJobs.has(jobId)) return;
  runningJobs.add(jobId);

  setTimeout(() => {
    void processJob(jobId)
      .catch(async (error) => {
        const message = error instanceof Error ? error.message : "Unknown worker error.";
        await appendLog(jobId, "error", `Worker crash: ${message}`).catch(() => undefined);
        await updateJob(jobId, {
          status: "FAILED",
          progress: 100,
          completed_at: nowIso(),
          current_step: "failed",
          error: message
        }).catch(() => undefined);
        await updateScrapeResultByJobId(jobId, {
          status: "FAILED",
          completed_at: nowIso(),
          error: message
        }).catch(() => undefined);
      })
      .finally(() => {
        runningJobs.delete(jobId);
      });
  }, 0);
}
