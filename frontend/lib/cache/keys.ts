const CACHE_PREFIX = "repocurator:v1";

function stableKeyPart(value: string) {
  return value.replace(/[^a-zA-Z0-9:_-]/g, "_");
}

export const cacheKeys = {
  dashboard: (userId: string) => `${CACHE_PREFIX}:dashboard:${stableKeyPart(userId)}`,
  jobsVersion: (userId: string) => `${CACHE_PREFIX}:jobs:version:${stableKeyPart(userId)}`,
  jobsList: (userId: string, fingerprint: string) =>
    `${CACHE_PREFIX}:jobs:list:${stableKeyPart(userId)}:${stableKeyPart(fingerprint)}`,
  jobDetail: (userId: string, jobId: string, version: number) =>
    `${CACHE_PREFIX}:jobs:detail:${stableKeyPart(userId)}:${stableKeyPart(jobId)}:v${version}`,
  jobLogs: (userId: string, jobId: string, fingerprint: string, version: number) =>
    `${CACHE_PREFIX}:jobs:logs:${stableKeyPart(userId)}:${stableKeyPart(jobId)}:${stableKeyPart(fingerprint)}:v${version}`,
  githubSearch: (fingerprint: string) => `${CACHE_PREFIX}:github:search:${stableKeyPart(fingerprint)}`
};
