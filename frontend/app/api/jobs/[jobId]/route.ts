import { NextResponse } from "next/server";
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

  const { data: job, error: jobError } = await supabase
    .from("jobs")
    .select("*")
    .eq("id", params.jobId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (jobError) {
    if (jobError.message.includes("does not exist")) {
      return NextResponse.json(
        { error: "Jobs table not configured. Create the jobs table in Supabase." },
        { status: 501 }
      );
    }
    return NextResponse.json({ error: "Failed to fetch job." }, { status: 500 });
  }
  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  const { data: targets, error: targetError } = await supabase
    .from("job_targets")
    .select("*")
    .eq("job_id", params.jobId)
    .order("position", { ascending: true });

  if (targetError && !targetError.message.includes("does not exist")) {
    return NextResponse.json({ error: "Failed to fetch job targets." }, { status: 500 });
  }

  const completed = (targets ?? []).filter((target) => target.status === "COMPLETED").length;
  const failed = (targets ?? []).filter((target) => target.status === "FAILED").length;

  return NextResponse.json({
    job,
    targets: targets ?? [],
    summary: {
      total: (targets ?? []).length,
      completed,
      failed
    }
  });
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

  return NextResponse.json({ success: true });
}
