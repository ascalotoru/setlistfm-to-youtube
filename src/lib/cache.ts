import { Redis } from "@upstash/redis";

type MemoryEntry = { value: unknown; expiresAt: number };

const memory = new Map<string, MemoryEntry>();

let redis: Redis | null | undefined;

function getRedis(): Redis | null {
  if (redis !== undefined) return redis;

  // Vercel's Upstash integration injects KV_*; local setup uses UPSTASH_*.
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

  redis = url && token ? new Redis({ url, token }) : null;
  return redis;
}

async function getJson<T>(key: string): Promise<T | null> {
  const client = getRedis();
  if (client) {
    const value = await client.get<T>(key);
    return value ?? null;
  }

  const entry = memory.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    memory.delete(key);
    return null;
  }
  return entry.value as T;
}

async function setJson<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  const client = getRedis();
  if (client) {
    await client.set(key, value, { ex: ttlSeconds });
    return;
  }

  memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

async function incr(key: string, ttlSeconds: number): Promise<number> {
  const client = getRedis();
  if (client) {
    const value = await client.incr(key);
    if (value === 1) await client.expire(key, ttlSeconds);
    return value;
  }

  const entry = memory.get(key);
  if (!entry || entry.expiresAt < Date.now()) {
    memory.set(key, { value: 1, expiresAt: Date.now() + ttlSeconds * 1000 });
    return 1;
  }
  const next = (entry.value as number) + 1;
  entry.value = next;
  return next;
}

export const cache = {
  get: getJson,
  set: setJson,
  incr,
};

export function searchCacheKey(normalizedQuery: string): string {
  return `yt:search:${normalizedQuery}`;
}

export function setlistCacheKey(id: string): string {
  return `setlist:${id}`;
}
