import { NextResponse } from "next/server";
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
  const offsetRaw = url.searchParams.get("offset");
  const repo = url.searchParams.get("repo")?.trim();
  const query = url.searchParams.get("q")?.trim();
  const fileIdRaw = url.searchParams.get("file_id");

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

  let offset = 0;
  if (offsetRaw !== null) {
    const parsed = Number.parseInt(offsetRaw, 10);
    if (!Number.isInteger(parsed) || parsed < 0) {
      return NextResponse.json(
        { error: "Invalid request parameters.", field_errors: { offset: "offset must be a non-negative integer." } },
        { status: 400 }
      );
    }
    offset = parsed;
  }

  if (fileIdRaw !== null) {
    const fileId = Number.parseInt(fileIdRaw, 10);
    if (!Number.isInteger(fileId) || fileId <= 0) {
      return NextResponse.json(
        { error: "Invalid request parameters.", field_errors: { file_id: "file_id must be a positive integer." } },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("scraped_files")
      .select(
        "id,repo_full_name,file_path,file_ext,byte_size,content,content_truncated,content_sha256,created_at,updated_at"
      )
      .eq("id", fileId)
      .eq("job_id", params.jobId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (error) {
      if (error.message.includes("does not exist")) {
        return NextResponse.json(
          { error: "scraped_files table not configured. Apply the latest jobs schema in Supabase." },
          { status: 501 }
        );
      }
      return NextResponse.json({ error: "Failed to fetch scraped file." }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Scraped file not found." }, { status: 404 });
    }

    return NextResponse.json({ item: data });
  }

  let filesQuery = supabase
    .from("scraped_files")
    .select(
      "id,repo_full_name,file_path,file_ext,byte_size,content_truncated,content_sha256,created_at,updated_at"
    )
    .eq("job_id", params.jobId)
    .eq("owner_id", user.id);

  if (repo) {
    filesQuery = filesQuery.eq("repo_full_name", repo);
  }
  if (query) {
    filesQuery = filesQuery.ilike("file_path", `%${query}%`);
  }

  const { data, error } = await filesQuery
    .order("repo_full_name", { ascending: true })
    .order("file_path", { ascending: true })
    .range(offset, offset + limit - 1);

  if (error) {
    if (error.message.includes("does not exist")) {
      return NextResponse.json(
        { error: "scraped_files table not configured. Apply the latest jobs schema in Supabase." },
        { status: 501 }
      );
    }
    return NextResponse.json({ error: "Failed to fetch scraped files." }, { status: 500 });
  }

  return NextResponse.json({
    items: data ?? [],
    limit,
    offset
  });
}
