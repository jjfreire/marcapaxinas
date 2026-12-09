// A consistent copy of the local database while the app runs (SQLite's
// VACUUM INTO), with no sqlite3 needed on the host. Writes
// backup-<date>.db next to the database and refuses to overwrite one.
// In Docker: docker compose exec -u node marcapaxinas node scripts/backup.mjs
// Turso keeps its own copies: see docs/deploy.md.

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

import { createClient } from "@libsql/client";

const url = process.env.DATABASE_URL ?? "file:./data/marcapaxinas.db";
if (!url.startsWith("file:")) {
  console.error("Only for a local database file (DATABASE_URL=file:…). For Turso, see docs/deploy.md.");
  process.exit(1);
}
const filePath = url.replace(/^file:(\/\/)?/, "").split("?")[0];
if (!existsSync(filePath)) {
  console.error(`Database file not found: ${filePath}`);
  process.exit(1);
}

const target = join(dirname(filePath), `backup-${new Date().toISOString().slice(0, 10)}.db`);
if (existsSync(target)) {
  console.error(`${target} already exists: move it away first.`);
  process.exit(1);
}

const client = createClient({ url, timeout: 5000 });
await client.execute({ sql: "VACUUM INTO ?", args: [target] });
client.close();
console.log(`Backup written to ${target}`);
