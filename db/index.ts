import "server-only";

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

import * as schema from "./schema";

// DATABASE_URL is either a local file (`file:./data/marcapaginas.db`,
// for Docker or a home server) or a Turso URL (`libsql://...`, for
// serverless hosts like Vercel). Same code for both.
const client = createClient({
  url: process.env.DATABASE_URL ?? "file:./data/marcapaginas.db",
  authToken: process.env.DATABASE_AUTH_TOKEN,
});

export const db = drizzle(client, { schema });
