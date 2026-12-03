// M5: notifications. Every notification lands in the bell (top right) and
// is pushed to the member's devices. What it says follows the spoiler
// rule and never carries anything anyone wrote. A fake push service here
// receives the encrypted push and decrypts it as a phone would.

import { createDecipheriv, createECDH, createHmac, randomBytes } from "node:crypto";
import { createServer, type Server } from "node:https";

import { expect, type Page, test } from "@playwright/test";

import {
  backdateBook,
  BASE_URL,
  ensureClub,
  newBook,
  newMember,
  newNote,
  newPushSubscription,
  newVotingVote,
  cancelVote,
  resetDailyReminders,
  setClubTimeZone,
  setMeeting,
  setProgress,
} from "./fixtures";
import { selfSignedCert } from "./self-signed";

test.describe.configure({ mode: "serial" });

let rosa: Page; // writes
let rosaId: string;
let tito: Page; // has read far enough
let titoId: string;
let uxia: Page; // hasn't
let bookId: string;
const url = (path = "") => `/es/books/${bookId}${path}`;

// The fake push service: collects what it's sent.
let server: Server;
let port = 0;
const received: { path: string; body: Buffer }[] = [];
const device = createECDH("prime256v1");
device.generateKeys();
const authSecret = randomBytes(16);

test.beforeAll(async ({ browser }) => {
  // A fresh self-signed certificate on every run: no key in the repo.
  server = createServer(
    selfSignedCert("localhost"),
    (req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        received.push({ path: req.url ?? "", body: Buffer.concat(chunks) });
        res.writeHead(201).end();
      });
    },
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as { port: number }).port;

  await ensureClub(10);
  bookId = await newBook("O lapis do carpinteiro", 20);
  const r = await newMember(browser, "Rosa", { avatar: "🦊" });
  const t = await newMember(browser, "Tito", { avatar: "🐺" });
  const u = await newMember(browser, "Uxía", { avatar: "🐝" });
  [rosa, rosaId, tito, titoId, uxia] = [r.page, r.id, t.page, t.id, u.page];
  await setProgress(rosaId, bookId, 10);
  await setProgress(titoId, bookId, 8);
  await setProgress(u.id, bookId, 2);
});

test.afterAll(() => server.close());

async function writeNote(page: Page, text: string, position: number) {
  await page.goto(url());
  await page.getByRole("button", { name: "Escribir una nota" }).click();
  await page.getByLabel("Nueva nota").fill(text);
  await page.locator("#note-position").selectOption(String(position));
  await page.getByRole("button", { name: "Publicar nota" }).click();
  // A new note opens its position's page.
  await expect(page).toHaveURL(new RegExp(`/notes/${position}$`));
  await expect(page.getByLabel("Nueva nota")).toHaveValue("");
}

async function openBell(page: Page) {
  await page.goto("/es");
  await page.getByRole("button", { name: /^Avisos/ }).click();
  return page.getByRole("dialog");
}

// RFC 8291 (aes128gcm), as the phone's browser would decrypt it.
function decryptPush(body: Buffer) {
  const salt = body.subarray(0, 16);
  const idlen = body[20];
  const senderPublic = body.subarray(21, 21 + idlen);
  const ciphertext = body.subarray(21 + idlen);
  const hmac = (key: Buffer, data: Buffer) => createHmac("sha256", key).update(data).digest();
  const shared = device.computeSecret(senderPublic);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), device.getPublicKey(), senderPublic, Buffer.from([1])]);
  const ikm = hmac(hmac(authSecret, shared), keyInfo);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "binary")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01", "binary")).subarray(0, 12);
  const decipher = createDecipheriv("aes-128-gcm", cek, nonce);
  decipher.setAuthTag(ciphertext.subarray(-16));
  const plain = Buffer.concat([decipher.update(ciphertext.subarray(0, -16)), decipher.final()]);
  // Strip the padding delimiter (0x02) and any zeros after it.
  return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString("utf8")) as Record<string, string>;
}

test("book news reaches only readers who got there, as one notification per book", async () => {
  await newPushSubscription(
    titoId,
    `https://localhost:${port}/push/tito`,
    device.getPublicKey("base64url"),
    authSecret.toString("base64url"),
  );
  await writeNote(rosa, "O pintor de Ourense morre ao final", 5);
  await writeNote(rosa, "Outra cousa no capítulo cinco", 5);

  // Tito (at 8) has one notification counting both; Uxía (at 2) none.
  const panel = await openBell(tito);
  await expect(panel.getByText("2 novedades en «O lapis do carpinteiro»")).toBeVisible();
  await expect(panel.getByRole("link")).toHaveCount(1);
  await expect(panel).not.toContainText("pintor");

  const uxiaPanel = await openBell(uxia);
  await expect(uxiaPanel.getByText("No tienes avisos de los últimos 30 días.")).toBeVisible();

  // Pushed to Tito's device: title and count, never the note.
  await expect.poll(() => received.filter((r) => r.path === "/push/tito").length).toBeGreaterThanOrEqual(2);
  const last = decryptPush(received.filter((r) => r.path === "/push/tito").at(-1)!.body);
  expect(last.body).toBe("2 novedades en «O lapis do carpinteiro»");
  expect(last.tag).toBe(`news:${bookId}`);
  expect(last.url).toBe(`/es/books/${bookId}`);
  expect(JSON.stringify(last)).not.toContain("pintor");

  // Opening the bell marked it read: the dot is gone after a reload.
  await tito.reload();
  await expect(tito.getByRole("button", { name: "Avisos", exact: true })).toBeVisible();
});

test("a reply notifies the note's author; turning a kind off stops it", async () => {
  await writeNote(tito, "Que che parece o Herbal?", 3);
  await rosa.goto(url("/notes/3"));
  const thread = rosa.locator("article").filter({ hasText: "Que che parece o Herbal?" });
  await thread.locator("summary", { hasText: "Responder" }).click();
  await thread.getByLabel("Tu respuesta").fill("Moi ben escrito");
  // Where Tito can see it (a reply at Rosa's 10 would be past his 8).
  await thread.locator('select[name="position"]').selectOption("3");
  await thread.getByRole("button", { name: "Publicar respuesta" }).click();
  await expect(rosa.getByText("Moi ben escrito").filter({ visible: true })).toBeVisible();

  const panel = await openBell(tito);
  await expect(panel.getByText("Rosa ha respondido a tu nota en «O lapis do carpinteiro»")).toBeVisible();

  // Tito turns book news off: Rosa's next note doesn't reach him.
  await tito.goto("/es/me");
  await tito.getByLabel("Novedades en tus libros").uncheck();
  await tito.getByRole("button", { name: "Guardar" }).last().click();
  await expect(tito.getByText("Guardado.")).toBeVisible();
  await writeNote(rosa, "Unha máis", 4);
  // Only the earlier one, already read: nothing new about "Unha máis".
  const after = await openBell(tito);
  await expect(after.getByText(/novedad/)).toHaveText(["2 novedades en «O lapis do carpinteiro»"]);
});

test("the clock: a vote moving to voting and a meetup today, sent once", async () => {
  // Club time where it's past 10:00 right now, so the morning reminders run.
  const zone = ["Pacific/Kiritimati", "Asia/Tokyo", "Asia/Kolkata", "Europe/Madrid", "America/New_York", "Pacific/Honolulu"].find(
    (z) => {
      const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: z, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
      return h >= 10 && h <= 22;
    },
  )!;
  await setClubTimeZone(zone);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(),
  );
  await setMeeting(bookId, `${today}T23:30`, "A Alameda");
  const voteId = await newVotingVote("2031-05", [rosaId, titoId]);
  await resetDailyReminders();

  for (let i = 0; i < 2; i++) {
    const res = await fetch(`${BASE_URL}/api/cron`);
    expect(res.status).toBe(200);
  }
  const panel = await openBell(uxia);
  await expect(panel.getByText(/^Ya se puede votar el libro de mayo de 2031, hasta el /)).toHaveCount(1);
  await expect(panel.getByText("Hoy es la quedada de «O lapis do carpinteiro», a las 23:30 (A Alameda)")).toHaveCount(1);
  // Out of the way of later specs, which expect no running vote of theirs.
  await cancelVote(voteId);
});

test("a quiet week reaches only the readers who saw nothing new in this month's book", async ({ browser }) => {
  // This month's book, added over a week ago, with yesterday's note at
  // chapter 5. Lois is at 6 and sees it; Mera is at 3, so her week was quiet.
  const quietBook = await newBook("A semana calada", 10);
  await backdateBook(quietBook, 8 * 24 * 3600);
  const lois = await newMember(browser, "Lois");
  const mera = await newMember(browser, "Mera");
  await setProgress(lois.id, quietBook, 6);
  await setProgress(mera.id, quietBook, 3);
  await newNote(quietBook, rosaId, 5, "Onte no capítulo cinco", 24 * 3600);
  await resetDailyReminders();
  expect((await fetch(`${BASE_URL}/api/cron`)).status).toBe(200);

  const quiet = "Una semana sin nada nuevo en «A semana calada». ¿Qué te está pareciendo?";
  await expect((await openBell(mera.page)).getByText(quiet)).toHaveCount(1);
  await expect((await openBell(lois.page)).getByText("No tienes avisos de los últimos 30 días.")).toBeVisible();
});

test("Me shows this device's state and the test button only once it's on", async () => {
  await uxia.goto("/es/me");
  await expect(uxia.getByRole("heading", { name: "Avisos en este dispositivo" })).toBeVisible();
  await expect(uxia.getByText("Desactivados en este dispositivo.")).toBeVisible();
  await expect(uxia.getByRole("button", { name: "Activar avisos" })).toBeVisible();
  await expect(uxia.getByRole("button", { name: "Enviarme un aviso de prueba" })).toHaveCount(0);
  await expect(uxia.getByRole("heading", { name: "Qué te avisamos" })).toBeVisible();
});
