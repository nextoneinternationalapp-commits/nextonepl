import fs from "node:fs";
import { defineConfig } from "drizzle-kit";

if (!process.env.TURSO_DATABASE_URL && typeof process.loadEnvFile === "function") {
  if (fs.existsSync(".env")) process.loadEnvFile(".env");
  if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "turso",
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL!,
    authToken: process.env.TURSO_AUTH_TOKEN!,
  },
});
