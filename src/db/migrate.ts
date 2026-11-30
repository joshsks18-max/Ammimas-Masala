/**
 * Applies SQL migrations in ./drizzle. Run: npm run db:migrate
 * Uses the direct (unpooled) connection when one is provided (e.g. Neon's DATABASE_URL_UNPOOLED),
 * because schema migrations should not run through a transaction-mode pooler.
 */
import "dotenv/config";

if (process.env.DATABASE_URL_UNPOOLED) process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;

async function main() {
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { db, pool } = await import("./index");
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("migrations applied");
  await pool.end();
}
main().catch((e) => { console.error("migration failed:", e.message); process.exit(1); });
