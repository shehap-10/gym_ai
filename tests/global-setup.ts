import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

const DEFAULT_DATABASE_URL = "postgresql://gym:gym@localhost:5432/gym";

export default async function setup() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
  });
  try {
    await migrate(drizzle(pool), {
      migrationsFolder: path.resolve("drizzle"),
    });
  } finally {
    await pool.end();
  }
}
