// Applies pending migrations from db/migrations. Run on every deploy
// (the Docker image does it on start); it is a no-op when up to date.
import { mkdirSync } from "node:fs";

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

const url = process.env.DATABASE_URL ?? "file:./data/marcapaxinas.db";
if (url.startsWith("file:")) mkdirSync("data", { recursive: true });

const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN, timeout: 5000 });
// A local file uses write-ahead logging: readers don't block the writer, so
// members loading pages don't make someone's post fail with SQLITE_BUSY.
// The mode is stored in the file, so setting it here covers the app too.
// (Turso manages this itself.)
if (url.startsWith("file:")) await client.execute("PRAGMA journal_mode = WAL");
await migrate(drizzle(client), { migrationsFolder: "db/migrations" });
client.close();
console.log("Migrations applied.");
