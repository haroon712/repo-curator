import { NextResponse } from "next/server";
import { clampNumber, parseOptionalBoolean } from "@/lib/api";
import { createClient } from "@/utils/supabase/server";

type Params = {
  params: {
    datasetId: string;
  };
};

type DatasetRef = {
  id: number;
  job_id: string;
  repo_full_name: string;
};

type PatchBody = {
  action?: "set_all" | "set_selected";
  selected?: boolean;
  file_ids?: number[];
};

function parseDatasetId(value: string) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

async function resolveDataset(datasetId: number, userId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("scraped_repositories")
    .select("id,job_id,repo_full_name")
    .eq("id", datasetId)
    .eq("owner_id", userId)
    .eq("status", "COMPLETED")
    .maybeSingle();

  if (error) {
    return { dataset: null, error: "Failed to load dataset.", status: 500 as const };
  }
  if (!data) {
    return { dataset: null, error: "Dataset not found.", status: 404 as const };
  }

  return { dataset: data as DatasetRef, error: null, status: 200 as const };
}

export async function GET(request: Request, { params }: Params) {
  const datasetId = parseDatasetId(params.datasetId);
  if (!datasetId) {
    return NextResponse.json({ error: "Invalid dataset id." }, { status: 400 });
  }

  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const resolved = await resolveDataset(datasetId, user.id);
  if (!resolved.dataset) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status });
  }
  const dataset = resolved.dataset;

  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim();
  const selectedRaw = url.searchParams.get("selected");
  const fileIdRaw = url.searchParams.get("file_id");
  const limitRaw = url.searchParams.get("limit");
  const offsetRaw = url.searchParams.get("offset");

  if (fileIdRaw) {
    const fileId = Number.parseInt(fileIdRaw, 10);
    if (!Number.isInteger(fileId) || fileId <= 0) {
      return NextResponse.json(
        { error: "Invalid request parameters.", field_errors: { file_id: "file_id must be a positive integer." } },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("scraped_files")
      .select("id,file_path,file_ext,byte_size,is_selected,content,content_truncated,content_sha256,updated_at")
      .eq("owner_id", user.id)
      .eq("job_id", dataset.job_id)
      .eq("repo_full_name", dataset.repo_full_name)
      .eq("id", fileId)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: "Failed to load file preview." }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
    return NextResponse.json({ item: data });
  }

  let limit = 1000;
  if (limitRaw !== null) {
    const parsed = Number.parseInt(limitRaw, 10);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      return NextResponse.json(
        { error: "Invalid request parameters.", field_errors: { limit: "limit must be a positive integer." } },
        { status: 400 }
      );
    }
    limit = clampNumber(parsed, 1, 2000);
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

  let selectedFilter: boolean | undefined;
  if (selectedRaw !== null) {
    selectedFilter = parseOptionalBoolean(selectedRaw);
    if (selectedFilter === undefined) {
      return NextResponse.json(
        { error: "Invalid request parameters.", field_errors: { selected: "selected must be a boolean." } },
        { status: 400 }
      );
    }
  }

  let filesQuery = supabase
    .from("scraped_files")
    .select("id,file_path,file_ext,byte_size,is_selected,content_truncated,updated_at")
    .eq("owner_id", user.id)
    .eq("job_id", dataset.job_id)
    .eq("repo_full_name", dataset.repo_full_name);

  if (query) {
    filesQuery = filesQuery.ilike("file_path", `%${query}%`);
  }
  if (selectedFilter !== undefined) {
    filesQuery = filesQuery.eq("is_selected", selectedFilter);
  }

  const { data, error } = await filesQuery
    .order("file_path", { ascending: true })
    .range(offset, offset + limit - 1);

  if (error) {
    return NextResponse.json({ error: "Failed to load dataset files." }, { status: 500 });
  }

  const [{ count: selectedCount }, { count: totalCount }] = await Promise.all([
    supabase
      .from("scraped_files")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("job_id", dataset.job_id)
      .eq("repo_full_name", dataset.repo_full_name)
      .eq("is_selected", true),
    supabase
      .from("scraped_files")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("job_id", dataset.job_id)
      .eq("repo_full_name", dataset.repo_full_name)
  ]);

  return NextResponse.json({
    items: data ?? [],
    limit,
    offset,
    selected_count: selectedCount ?? 0,
    total_count: totalCount ?? 0
  });
}

export async function PATCH(request: Request, { params }: Params) {
  const datasetId = parseDatasetId(params.datasetId);
  if (!datasetId) {
    return NextResponse.json({ error: "Invalid dataset id." }, { status: 400 });
  }

  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const resolved = await resolveDataset(datasetId, user.id);
  if (!resolved.dataset) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status });
  }
  const dataset = resolved.dataset;

  const body = (await request.json().catch(() => null)) as PatchBody | null;
  if (!body || !body.action) {
    return NextResponse.json({ error: "Missing action." }, { status: 400 });
  }

  if (typeof body.selected !== "boolean") {
    return NextResponse.json(
      { error: "Invalid request parameters.", field_errors: { selected: "selected must be a boolean." } },
      { status: 400 }
    );
  }

  const patch = {
    is_selected: body.selected,
    updated_at: new Date().toISOString()
  };

  if (body.action === "set_all") {
    const { error } = await supabase
      .from("scraped_files")
      .update(patch)
      .eq("owner_id", user.id)
      .eq("job_id", dataset.job_id)
      .eq("repo_full_name", dataset.repo_full_name);

    if (error) {
      return NextResponse.json({ error: "Failed to update files." }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  }

  if (body.action === "set_selected") {
    if (!Array.isArray(body.file_ids) || body.file_ids.length === 0) {
      return NextResponse.json(
        { error: "Invalid request parameters.", field_errors: { file_ids: "file_ids must be a non-empty array." } },
        { status: 400 }
      );
    }

    const ids = Array.from(
      new Set(
        body.file_ids
          .map((value) => Number(value))
          .filter((value) => Number.isInteger(value) && value > 0)
      )
    );

    if (ids.length === 0 || ids.length > 2000) {
      return NextResponse.json(
        { error: "Invalid request parameters.", field_errors: { file_ids: "file_ids must contain 1-2000 valid ids." } },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from("scraped_files")
      .update(patch)
      .eq("owner_id", user.id)
      .eq("job_id", dataset.job_id)
      .eq("repo_full_name", dataset.repo_full_name)
      .in("id", ids);

    if (error) {
      return NextResponse.json({ error: "Failed to update selected files." }, { status: 500 });
    }

    return NextResponse.json({ success: true, updated_count: ids.length });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
