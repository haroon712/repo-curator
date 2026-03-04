import { NextResponse } from "next/server";
import { cacheAside } from "@/lib/cache/cache-aside";
import { cacheKeys } from "@/lib/cache/keys";
import { getJobsCacheVersion } from "@/lib/cache/jobs-cache";
import { clampNumber } from "@/lib/api";
import { createClient } from "@/utils/supabase/server";

type Params = {
  params: {
    jobId: string;
  };
};

export async function GET(request: Request, { params }: Params) {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { data: job, error: jobError } = await supabase
    .from("jobs")
    .select("id")
    .eq("id", params.jobId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (jobError) {
    return NextResponse.json({ error: "Failed to load job." }, { status: 500 });
  }
  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  const url = new URL(request.url);
  const limitRaw = url.searchParams.get("limit");
  const beforeRaw = url.searchParams.get("before");
  const afterRaw = url.searchParams.get("after");

  let limit = 200;
  if (limitRaw !== null) {
    const parsed = Number.parseInt(limitRaw, 10);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      return NextResponse.json(
        { error: "Invalid request parameters.", field_errors: { limit: "limit must be a positive integer." } },
        { status: 400 }
      );
    }
    limit = clampNumber(parsed, 1, 500);
  }

  let before: number | null = null;
  if (beforeRaw) {
    before = Number.parseInt(beforeRaw, 10);
    if (!Number.isInteger(before) || before <= 0) {
      return NextResponse.json(
        { error: "Invalid request parameters.", field_errors: { before: "before must be a positive integer id." } },
        { status: 400 }
      );
    }
  }

  let after: number | null = null;
  if (afterRaw) {
    after = Number.parseInt(afterRaw, 10);
    if (!Number.isInteger(after) || after <= 0) {
      return NextResponse.json(
        { error: "Invalid request parameters.", field_errors: { after: "after must be a positive integer id." } },
        { status: 400 }
      );
    }
  }

  const cacheVersion = await getJobsCacheVersion(user.id);
  const fingerprint = `limit:${limit}:before:${before ?? "none"}:after:${after ?? "none"}`;

  try {
    const payload = await cacheAside({
      key: cacheKeys.jobLogs(user.id, params.jobId, fingerprint, cacheVersion),
      ttlSeconds: 10,
      loader: async () => {
        let query = supabase
          .from("job_logs")
          .select("id,level,message,created_at")
          .eq("job_id", params.jobId);

        if (before !== null) {
          query = query.lt("id", before);
        }

        if (after !== null) {
          query = query.gt("id", after);
        }

        const { data, error } = await query.order("id", { ascending: true }).limit(limit);
        if (error) {
          if (error.message.includes("does not exist")) {
            throw new Error("JOB_LOGS_TABLE_MISSING");
          }
          throw new Error("JOB_LOGS_FETCH_FAILED");
        }

        const logs = data ?? [];
        return {
          items: logs,
          next_after: logs.length > 0 ? logs[logs.length - 1].id : null
        };
      }
    });

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "private, max-age=0, s-maxage=10, stale-while-revalidate=30"
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === "JOB_LOGS_TABLE_MISSING") {
      return NextResponse.json(
        { error: "job_logs table not configured. Create the job_logs table in Supabase." },
        { status: 501 }
      );
    }
    return NextResponse.json({ error: "Failed to fetch logs." }, { status: 500 });
  }
}
