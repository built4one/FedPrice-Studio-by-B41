import "server-only";
import { mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { attachDatabasePool } from "@vercel/functions";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

/** Public root certificate for Supabase databases, so the connection is checked and not just encrypted. */
const SUPABASE_CA = `-----BEGIN CERTIFICATE-----
MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL
BQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l
dyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh
c2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow
azELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD
YXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug
Um9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW
QyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q
DmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2
GtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi
cvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4
O4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt
NaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX
uXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt
aUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU
tVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b
VW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6
jB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx
Cea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2
CMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P
o/bKiIz+Fq8=
-----END CERTIFICATE-----`;

const url = process.env.DATABASE_URL ?? "";

/** postgres: DATABASE_URL is set. local: a file-based Postgres in .data, for development. off: no accounts, only the demo and tools. */
export const databaseMode: "postgres" | "local" | "off" = url ? "postgres" : process.env.NODE_ENV !== "production" || process.env.FEDPRICE_LOCAL_DB === "1" ? "local" : "off";

/** The part of a pg Pool that this app and better-auth use, on top of PGlite. PGlite is one connection, so callers take turns. */
class LocalPool {
  // Truly private: better-auth looks for property names such as "db" to guess what it was given.
  #opened: Promise<PGlite> | null = null;
  #last: Promise<void> = Promise.resolve();

  #open(): Promise<PGlite> {
    return (this.#opened ??= (async () => {
      const { PGlite } = await import("@electric-sql/pglite");
      const folder = resolve(/* turbopackIgnore: true */ process.env.FEDPRICE_LOCAL_DB_DIR ?? ".data/db");
      await mkdir(folder, { recursive: true });
      const db = await PGlite.create(folder);
      await db.exec(await readFile(join(process.cwd(), "db/001_init.sql"), "utf8"));
      await db.exec("set search_path to app");
      return db;
    })());
  }

  async connect() {
    const db = await this.#open();
    let release = () => {};
    const turn = this.#last;
    this.#last = new Promise((done) => (release = done));
    await turn;
    return {
      query: async (q: string | { text: string; values?: unknown[] }, values?: unknown[]) => {
        const r = await db.query(typeof q === "string" ? q : q.text, (typeof q === "string" ? values : q.values) ?? []);
        const command = (typeof q === "string" ? q : q.text).trim().split(/\s/)[0].toUpperCase();
        return { rows: r.rows, command, rowCount: command === "SELECT" ? r.rows.length : (r.affectedRows ?? r.rows.length), fields: r.fields, oid: 0 };
      },
      release,
    };
  }

  async query(text: string, values?: unknown[]) {
    const c = await this.connect();
    try {
      return await c.query(text, values);
    } finally {
      c.release();
    }
  }
}

function createPool(): Pool {
  if (databaseMode !== "postgres") return new LocalPool() as unknown as Pool;
  const own = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
  const pool = new Pool({
    connectionString: url,
    // Every running copy of the app has its own pool, and Supabase's session pooler allows 15 connections in all.
    max: 2,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
    // Checks the certificate, not just that the link is encrypted. Supabase signs with its own root.
    ssl: own ? undefined : /supabase\.(co|com)/.test(url) ? { ca: SUPABASE_CA } : true,
    onConnect: async (c) => {
      await c.query("set search_path to app");
    },
  });
  // Vercel pauses a copy between requests, which also stops the idle timer, so paused copies would hold on to their
  // connections until nobody else could connect. This keeps a copy awake just long enough to close them. It does nothing elsewhere.
  attachDatabasePool(pool);
  return pool;
}

const store = globalThis as unknown as { fedpricePool?: Pool };
export const pool = (store.fedpricePool ??= createPool());

export async function query<T extends QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  return (await pool.query<T>(text, values)).rows;
}

export async function transaction<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}
