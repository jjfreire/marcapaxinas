// Regression check for concurrent writes on a local SQLite file (WAL):
// page renders that open a write transaction (the rating reveal) at the
// same time as tab-visit inserts and form saves. Runs the same burst on a
// plain libSQL client, which fails with SQLITE_BUSY at once; with a busy
// timeout, which still fails, after blocking the event loop; and on the
// app's (db/serial-writes.ts), which must not fail. Exits 1 if it does.
//
//   pnpm test:sqlite-busy   (part of pnpm check)
//
// A script, not an e2e test: the race depends on timing inside one
// server process, which a browser can't hit reliably.

import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createClient } from "@libsql/client";

import { serialiseWrites } from "../db/serial-writes.ts";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function burst(name, { timeout, wrap = (c) => c }) {
  const file = join(tmpdir(), `marcapaxinas-busy-${process.pid}-${name.replace(/\W+/g, "-")}.db`);
  const clean = () => ["", "-wal", "-shm"].forEach((s) => rmSync(file + s, { force: true }));
  clean();
  const client = wrap(createClient({ url: `file:${file}`, timeout }));
  await client.execute("PRAGMA journal_mode = WAL");
  await client.execute("CREATE TABLE books (id INTEGER PRIMARY KEY, revealed INTEGER)");
  await client.execute("CREATE TABLE visits (book INTEGER, at INTEGER)");
  await client.execute("INSERT INTO books VALUES (1, 0)");

  // Like revealIfReady: reads, awaits, then writes, inside one transaction.
  const reveal = async () => {
    const tx = await client.transaction("write");
    try {
      await tx.execute("SELECT revealed FROM books WHERE id = 1");
      await sleep(5);
      await tx.execute("UPDATE books SET revealed = revealed + 1 WHERE id = 1");
      await tx.commit();
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  };
  // Like recordVisit and a progress save: single statements.
  const visit = async () => {
    await sleep(1);
    await client.execute({ sql: "INSERT INTO visits VALUES (1, ?)", args: [Date.now()] });
  };
  const read = async () => {
    await sleep(2);
    await client.execute("SELECT count(*) FROM visits");
  };

  const started = Date.now();
  const results = await Promise.allSettled([...Array(10)].flatMap(() => [reveal(), visit(), visit(), read()]));
  const failed = results.filter((r) => r.status === "rejected");
  client.close();
  clean();
  const first = failed[0]?.reason;
  console.log(
    `${name}: ${failed.length} of ${results.length} failed in ${Date.now() - started} ms` +
      (first ? ` (${first.code ?? ""} ${first.message})` : ""),
  );
  return failed.length;
}

await burst("plain client", { timeout: 0 });
await burst("plain client, 50 ms busy timeout", { timeout: 50 });
const failures = await burst("app client (db/index.ts)", { timeout: 5000, wrap: serialiseWrites });
process.exit(failures === 0 ? 0 : 1);
