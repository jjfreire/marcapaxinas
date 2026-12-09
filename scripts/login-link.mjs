// Creates a 15-minute, one-time login link for any active member (including
// a locked-out sole admin), using DATABASE_URL (+ DATABASE_AUTH_TOKEN).
// Run without arguments to list active members and their IDs.

import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";

import { createClient } from "@libsql/client";

const LINK_MINUTES = 15; // As lib/auth.ts.
const LOCALES = new Set(["gl", "es", "en"]);

const arg = process.argv.slice(2).join(" ").trim();
if (arg === "-h" || arg === "--help") {
  console.log("Usage: pnpm login-link [<member-name-or-id>]");
  console.log("Without arguments (or with --list), lists active members.");
  process.exit(0);
}

const url = process.env.DATABASE_URL ?? "file:./data/marcapaxinas.db";
if (url.startsWith("file:")) {
  const filePath = url.replace(/^file:(\/\/)?/, "").split("?")[0];
  if (!existsSync(filePath)) {
    console.error(`Database file not found: ${filePath}`);
    process.exit(1);
  }
}

const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN, timeout: 5000 });

// Returns the exit code instead of calling process.exit(), so the
// `finally` below always closes the connection.
async function run() {
  if (url.startsWith("file:")) await client.execute("PRAGMA busy_timeout = 5000");

  const { rows: members } = await client.execute(
    "SELECT id, name, avatar, is_admin, locale, created_at FROM members WHERE removed_at IS NULL ORDER BY created_at ASC, id ASC",
  );

  if (members.length === 0) {
    console.log("No active members.");
    return 0;
  }

  const { rows: readingRows } = await client.execute(
    `SELECT p.member_id, b.title, b.anchor_unit, p.position
     FROM progress p
     JOIN books b ON b.id = p.book_id
     WHERE p.left_at IS NULL
     ORDER BY p.created_at DESC`,
  );
  const readingsByMember = new Map();
  for (const r of readingRows) {
    const list = readingsByMember.get(r.member_id) ?? [];
    list.push(`${r.title} (${formatPos(r.anchor_unit, Number(r.position))})`);
    readingsByMember.set(r.member_id, list);
  }

  if (!arg || arg === "--list" || arg === "-l") {
    for (const m of members) console.log(formatMember(m, readingsByMember));
    return 0;
  }

  const needle = arg.toLocaleLowerCase();
  const matches = members.filter(
    (m) => String(m.id) === arg || String(m.name).trim().toLocaleLowerCase() === needle,
  );

  if (matches.length === 0) {
    console.error(`No active member matching "${arg}". Run without arguments to list active members.`);
    return 1;
  }

  if (matches.length > 1) {
    console.error(`Multiple active members match "${arg}". Re-run with the member's id:`);
    for (const m of matches) console.error(`  ${formatMember(m, readingsByMember)}`);
    return 1;
  }

  const target = matches[0];
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = Math.floor(Date.now() / 1000) + LINK_MINUTES * 60;
  const locale = LOCALES.has(target.locale) ? target.locale : "en";

  await client.execute({
    sql: "INSERT INTO login_links (token_hash, member_id, expires_at) VALUES (?, ?, ?)",
    args: [tokenHash, target.id, expiresAt],
  });

  const label = target.avatar ? `${target.avatar} ${target.name}` : target.name;
  console.log(`Login link for ${label} (${target.id}), valid for ${LINK_MINUTES} minutes (one use):`);
  console.log(`/${locale}/login/${token}`);
  return 0;
}

try {
  process.exitCode = await run();
} finally {
  client.close();
}

function formatMember(m, readingsByMember) {
  const avatar = m.avatar ? `${m.avatar} ` : "";
  const role = Number(m.is_admin) ? " [admin]" : "";
  const joined = new Date(Number(m.created_at) * 1000).toISOString().slice(0, 10);
  const reading = readingsByMember.get(m.id);
  const books = reading ? ` — reading: ${reading.join(", ")}` : "";
  return `${m.id}  ${avatar}${m.name}${role} (joined ${joined})${books}`;
}

function formatPos(unit, pos) {
  if (pos === 0) return "0";
  if (unit === "percent") return `${pos}%`;
  return unit === "page" ? `p. ${pos}` : `ch. ${pos}`;
}
