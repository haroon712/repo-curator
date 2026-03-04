import { cacheKeys } from "@/lib/cache/keys";
import { redisGetNumber, redisIncrement, redisSetString } from "@/lib/cache/redis";

const DEFAULT_VERSION = 1;
const VERSION_TTL_SECONDS = 60 * 60 * 24;

export async function getJobsCacheVersion(userId: string) {
  const key = cacheKeys.jobsVersion(userId);
  const version = await redisGetNumber(key);
  if (version !== null && Number.isFinite(version)) {
    return Math.max(version, DEFAULT_VERSION);
  }
  return DEFAULT_VERSION;
}

export async function invalidateJobsCache(userId: string) {
  const key = cacheKeys.jobsVersion(userId);
  const incremented = await redisIncrement(key);
  if (incremented === null) {
    await redisSetString(key, String(DEFAULT_VERSION), VERSION_TTL_SECONDS);
    return DEFAULT_VERSION;
  }
  await redisSetString(key, String(incremented), VERSION_TTL_SECONDS);
  return incremented;
}
