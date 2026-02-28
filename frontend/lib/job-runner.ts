import { spawn } from "child_process";
import { promises as fs } from "fs";
import path from "path";
import { createAdminClient } from "@/utils/supabase/admin";

type JobRow = {
  id: string;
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
const WORK_ROOT = process.env.JOB_WORKSPACE_DIR || path.join(process.cwd(), ".job-workspace");

function nowIso() {
  return new Date().toISOString();
}

function sanitizeRepoName(repo: string) {
  return repo.replace(/[^\w.-]/g, "_");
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

async function countFiles(rootDir: string) {
  const stack = [rootDir];
  let fileCount = 0;
  while (stack.length > 0) {
    const current = stack.pop()!;
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === ".git" || entry.name === "node_modules" || entry.name === ".next") continue;
        stack.push(full);
      } else if (entry.isFile()) {
        fileCount += 1;
      }
    }
  }
  return fileCount;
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
  if (targets.length === 0) {
    await appendLog(jobId, "error", "No targets found for job.");
    await updateJob(jobId, {
      status: "FAILED",
      progress: 100,
      completed_at: nowIso(),
      error: "No targets found."
    });
    return;
  }

  if (job.status === "CANCELED") {
    await appendLog(jobId, "warn", "Job already canceled before start.");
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
  await appendLog(jobId, "info", `Job started with ${targets.length} target(s).`);

  const jobDir = path.join(WORK_ROOT, jobId);
  await fs.mkdir(jobDir, { recursive: true });

  let successCount = 0;
  let failedCount = 0;
  const warnings: string[] = [];
  const shallowClone = job.config?.shallow_clone !== false;
  const branch = job.config?.branch;

  try {
    for (let index = 0; index < targets.length; index += 1) {
      const currentStatus = await getJobStatus(jobId);
      if (currentStatus === "CANCELED") {
        await appendLog(jobId, "warn", "Job canceled by user.");
        await updateJob(jobId, {
          status: "CANCELED",
          completed_at: nowIso(),
          progress: 100,
          current_step: "canceled"
        });
        return;
      }

      const target = targets[index];
      const repoSlug = sanitizeRepoName(target.repo_full_name);
      const destination = path.join(jobDir, `${index + 1}_${repoSlug}`);

      await updateTarget(target.id, { status: "CLONING", started_at: nowIso() });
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
        const files = await countFiles(destination);
        await appendLog(jobId, "info", `${target.repo_full_name}: indexed ${files} files.`);

        await updateTarget(target.id, {
          status: "COMPLETED",
          file_count: files,
          completed_at: nowIso()
        });
        successCount += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown clone error.";
        await appendLog(jobId, "error", `${target.repo_full_name}: ${message}`);
        await updateTarget(target.id, {
          status: "FAILED",
          error: message,
          completed_at: nowIso()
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
      })
      .finally(() => {
        runningJobs.delete(jobId);
      });
  }, 0);
}
