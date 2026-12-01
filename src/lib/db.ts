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

async function createLite(): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR || "./.data/pglite";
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

async function init(): Promise<Driver> {
  const url = process.env.DATABASE_URL;
  const driver = url ? await createPg(url) : await createLite();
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
