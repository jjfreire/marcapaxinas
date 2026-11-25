// Applies pending migrations from db/migrations. Run on every deploy
// (the Docker image does it on start); it is a no-op when up to date.
import { mkdirSync } from "node:fs";

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

const url = process.env.DATABASE_URL ?? "file:./data/marcapaginas.db";
if (url.startsWith("file:")) mkdirSync("data", { recursive: true });

const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
await migrate(drizzle(client), { migrationsFolder: "db/migrations" });
client.close();
console.log("Migrations applied.");
