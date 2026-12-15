import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { schema } from "./schema.js";

export type AppDatabase = NodePgDatabase<typeof schema>;

export interface DatabaseClient {
  readonly db: AppDatabase;
  readonly pool: Pool;
}

export function createDb(
  connectionString = process.env.DATABASE_URL,
  poolConfig: Omit<PoolConfig, "connectionString"> = {},
): DatabaseClient {
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is required to create a PostgreSQL database client.",
    );
  }

  const pool = new Pool({
    ...poolConfig,
    connectionString,
  });

  return {
    db: drizzle(pool, { schema }),
    pool,
  };
}
