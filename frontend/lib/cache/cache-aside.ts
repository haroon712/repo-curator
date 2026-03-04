import { redisEnabled, redisGetJson, redisSetJson } from "@/lib/cache/redis";

type CacheAsideOptions<T> = {
  key: string;
  ttlSeconds: number;
  loader: () => Promise<T>;
  bypass?: boolean;
};

const inFlight = new Map<string, Promise<unknown>>();

export async function cacheAside<T>(options: CacheAsideOptions<T>) {
  if (options.bypass || !redisEnabled()) {
    return await options.loader();
  }

  const cached = await redisGetJson<T>(options.key);
  if (cached !== null) {
    return cached;
  }

  const running = inFlight.get(options.key) as Promise<T> | undefined;
  if (running) {
    return await running;
  }

  const promise = options
    .loader()
    .then(async (value) => {
      await redisSetJson(options.key, value, options.ttlSeconds);
      return value;
    })
    .finally(() => {
      inFlight.delete(options.key);
    });

  inFlight.set(options.key, promise);
  return await promise;
}
