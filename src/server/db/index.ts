import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getEnv } from "@/server/env";
import * as schema from "./schema";

function createDb() {
  const pool = new Pool({ connectionString: getEnv().DATABASE_URL });
  return drizzle(pool, { schema });
}

type Database = ReturnType<typeof createDb>;

const globalForDb = globalThis as typeof globalThis & { gymDb?: Database };

export function getDb(): Database {
  return (globalForDb.gymDb ??= createDb());
}
