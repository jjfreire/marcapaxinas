import "server-only";

import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

import * as schema from "./schema";
import { serialiseWrites } from "./serial-writes";

// DATABASE_URL is either a local file (`file:./data/marcapaxinas.db`,
// for Docker or a home server) or a Turso URL (`libsql://...`, for
// serverless hosts like Vercel). Same code for both.
const url = process.env.DATABASE_URL ?? "file:./data/marcapaxinas.db";

// libSQL opens the file as soon as the client is created (also while
// `next build` collects page data), so its folder must exist.
if (url.startsWith("file:")) {
  const path = url.startsWith("file://") ? fileURLToPath(url) : url.slice("file:".length);
  mkdirSync(dirname(path), { recursive: true });
}

// Writes from this process take turns (see serial-writes.ts: a busy
// timeout alone can't help them). The timeout is for other processes on
// the same file (`pnpm login-link`, the e2e fixtures): every connection
// of the pool waits up to 5 s for their lock. Remote clients ignore it.
const client = serialiseWrites(
  createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN, timeout: 5000 }),
);

export const db = drizzle(client, { schema });

// A write transaction, as `db.transaction()` hands it to its callback.
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
// The database or a transaction: helpers that run in both (a page's read,
// an action's re-check inside its write transaction).
export type Db = typeof db | Tx;
// Only reads: a helper that takes it can't write, even when handed `tx`.
export type ReadDb = Pick<Db, "select">;

// Deleting a book, a character or a suggestion relies on ON DELETE
// CASCADE, which SQLite enforces only with `PRAGMA foreign_keys` on, per
// connection. Local libSQL turns it on; Turso is expected to (its client
// restores it to on after migrating) but that isn't verified here, so the
// daily job asks and logs loudly if it's off.
export async function foreignKeysOn(): Promise<boolean> {
  const result = await client.execute("PRAGMA foreign_keys");
  return Number(result.rows[0]?.[0] ?? 0) === 1;
}
