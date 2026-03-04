const redisRestUrl = process.env.REDIS_REST_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const redisRestToken = process.env.REDIS_REST_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
const normalizedRedisRestUrl = redisRestUrl?.replace(/\/+$/, "");

function isRedisConfigured() {
  return Boolean(normalizedRedisRestUrl && redisRestToken);
}

function buildRedisUrl(parts: Array<string | number>) {
  const encoded = parts.map((part) => encodeURIComponent(String(part)));
  return `${normalizedRedisRestUrl}/${encoded.join("/")}`;
}

async function redisCommand<T>(parts: Array<string | number>) {
  if (!isRedisConfigured()) return null;

  try {
    const response = await fetch(buildRedisUrl(parts), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisRestToken}`
      },
      cache: "no-store"
    });

    if (!response.ok) return null;

    const payload = (await response.json().catch(() => null)) as { result?: T } | null;
    return payload?.result ?? null;
  } catch {
    return null;
  }
}

export function redisEnabled() {
  return isRedisConfigured();
}

export async function redisGetString(key: string) {
  return await redisCommand<string>(["GET", key]);
}

export async function redisGetNumber(key: string) {
  const value = await redisGetString(key);
  if (value === null) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function redisSetString(key: string, value: string, ttlSeconds?: number) {
  const command =
    typeof ttlSeconds === "number" && ttlSeconds > 0
      ? (["SETEX", key, ttlSeconds, value] as Array<string | number>)
      : (["SET", key, value] as Array<string | number>);

  const result = await redisCommand<string>(command);
  return result === "OK";
}

export async function redisSetJson<T>(key: string, value: T, ttlSeconds?: number) {
  return await redisSetString(key, JSON.stringify(value), ttlSeconds);
}

export async function redisGetJson<T>(key: string) {
  const raw = await redisGetString(key);
  if (raw === null) return null;

  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function redisDelete(key: string) {
  const deleted = await redisCommand<number>(["DEL", key]);
  return typeof deleted === "number" ? deleted : 0;
}

export async function redisIncrement(key: string) {
  return await redisCommand<number>(["INCR", key]);
}
