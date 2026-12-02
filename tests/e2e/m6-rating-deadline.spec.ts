// Ratings with a deadline (decided 2026-12-02): a club reading's blind
// ratings reveal by themselves at the book's meetup, or, without one, at
// the end of the month after its month, in the club's time zone. A view
// of the book (or Home, or Books) acts on a passed deadline before
// showing it, and so does the daily job. With no score at the deadline,
// the first one reveals it. Club raters who finished and haven't rated
// are invited on Home and reminded in the morning (three days after
// finishing, and the day before the deadline), once each; nobody is told
// who is missing, and no reminder carries a score.

import { expect, type Page, test } from "@playwright/test";

import {
  BASE_URL,
  ensureClub,
  inMonth,
  newBook,
  newMember,
  newRating,
  resetDailyReminders,
  revealedAt,
  revealedRatings,
  revealRatings,
  setClubTimeZone,
  setMeeting,
  setReading,
} from "./fixtures";

test.describe.configure({ mode: "serial" });

const DAY = 24 * 3600 * 1000;

// The club's time zone: one where it's between 10:00 and 21:00 now (so
// the morning reminders run and "tomorrow" holds for the whole spec) and
// whose month is the test machine's (newBook's months are the machine's).
// An earlier spec may have left the club anywhere, so it's set here.
const machineMonth = (() => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
})();
const zone = [
  Intl.DateTimeFormat().resolvedOptions().timeZone,
  "Europe/Madrid",
  "America/New_York",
  "Pacific/Honolulu",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Pacific/Kiritimati",
].find((z) => {
  const w = wall(new Date(), z);
  const hour = Number(w.slice(11, 13));
  return hour >= 10 && hour <= 21 && w.startsWith(machineMonth);
})!;

// "YYYY-MM-DDTHH:mm" in `z`: what a meetup stores.
function wall(at: Date, z: string = zone): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: z,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// A day as the block writes it in Spanish: "sábado", "14 de diciembre".
function esDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  const t = Date.UTC(y, m - 1, d);
  return {
    weekday: new Intl.DateTimeFormat("es", { weekday: "long", timeZone: "UTC" }).format(t),
    date: new Intl.DateTimeFormat("es", { day: "numeric", month: "long", timeZone: "UTC" }).format(t),
  };
}

// The last day of the month `offset` months from the machine's.
function lastDay(offset: number) {
  const now = new Date();
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth() + offset + 1, 0));
  return d.toISOString().slice(0, 10);
}

const meetupLine = (day: string) => {
  const { weekday, date } = esDay(day);
  return `Las notas se desvelan en la quedada, el ${weekday} ${date}.`;
};

let ana: Page;
let bea: Page;
let caio: Page;
let dani: Page;
const ids: Record<string, string> = {};
const book: Record<string, string> = {};

const rating = (page: Page) => page.locator("#rating");

async function rate(page: Page, score: number) {
  await rating(page).getByRole("radio", { name: String(score), exact: true }).check();
  await rating(page).getByRole("button", { name: /^(Puntuar|Cambiar la nota)$/ }).click();
}

async function bell(page: Page) {
  await page.goto("/es");
  await page.getByRole("button", { name: /^Avisos/ }).click();
  return page.getByRole("dialog");
}

async function cron() {
  for (let i = 0; i < 2; i++) expect((await fetch(`${BASE_URL}/api/cron`)).status).toBe(200);
}

test.beforeAll(async ({ browser }) => {
  await ensureClub();
  await setClubTimeZone(zone);
  const a = await newMember(browser, "Ana", { admin: true });
  const b = await newMember(browser, "Bea");
  const c = await newMember(browser, "Caio");
  const d = await newMember(browser, "Dani");
  [ana, bea, caio, dani] = [a.page, b.page, c.page, d.page];
  Object.assign(ids, { ana: a.id, bea: b.id, caio: c.id, dani: d.id });

  const now = Date.now();
  const finished = (monthOffset: number, finishedAt: Date | null = null) => ({
    joinedAt: inMonth(monthOffset),
    finishedAt,
  });
  // Club readings: Ana and Bea finished each one in its month.
  const club = async (title: string, monthOffset: number, extra?: (id: string) => Promise<void>) => {
    const id = await newBook(title, 10, { monthOffset });
    await setReading(ids.ana, id, 10, finished(monthOffset));
    await setReading(ids.bea, id, 10, finished(monthOffset));
    await extra?.(id);
    return id;
  };

  // Last month's, meetup ahead; Caio still halfway.
  book.meet = await club("Noite de temporal", -1, async (id) => {
    await setReading(ids.caio, id, 5, finished(-1));
    await setMeeting(id, `${wall(new Date(now + 10 * DAY)).slice(0, 10)}T20:00`, "A Alameda");
  });
  // This month's, no meetup: by the end of next month.
  book.noMeet = await club("Outono quedo", 0);
  // Two months ago, no meetup, one score: its deadline (the end of last
  // month) has passed.
  book.old = await club("Inverno longo", -2, (id) => newRating(ids.bea, id, 6));
  // Meetup passed, nobody rated.
  book.empty = await club("Sen notas", -1, (id) => setMeeting(id, wall(new Date(now - 2 * 3600 * 1000))));
  // For the daily job: a score, meetup ahead until the test moves it.
  book.job = await club("Pedra e sal", -1, async (id) => {
    await newRating(ids.ana, id, 9);
    await setMeeting(id, `${wall(new Date(now + 3 * DAY)).slice(0, 10)}T20:00`);
  });
  // This month's, meetup ahead: on Home as finished. Bea rated; Dani reads.
  book.home = await club("Casa de verán", 0, async (id) => {
    await newRating(ids.bea, id, 7);
    await setReading(ids.dani, id, 3);
    await setMeeting(id, `${wall(new Date(now + 5 * DAY)).slice(0, 10)}T20:00`);
  });
  // Reminders: finished four days ago (Ana, unrated; Bea, rated), Caio a
  // day ago.
  book.remind = await club("Marea baixa", -1, async (id) => {
    await setReading(ids.ana, id, 10, finished(-1, new Date(now - 4 * DAY)));
    await setReading(ids.bea, id, 10, finished(-1, new Date(now - 4 * DAY)));
    await setReading(ids.caio, id, 10, finished(-1, new Date(now - DAY)));
    await newRating(ids.bea, id, 8);
    await setMeeting(id, `${wall(new Date(now + 10 * DAY)).slice(0, 10)}T20:00`);
  });
  // The meetup is tomorrow: Ana finished four days ago (only tomorrow's
  // reminder), Bea rated.
  book.eve = await club("Véspera", -1, async (id) => {
    await setReading(ids.ana, id, 10, finished(-1, new Date(now - 4 * DAY)));
    await newRating(ids.bea, id, 5);
    await setMeeting(id, `${wall(new Date(now + DAY)).slice(0, 10)}T20:00`);
  });
  // Already revealed: no reminder for Ana, who never rated.
  book.revealed = await club("Xa desvelado", -1, async (id) => {
    await setReading(ids.ana, id, 10, finished(-1, new Date(now - 4 * DAY)));
    await revealedRatings(id, [[ids.bea, 4]]);
  });
  // Revealed and blind again: everyone finished, Bea rated, meetup ahead.
  const allFinished = async (id: string) => {
    await setReading(ids.caio, id, 10, finished(-1));
    await newRating(ids.bea, id, 6);
    await setMeeting(id, `${wall(new Date(now + 10 * DAY)).slice(0, 10)}T20:00`);
  };
  book.back = await club("Volta atrás", -1, allFinished);
  book.hide = await club("Ocultas", -1, allFinished);
});

async function editMeetup(page: Page, bookId: string, at: string) {
  await page.goto(`/es/books/${bookId}/edit`);
  await page.getByLabel("Fecha y hora de la quedada (opcional)").fill(at);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(new RegExp(`/es/books/${bookId}$`));
}

// Blind again: the count only, and nobody's score but your own.
async function expectBlind(page: Page, count: string) {
  await expect(rating(page).getByText(count)).toBeVisible();
  await expect(rating(page).getByRole("img")).toHaveCount(0);
  await expect(rating(page).getByRole("listitem")).toHaveCount(0);
  const html = await page.content();
  expect(html).not.toContain("Nota del club");
  expect(html).not.toContain("Quién puso qué");
  expect(html).not.toContain("Lecturas más tarde");
}

test("no meetup: the ratings reveal at the end of the next month, on the next view", async () => {
  // Its deadline passed before anyone looked: the view reveals it.
  expect(await revealedAt(book.old)).toBeNull();
  await ana.goto(`/es/books/${book.old}`);
  await expect(rating(ana).getByRole("img", { name: "Nota del club: 6 de 10" })).toBeVisible();
  expect(await revealedAt(book.old)).not.toBeNull();
  // Ana hadn't rated: she rates as a later reading.
  await expect(rating(ana).getByText("Ya lo has terminado: puedes puntuarlo. Tu nota irá aparte de la del club.")).toBeVisible();

  // This month's book: by the last day of next month.
  await ana.goto(`/es/books/${book.noMeet}`);
  await expect(rating(ana).getByText(`Las notas se desvelan el ${esDay(lastDay(1)).date}.`)).toBeVisible();
  await expect(
    rating(ana).getByText("Hasta entonces nadie ve las notas, salvo que todo el club puntúe antes."),
  ).toBeVisible();
});

test("the block says when they reveal, follows the meetup, and shows no score before", async () => {
  const first = wall(new Date(Date.now() + 10 * DAY)).slice(0, 10);
  await ana.goto(`/es/books/${book.meet}`);
  await expect(rating(ana).getByText("Aún nadie ha puntuado")).toBeVisible();
  await expect(rating(ana).getByText(meetupLine(first))).toBeVisible();
  await rate(ana, 7);
  await expect(rating(ana).getByText("1 de 3 ha puntuado")).toBeVisible();

  // Moved to another day: the line follows.
  const moved = wall(new Date(Date.now() + 12 * DAY)).slice(0, 10);
  await setMeeting(book.meet, `${moved}T19:00`, "A Alameda");
  await bea.goto(`/es/books/${book.meet}`);
  await expect(rating(bea).getByText("1 de 3 ha puntuado")).toBeVisible();
  await expect(rating(bea).getByText(meetupLine(moved))).toBeVisible();
  // The count only: no score, no average, nobody named.
  await expect(rating(bea).getByRole("listitem")).toHaveCount(0);
  const html = await bea.content();
  expect(html).not.toContain("Nota del club");
  expect(html).not.toContain("Quién puso qué");
  expect(html).not.toContain("Tu nota:");
});

test("a meetup that has passed reveals them on the next view, and the readers hear", async () => {
  // Moved to earlier today, already over.
  await setMeeting(book.meet, wall(new Date(Date.now() - 3600 * 1000)), "A Alameda");
  await bea.goto(`/es/books/${book.meet}`);
  await expect(rating(bea).getByRole("img", { name: "Nota del club: 7 de 10" })).toBeVisible();
  await expect(rating(bea).getByText(/Tu nota irá aparte de la del club/)).toBeVisible();
  // Every reader, the halfway one included, once.
  for (const page of [ana, bea, caio]) {
    await expect((await bell(page)).getByText("Ya está la valoración de «Noite de temporal»")).toHaveCount(1);
  }
});

test("no score at the deadline: it waits, and the first score reveals it at once", async () => {
  await ana.goto(`/es/books/${book.empty}`);
  await expect(rating(ana).getByText("Aún nadie ha puntuado")).toBeVisible();
  await expect(rating(ana).getByText("Las notas se desvelan con la primera que llegue.")).toBeVisible();
  await cron();
  expect(await revealedAt(book.empty)).toBeNull();
  await rate(ana, 8);
  await expect(rating(ana).getByRole("img", { name: "Nota del club: 8 de 10" })).toBeVisible();
  await bea.goto(`/es/books/${book.empty}`);
  await expect(rating(bea).getByRole("img", { name: "Nota del club: 8 de 10" })).toBeVisible();
  await expect(rating(bea).getByText(/Tu nota irá aparte de la del club/)).toBeVisible();
});

test("the daily job reveals a passed deadline nobody has looked at, once", async () => {
  await setMeeting(book.job, wall(new Date(Date.now() - 3600 * 1000)));
  expect(await revealedAt(book.job)).toBeNull();
  await cron();
  expect(await revealedAt(book.job)).not.toBeNull();
  await expect((await bell(bea)).getByText("Ya está la valoración de «Pedra e sal»")).toHaveCount(1);
});

test("Home invites a finished club reader who hasn't rated, and lands on the block", async () => {
  const card = (page: Page, title: string) =>
    page.locator("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  await bea.goto("/es");
  await expect(card(bea, "Casa de verán")).toBeVisible();
  // Bea has rated.
  await expect(card(bea, "Casa de verán").getByRole("link", { name: "Ponle nota" })).toHaveCount(0);
  // Dani is halfway: his card is the reading one, with no invite.
  await dani.goto("/es");
  await expect(card(dani, "Casa de verán")).toBeVisible();
  await expect(dani.getByRole("link", { name: "Ponle nota" })).toHaveCount(0);

  await ana.goto("/es");
  await card(ana, "Casa de verán").getByRole("link", { name: "Ponle nota" }).click();
  await expect(ana).toHaveURL(new RegExp(`/es/books/${book.home}#rating$`));
  await expect(rating(ana)).toBeFocused();
  await expect(rating(ana).getByText("1 de 3 ha puntuado")).toBeVisible();
  // Back to Home and in again: focused again.
  await ana.goBack();
  await expect(card(ana, "Casa de verán")).toBeVisible();
  await card(ana, "Casa de verán").getByRole("link", { name: "Ponle nota" }).click();
  await expect(ana).toHaveURL(new RegExp(`/es/books/${book.home}#rating$`));
  await expect(rating(ana)).toBeFocused();

  // Once revealed, no more invite.
  await revealRatings(book.home);
  await ana.goto("/es");
  await expect(card(ana, "Casa de verán")).toBeVisible();
  await expect(card(ana, "Casa de verán").getByRole("link", { name: "Ponle nota" })).toHaveCount(0);
});

test("reminders to rate: three days after finishing and the day before, once each, titles only", async () => {
  await resetDailyReminders();
  await cron();
  // Again on another morning: still once.
  await resetDailyReminders();
  await cron();

  const panel = await bell(ana);
  // An unread one ends in " (sin leer)" for screen readers.
  const finished = panel.getByText(/^Ya has terminado «[^»]*»: ¿qué nota le pones\?( \(sin leer\))?$/);
  const eve = panel.getByText(/^Mañana se desvelan las notas de «[^»]*»: aún no lo has puntuado( \(sin leer\))?$/);
  await expect(panel.getByText("Ya has terminado «Marea baixa»: ¿qué nota le pones?")).toHaveCount(1);
  await expect(panel.getByText("Mañana se desvelan las notas de «Véspera»: aún no lo has puntuado")).toHaveCount(1);
  // Only those two: not the eve's book again, not a revealed one, not a
  // book with no finishing date.
  await expect(finished).toHaveCount(1);
  await expect(eve).toHaveCount(1);
  // It leads to the rating block.
  await panel.getByText("Ya has terminado «Marea baixa»: ¿qué nota le pones?").click();
  await expect(ana).toHaveURL(new RegExp(`/es/books/${book.remind}#rating$`));
  await expect(rating(ana)).toBeFocused();

  // Bea rated both; Caio finished only a day ago.
  for (const page of [bea, caio]) {
    const p = await bell(page);
    await expect(p.getByText(/qué nota le pones|aún no lo has puntuado/)).toHaveCount(0);
  }
});

test("moving the meetup to the past reveals them; back to the future, blind again", async () => {
  await editMeetup(ana, book.back, wall(new Date(Date.now() - 3600 * 1000)));
  await expect(rating(ana).getByRole("img", { name: "Nota del club: 6 de 10" })).toBeVisible();
  expect(await revealedAt(book.back)).not.toBeNull();
  // Caio, who hadn't rated, rates as a later reading.
  await caio.goto(`/es/books/${book.back}`);
  await rate(caio, 9);
  await expect(rating(caio).getByText("1 lectura más tarde: 9 de 10")).toBeVisible();

  // The meetup moves ahead again, and Ana still hasn't rated: blind again,
  // and Caio's score counts with the club, changeable.
  await editMeetup(ana, book.back, `${wall(new Date(Date.now() + 10 * DAY)).slice(0, 10)}T20:00`);
  expect(await revealedAt(book.back)).toBeNull();
  await expectBlind(ana, "2 de 3 han puntuado");
  await caio.goto(`/es/books/${book.back}`);
  await expectBlind(caio, "2 de 3 han puntuado");
  await expect(rating(caio).getByText("Tu nota: 9. Puedes cambiarla hasta que se desvele la valoración.")).toBeVisible();
  await expect(rating(caio).getByRole("radio", { name: "9", exact: true })).toBeChecked();
  // Ana's score completes it: revealed again, all three with the club.
  await ana.goto(`/es/books/${book.back}`);
  await rate(ana, 6);
  await expect(rating(ana).getByRole("img", { name: "Nota del club: 7 de 10" })).toBeVisible();
  await expect(rating(ana).getByText(/lectura más tarde/)).toHaveCount(0);
});

test("an admin reveals early, hides them again, and they reveal at the deadline", async () => {
  test.setTimeout(60_000);
  await ana.goto(`/es/books/${book.hide}`);
  await rating(ana).getByText("Desvelar la valoración").click();
  await rating(ana).getByRole("button", { name: "Sí, desvelarla" }).click();
  await expect(rating(ana).getByRole("img", { name: "Nota del club: 6 de 10" })).toBeVisible();

  await rating(ana).getByText("Ocultar las notas otra vez").click();
  await expect(rating(ana).getByText(/volverán a ser a ciegas/)).toBeVisible();
  await rating(ana).getByRole("button", { name: "Sí, ocultarlas" }).click();
  await expectBlind(ana, "1 de 3 ha puntuado");
  expect(await revealedAt(book.hide)).toBeNull();
  // Books (her own shelf), reached by a client navigation, has no
  // revealed copy left.
  await ana.getByRole("link", { name: "Libros", exact: true }).click();
  await expect(ana.getByRole("button", { name: /^Ocultas,/ }).first()).toBeVisible();
  await expect(ana.getByRole("button", { name: /^Ocultas,.*Nota del club/ })).toBeHidden();
  // Not an admin: no hiding. Bea's score is hers to change again.
  await bea.goto(`/es/books/${book.hide}`);
  await expectBlind(bea, "1 de 3 ha puntuado");
  await expect(rating(bea).getByRole("radio", { name: "6", exact: true })).toBeChecked();
  await expect(rating(bea).getByText("Ocultar las notas otra vez")).toHaveCount(0);
  // Hiding told nobody: Bea heard of the reveal once.
  await expect((await bell(bea)).getByText("Ya está la valoración de «Ocultas»")).toHaveCount(1);

  // The meetup comes: revealed again, and the readers hear again.
  await setMeeting(book.hide, wall(new Date(Date.now() - 3600 * 1000)));
  await bea.goto(`/es/books/${book.hide}`);
  await expect(rating(bea).getByRole("img", { name: "Nota del club: 6 de 10" })).toBeVisible();
  await expect((await bell(bea)).getByText("Ya está la valoración de «Ocultas»")).toHaveCount(2);
  // Past the deadline, hiding would bounce right back: no button.
  await ana.goto(`/es/books/${book.hide}`);
  await expect(rating(ana).getByRole("img", { name: "Nota del club: 6 de 10" })).toBeVisible();
  await expect(rating(ana).getByText("Ocultar las notas otra vez")).toHaveCount(0);
});
