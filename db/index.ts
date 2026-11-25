import "server-only";

import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

import * as schema from "./schema";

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

const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });

export const db = drizzle(client, { schema });
