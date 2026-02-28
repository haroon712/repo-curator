# RepoCurator: Project Overview & Roadmap

RepoCurator is a research-oriented Data Engineering Pipeline designed to bridge the gap between raw GitHub repositories and structured datasets for Large Language Model (LLM) training and fine-tuning.

Originally conceived in Python, the project is being migrated to a Unified Next.js and TypeScript architecture to provide a seamless, high-performance control panel and processing engine in a single codebase.

---

## Project Structure

```text
root/
|-- frontend/                 # Main Next.js Application
|   |-- app/                  # Next.js App Router (Pages and API Routes)
|   |   |-- api/              # Backend Logic (Auth, Jobs, Scrapers)
|   |   |-- dashboard/        # Main overview stats
|   |   |-- scrape/           # Curation job configuration UI
|   |   |-- jobs/             # Live tracking of active extractions
|   |   |-- datasets/         # Explorer for generated datasets
|   |-- components/           # Reusable UI (Zinc or GitHub-inspired)
|   |-- utils/                # Supabase helpers and Processing Logic
|   |-- public/               # Static assets and Exports
|-- .env.local                # Next.js environment variables
|-- plan.md                   # Core research objectives and methodology
|-- implementation_plan.md    # Development phases (Legacy or Python-based)
```

---

## API Endpoint Roadmap

To achieve parity with the research goals, the following Next.js API Routes (`/app/api/...`) need to be implemented or expanded.

### 1. Authentication (Current Status: Complete)
- `POST /api/auth/signup`: Create user and handle duplicate checks via Supabase.
- `POST /api/auth/login`: Authenticate and set secure SSR sessions.
- `POST /api/auth/logout`: Terminate sessions and clear cookies.

### 2. Discovery and Job Control (Priority: High)
This section covers discovery previews and job lifecycle control. The API should be defensive: validate inputs, be idempotent, and report partial or truncated results clearly.

**GET /api/scrape/search**
Purpose: Proxy for GitHub Search API. Allows users to preview how many repositories match their filters before spending compute resources.

Request params:
- `q`: Raw GitHub search query string. Required.
- `language`: Optional language filter. If provided, it must be a single token (no spaces).
- `topic`: Optional topic filter. If provided, it must be a single token (no spaces).
- `stars_min`: Optional integer lower bound for stars.
- `stars_max`: Optional integer upper bound for stars. Must be greater than or equal to `stars_min`.
- `pushed_after`: Optional ISO 8601 date to filter by last push.
- `archived`: Optional boolean. Defaults to `false`.
- `fork`: Optional boolean. Defaults to `false`.
- `limit`: Optional page size. Clamp to `1..100`.
- `cursor`: Optional cursor for pagination. Reject unknown or malformed cursors.

Response:
- `total_count`: Total results reported by GitHub.
- `items`: Array of minimal repo summaries (full name, stars, language, topics, last push, archived, fork).
- `next_cursor`: Cursor for the next page, or `null` if no more data.
- `truncated`: Boolean indicating whether results are capped by GitHub search limits.
- `rate_limit`: Remaining, reset timestamp, and used tokens when available.

Edge cases to handle:
- GitHub search exposes only the first 1,000 results. If `total_count > 1000`, set `truncated=true` and expose a `cap=1000` hint.
- Invalid query syntax should return `400` with a sanitized error and a `field_errors` map.
- Missing token or rate limit exhaustion should return `429` with `retry_after_sec` when available.
- Transient GitHub failures should return `502` with `github_status` and a short `error_id` for correlation.
- If filters are mutually exclusive (for example `stars_min` greater than `stars_max`), return `400` and do not call GitHub.

**POST /api/jobs**
Purpose: The main trigger. Creates a `Job` record in Supabase and initiates the extraction pipeline (cloning, cleaning, formatting).

Request body:
- `query`: GitHub search query to define the candidate set.
- `filters`: Optional object mirroring `GET /api/scrape/search` filters.
- `max_repos`: Optional integer cap. If omitted, use a safe default.
- `selection`: Optional array of full repo names to pin specific targets. If provided, bypass search.
- `idempotency_key`: Optional string. If provided, return the existing job when the same key was used within a short window.
- `dry_run`: Optional boolean. If true, validate and return the computed plan without starting work.

Response:
- `job`: The created or matched job record, including `id`, `status`, `created_at`, `config`, and `targets` summary.
- `accepted_at`: Timestamp indicating when the job entered the queue.

Edge cases to handle:
- If `selection` is empty or `max_repos` is `0`, return `400` with a clear validation error.
- If search returns zero repositories, return `409` with a `reason=no_targets` and a `suggestion` to broaden filters.
- If the same config is already running, either return the existing job (preferred) or `409` with `reason=duplicate_job`.
- If concurrency limits are reached, return `429` with `retry_after_sec` and the queue length.
- If the request is valid but exceeds rate limits needed to enumerate repositories, return `429` and avoid partial job creation.

**GET /api/jobs**
Purpose: Returns a list of all jobs with their current status (`queued`, `cloning`, `extracting`, `completed`, `failed`, `canceled`).

Query params:
- `status`: Optional filter for one or more statuses.
- `owner_id`: Optional filter to restrict to a user or team.
- `limit`: Optional page size. Clamp to `1..100`.
- `cursor`: Optional cursor for pagination.
- `sort`: Optional field (`created_at`, `started_at`, `completed_at`).
- `direction`: Optional sort direction (`asc` or `desc`).

Response:
- `items`: Array of job summaries.
- `next_cursor`: Cursor for the next page, or `null` if no more data.

Edge cases to handle:
- Unknown cursor should return `400` instead of silently returning the first page.
- If a job is stuck in a transient state (for example `cloning` without heartbeats), surface it with `stale=true` and `last_heartbeat_at`.
- Ensure partial failures are visible: a `completed` job may still include `warnings` when some repos failed.

### 3. Execution and Monitoring
- `GET /api/jobs/[jobId]`: Returns real-time metadata, progress percentage, and current processing step.
- `GET /api/jobs/[jobId]/logs`: A SSE (Server-Sent Events) or polling endpoint to stream terminal output from the cloning and cleaning process.

### 4. Dataset Explorer
- `GET /api/datasets`: List all valid curated datasets.
- `GET /api/datasets/[datasetId]/files`: Returns a recursive JSON tree of the processed files for the File Tree Explorer.
- `GET /api/datasets/[datasetId]/preview?path=...`: Fetch the contents of a specific file inside the dataset for the code viewer.
- `GET /api/datasets/[datasetId]/download`: Generates a signed URL to download the final aggregate.

---

## The "Engine" Logic (Server-Side)

Since we are moving to TypeScript, these core modules will be built as server-side utilities in `frontend/utils/engine/`:

1. `GitHubService`: Handles authenticated requests to GitHub API, respecting rate limits.
2. `RepoManager`: Executes `git clone --depth 1` using Node.js child processes into temp directories.
3. `CurationPipeline`: Cleaner wipes out `node_modules`, `.next`, binaries, and non-target extensions. Metadata Extractor parses `package.json` to detect frameworks (Next.js vs Vite) and dependencies.
4. `AggregateWriter`: Streams processed files into a single `aggregated_dataset.jsonl` to minimize memory overhead during large repo processing.

---

## Next Steps
1. Database Schema: Define the `jobs` and `datasets` tables in Supabase to track progress.
2. Discovery API: Implement the first GitHub Search proxy to power the `/scrape` page.
3. Background Processing: Set up a robust way to handle long-running clones within Next.js (Edge vs Node.js runtimes).
