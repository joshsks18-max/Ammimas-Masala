import "server-only";
import { SCHEMA_SQL, seed } from "./schema";

export type Row = Record<string, unknown>;
export type Query = <T = Row>(sql: string, params?: unknown[]) => Promise<T[]>;

interface Driver {
  query: Query;
  exec: (sql: string) => Promise<void>;
  tx: <T>(fn: (q: Query) => Promise<T>) => Promise<T>;
}

declare global {
  // eslint-disable-next-line no-var
  var __ammimaDb: Promise<Driver> | undefined;
}

async function createPg(url: string): Promise<Driver> {
  const { Pool } = await import("pg");
  const pool = new Pool({
    connectionString: url,
    max: 5,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false },
  });
  const query: Query = async (sql, params = []) => (await pool.query(sql, params)).rows;
  return {
    query,
    exec: async (sql) => {
      await pool.query(sql);
    },
    tx: async (fn) => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn(async (sql, params = []) => (await client.query(sql, params)).rows);
        await client.query("COMMIT");
        return result;
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

/**
 * Preview-only: with STORE_DEMO_EPHEMERAL=1 and no STORE_DATABASE_URL, run the embedded database in /tmp.
 * Each server instance starts empty and loses its data when it is recycled; for showing the site, never for orders.
 */
export function isDemoDatabase() {
  return !process.env.STORE_DATABASE_URL && process.env.STORE_DEMO_EPHEMERAL === "1" && process.env.VERCEL_ENV !== "production";
}

async function createLite(): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR || (isDemoDatabase() ? "/tmp/ammima-pglite" : "./.data/pglite");
  const { mkdir } = await import("node:fs/promises");
  await mkdir(dir, { recursive: true });
  const db = await PGlite.create(dir);
  // PGlite is single-connection: serialise transactions so they never interleave.
  let chain: Promise<unknown> = Promise.resolve();
  const query: Query = async (sql, params = []) => (await db.query(sql, params)).rows as never;
  return {
    query,
    exec: async (sql) => {
      await db.exec(sql);
    },
    tx: (fn) => {
      const run = chain.then(() =>
        db.transaction(async (t) => fn(async (sql, params = []) => (await t.query(sql, params)).rows as never)),
      );
      chain = run.catch(() => undefined);
      return run;
    },
  };
}

/**
 * Refuse to write into a database that belongs to another application (for example one created by
 * a Marketplace integration shared with another project). Runs before any CREATE or INSERT.
 */
async function assertOwnDatabase(query: Query) {
  const foreign = await query<{ name: string }>(
    `SELECT table_schema || '.' || table_name AS name FROM information_schema.tables
     WHERE table_name = '__drizzle_migrations' OR table_name = '_prisma_migrations' OR table_schema = 'drizzle'
     UNION ALL
     SELECT 'public.products (different shape)' FROM information_schema.tables t
     WHERE t.table_schema = 'public' AND t.table_name = 'products'
       AND NOT EXISTS (SELECT 1 FROM information_schema.columns c
                       WHERE c.table_schema = 'public' AND c.table_name = 'products' AND c.column_name = 'short_description')
     LIMIT 1`,
  );
  if (foreign.length) {
    throw new Error(
      `STORE_DATABASE_URL points at a database used by another app (found ${foreign[0].name}). ` +
        "Give this store its own empty database.",
    );
  }
}

async function init(): Promise<Driver> {
  // A dedicated variable name, so a DATABASE_URL shared with another app is never picked up by accident.
  const url = process.env.STORE_DATABASE_URL;
  if (!url && process.env.VERCEL && !isDemoDatabase()) {
    throw new Error("STORE_DATABASE_URL is not set. Connect a dedicated Postgres database for the store.");
  }
  const driver = url ? await createPg(url) : await createLite();
  await assertOwnDatabase(driver.query);
  await driver.exec(SCHEMA_SQL);
  await seed(driver.query);
  return driver;
}

function driver() {
  if (!globalThis.__ammimaDb) {
    globalThis.__ammimaDb = init().catch((e) => {
      globalThis.__ammimaDb = undefined;
      throw e;
    });
  }
  return globalThis.__ammimaDb;
}

export const q: Query = async (sql, params) => (await driver()).query(sql, params);
export const tx = async <T>(fn: (q: Query) => Promise<T>) => (await driver()).tx(fn);
