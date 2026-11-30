import { execSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { Client } from "pg";
import { E2E_DB } from "./env";

/** Fresh database: migrate, truncate, seed with known staff passwords. Clears the dev mailbox. */
export default async function globalSetup() {
  const env = { ...process.env, DATABASE_URL: E2E_DB };
  execSync("npx tsx src/db/migrate.ts", { env, stdio: "inherit" });
  const c = new Client({ connectionString: E2E_DB });
  await c.connect();
  const { rows } = await c.query("select tablename from pg_tables where schemaname = 'public'");
  await c.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await c.end();
  execSync("npx tsx src/db/seed.ts", { env: { ...env, SEED_OWNER_PASSWORD: "Owner-pass-2026!", SEED_KITCHEN_PASSWORD: "Kitchen-pass-2026!" }, stdio: "inherit" });
  rmSync(".mailbox", { recursive: true, force: true });
  mkdirSync("test-results", { recursive: true });
}
