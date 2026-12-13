// Creates a brand-new throwaway database for this test run (never touches dev/prod data),
// applies migrations and seeds sample data.
import { execSync } from "node:child_process";
import pg from "pg";

export default async function setup() {
  const admin = process.env.TEST_DATABASE_ADMIN_URL ?? "postgresql://ammima:ammima_dev@localhost:5432/postgres";
  const name = `ammima_test_${Date.now()}`;
  const c = new pg.Client({ connectionString: admin });
  await c.connect();
  await c.query(`CREATE DATABASE ${name}`);
  await c.end();
  const url = admin.replace(/\/[^/?]+(\?|$)/, `/${name}$1`);
  process.env.DATABASE_URL = url;
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "ignore" });
  execSync("npx tsx prisma/seed.ts", { env: { ...process.env, DATABASE_URL: url, APP_ENV: "test" }, stdio: "ignore" });
  return async () => {
    const c2 = new pg.Client({ connectionString: admin });
    await c2.connect();
    await c2.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`).catch(() => undefined);
    await c2.end();
  };
}
