import { NextResponse } from "next/server";
import { cacheAside } from "@/lib/cache/cache-aside";
import { cacheKeys } from "@/lib/cache/keys";
import { getJobsCacheVersion, invalidateJobsCache } from "@/lib/cache/jobs-cache";
import { createClient } from "@/utils/supabase/server";

type Params = {
  params: {
    jobId: string;
  };
};

const CANCELABLE = new Set(["QUEUED", "CLONING", "EXTRACTING"]);

export async function GET(_request: Request, { params }: Params) {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const cacheVersion = await getJobsCacheVersion(user.id);
  const cacheKey = cacheKeys.jobDetail(user.id, params.jobId, cacheVersion);

  try {
    const payload = await cacheAside({
      key: cacheKey,
      ttlSeconds: 15,
      loader: async () => {
        const { data: job, error: jobError } = await supabase
          .from("jobs")
          .select(
            "id,status,progress,current_repo,current_step,error,created_at,started_at,completed_at,target_count"
          )
          .eq("id", params.jobId)
          .eq("owner_id", user.id)
          .maybeSingle();

        if (jobError) {
          if (jobError.message.includes("does not exist")) {
            throw new Error("JOBS_TABLE_MISSING");
          }
          throw new Error("JOB_FETCH_FAILED");
        }
        if (!job) {
          throw new Error("JOB_NOT_FOUND");
        }

        const { data: targets, error: targetError } = await supabase
          .from("job_targets")
          .select("id,repo_full_name,status,file_count,error")
          .eq("job_id", params.jobId)
          .order("position", { ascending: true });

        if (targetError && !targetError.message.includes("does not exist")) {
          throw new Error("TARGETS_FETCH_FAILED");
        }

        const targetRows = targets ?? [];
        const completed = targetRows.filter((target) => target.status === "COMPLETED").length;
        const failed = targetRows.filter((target) => target.status === "FAILED").length;

        return {
          job,
          targets: targetRows,
          summary: {
            total: targetRows.length,
            completed,
            failed
          }
        };
      }
    });

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "private, max-age=0, s-maxage=15, stale-while-revalidate=30"
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === "JOBS_TABLE_MISSING") {
      return NextResponse.json(
        { error: "Jobs table not configured. Create the jobs table in Supabase." },
        { status: 501 }
      );
    }
    if (error instanceof Error && error.message === "JOB_NOT_FOUND") {
      return NextResponse.json({ error: "Job not found." }, { status: 404 });
    }
    if (error instanceof Error && error.message === "TARGETS_FETCH_FAILED") {
      return NextResponse.json({ error: "Failed to fetch job targets." }, { status: 500 });
    }
    return NextResponse.json({ error: "Failed to fetch job." }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: Params) {
  const body = (await request.json().catch(() => null)) as { action?: string } | null;
  if (!body || body.action !== "cancel") {
    return NextResponse.json({ error: "Only { action: 'cancel' } is supported." }, { status: 400 });
  }

  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { data: job, error: getError } = await supabase
    .from("jobs")
    .select("id,status")
    .eq("id", params.jobId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (getError) {
    return NextResponse.json({ error: "Failed to load job." }, { status: 500 });
  }
  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  if (!CANCELABLE.has(job.status)) {
    return NextResponse.json(
      { error: `Job in status ${job.status} cannot be canceled.` },
      { status: 409 }
    );
  }

  const completedAt = new Date().toISOString();
  const { error: updateError } = await supabase
    .from("jobs")
    .update({
      status: "CANCELED",
      completed_at: completedAt,
      current_step: "canceled",
      progress: 100,
      last_heartbeat_at: completedAt,
      updated_at: completedAt
    })
    .eq("id", params.jobId)
    .eq("owner_id", user.id);

  if (updateError) {
    return NextResponse.json({ error: "Failed to cancel job." }, { status: 500 });
  }

  await supabase.from("job_logs").insert({
    job_id: params.jobId,
    level: "warn",
    message: "Cancellation requested by user."
  });
  await invalidateJobsCache(user.id);

  return NextResponse.json({ success: true });
}
