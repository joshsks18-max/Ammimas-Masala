/** Applies SQL migrations in ./drizzle. Run: npm run db:migrate */
import "dotenv/config";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "./index";

migrate(db, { migrationsFolder: "./drizzle" })
  .then(() => { console.log("migrations applied"); return pool.end(); })
  .catch((e) => { console.error("migration failed:", e.message); process.exit(1); });
