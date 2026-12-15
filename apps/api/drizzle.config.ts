import { defineConfig } from "drizzle-kit";

import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

const envFile = new URL("../../.env", import.meta.url);

if (existsSync(envFile)) {
  loadEnvFile(envFile);
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/infrastructure/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
  strict: true,
  verbose: true,
});
