import "server-only";
import Redis from "ioredis";
import { getEnv } from "@/server/env";

function createRedis() {
  return new Redis(getEnv().REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 2 });
}

const globalForRedis = globalThis as typeof globalThis & {
  gymRedis?: ReturnType<typeof createRedis>;
};

export function getRedis(): ReturnType<typeof createRedis> {
  return (globalForRedis.gymRedis ??= createRedis());
}
