export type JobStatus = "QUEUED" | "CLONING" | "EXTRACTING" | "COMPLETED" | "FAILED";

export const stats = [
  { label: "Total Repositories", value: "1,248" },
  { label: "Active Jobs", value: "8" },
  { label: "Datasets Created", value: "93" },
  { label: "Total Storage Used", value: "47.2 GB" }
];

export const recentRepos = [
  {
    repoUrl: "https://github.com/acme/next-data-lab",
    datasetId: "ds_20260220_001",
    status: "COMPLETED" as JobStatus,
    files: 318,
    format: "JSONL",
    createdAt: "2026-02-20 08:13"
  },
  {
    repoUrl: "https://github.com/acme/app-router-showcase",
    datasetId: "ds_20260220_002",
    status: "EXTRACTING" as JobStatus,
    files: 141,
    format: "TXT",
    createdAt: "2026-02-20 09:34"
  },
  {
    repoUrl: "https://github.com/acme/research-ui-kit",
    datasetId: "ds_20260220_003",
    status: "CLONING" as JobStatus,
    files: 0,
    format: "Parquet",
    createdAt: "2026-02-20 09:48"
  }
];

export const jobs = [
  {
    jobId: "job_9f2a",
    repo: "acme/next-data-lab",
    datasetId: "ds_20260220_001",
    status: "COMPLETED" as JobStatus,
    progress: 100,
    startedAt: "2026-02-20 08:11",
    duration: "03:18"
  },
  {
    jobId: "job_c174",
    repo: "acme/app-router-showcase",
    datasetId: "ds_20260220_002",
    status: "EXTRACTING" as JobStatus,
    progress: 72,
    startedAt: "2026-02-20 09:29",
    duration: "01:07"
  },
  {
    jobId: "job_b9dd",
    repo: "acme/research-ui-kit",
    datasetId: "ds_20260220_003",
    status: "CLONING" as JobStatus,
    progress: 18,
    startedAt: "2026-02-20 09:46",
    duration: "00:13"
  }
];

export const datasets = [
  {
    id: "ds_20260220_001",
    repo: "acme/next-data-lab",
    files: 318,
    size: "128 MB",
    format: "JSONL",
    createdAt: "2026-02-20 08:13"
  },
  {
    id: "ds_20260220_002",
    repo: "acme/app-router-showcase",
    files: 141,
    size: "42 MB",
    format: "TXT",
    createdAt: "2026-02-20 09:34"
  },
  {
    id: "ds_20260220_003",
    repo: "acme/research-ui-kit",
    files: 259,
    size: "77 MB",
    format: "Parquet",
    createdAt: "2026-02-20 09:48"
  }
];

export const activity = [
  "job_c174: File filtering started",
  "job_b9dd: Repository validated",
  "job_c174: 102 files extracted",
  "job_b9dd: Clone step initialized",
  "job_9f2a: Dataset finalized"
];

