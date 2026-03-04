-- Performance-oriented index examples for Supabase Postgres.
-- Run during low-traffic windows. Use CONCURRENTLY where possible in production.

create extension if not exists pg_trgm;

-- Jobs list and status filtering per owner.
create index if not exists jobs_owner_status_created_idx
  on public.jobs (owner_id, status, created_at desc);

-- Job detail and dashboard recent activity.
create index if not exists jobs_owner_completed_idx
  on public.jobs (owner_id, completed_at desc);

-- Fast target lookups for job details and dashboard recent targets.
create index if not exists job_targets_job_position_idx
  on public.job_targets (job_id, position);

create index if not exists job_targets_job_created_idx
  on public.job_targets (job_id, created_at desc);

-- Dataset listing per user with recent completed order.
create index if not exists scraped_repositories_owner_status_completed_idx
  on public.scraped_repositories (owner_id, status, completed_at desc, id desc);

-- Dataset explorer and export lookups.
create index if not exists scraped_files_owner_job_repo_selected_path_idx
  on public.scraped_files (owner_id, job_id, repo_full_name, is_selected, file_path);

-- Fast prefix/contains search in file_path for explorer/search features.
create index if not exists scraped_files_file_path_trgm_idx
  on public.scraped_files using gin (file_path gin_trgm_ops);

-- Search route optimization for repo names.
create index if not exists scraped_files_repo_name_trgm_idx
  on public.scraped_files using gin (repo_full_name gin_trgm_ops);

create index if not exists scraped_repositories_repo_name_trgm_idx
  on public.scraped_repositories using gin (repo_full_name gin_trgm_ops);

-- Log streaming and incremental fetches.
create index if not exists job_logs_job_created_idx
  on public.job_logs (job_id, created_at desc, id desc);
