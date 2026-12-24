import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getEnv } from "@/server/env";
import * as schema from "./schema";

const globalForDb = globalThis as typeof globalThis & {
  gymDb?: Database;
  gymPool?: Pool;
};

function createDb() {
  const pool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 20 });
  globalForDb.gymPool = pool;
  return drizzle(pool, { schema });
}

type Database = ReturnType<typeof createDb>;

export function getDb(): Database {
  return (globalForDb.gymDb ??= createDb());
}

export async function closeDb(): Promise<void> {
  await globalForDb.gymPool?.end();
  globalForDb.gymPool = undefined;
  globalForDb.gymDb = undefined;
}
