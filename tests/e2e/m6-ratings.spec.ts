// M6: blind ratings. Club readers who finished the book score it 1 to 10
// without seeing anyone else's score or an average, only how many have
// rated; the last score (or an admin, or the last missing rater leaving)
// reveals the club's rating, which is then fixed and shown with who gave
// what. Later readers rate once they finish, shown apart. A book with a
// single reader in its month, or whose month hasn't started, has no
// rating.

import { expect, type Page, test } from "@playwright/test";

import {
  ensureClub,
  joinedAt,
  newBook,
  newMember,
  newRating,
  revealRatings,
  setJoinedAt,
  setClubTimeZone,
  setLeft,
  setProgress,
} from "./fixtures";

test.describe.configure({ mode: "serial" });

let ana: Page;
let bea: Page;
let caio: Page;
let dani: Page;
let eva: Page;
let fran: Page;
let gil: Page;
const ids: Record<string, string> = {};
let blindBook: string;
let earlyBook: string;
let pastBook: string;
let leftBook: string;
let rejoinBook: string;
let soloBook: string;
let upcomingBook: string;

const rating = (page: Page) => page.locator("#rating");

async function rate(page: Page, score: number) {
  await rating(page).getByRole("radio", { name: String(score), exact: true }).check();
  // "Puntuar" the first time, "Cambiar la nota" after.
  await rating(page).getByRole("button", { name: /^(Puntuar|Cambiar la nota)$/ }).click();
}

async function bell(page: Page) {
  await page.goto("/es");
  await page.getByRole("button", { name: /^Avisos/ }).click();
  return page.getByRole("dialog");
}

// "Ana … 7" in the list of who gave what.
const scoreOf = (page: Page, list: string, name: string) =>
  rating(page)
    .locator("div")
    .filter({ has: page.getByRole("heading", { name: list }) })
    .getByRole("listitem")
    .filter({ hasText: name });

test.beforeAll(async ({ browser }) => {
  await ensureClub();
  // newBook's months are the test machine's; an earlier spec leaves the
  // club in Tokyo, where on a month's last evening it's already next month.
  await setClubTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  blindBook = await newBook("Follas de outono", 10);
  earlyBook = await newBook("Mar de fondo", 10);
  pastBook = await newBook("A casa do faro", 10, { monthOffset: -1 });
  leftBook = await newBook("Camiños de ferro", 10);
  rejoinBook = await newBook("Volta ao porto", 10, { monthOffset: -1 });
  soloBook = await newBook("Lectura de unha soa", 10, { monthOffset: -1 });
  upcomingBook = await newBook("Aínda por vir", 10, { monthOffset: 1 });
  const a = await newMember(browser, "Ana", { admin: true, avatar: "🦊" });
  const b = await newMember(browser, "Bea", { avatar: "🐺" });
  const c = await newMember(browser, "Caio", { avatar: "🐌" });
  const d = await newMember(browser, "Dani", { avatar: "🦉" });
  const e = await newMember(browser, "Eva", { avatar: "🐢" });
  const f = await newMember(browser, "Fran", { avatar: "🐙" });
  const g = await newMember(browser, "Gil", { avatar: "🦀" });
  [ana, bea, caio, dani, eva, fran, gil] = [a.page, b.page, c.page, d.page, e.page, f.page, g.page];
  Object.assign(ids, { ana: a.id, bea: b.id, caio: c.id, eva: e.id, fran: f.id, gil: g.id });
  // Three club readers; Caio is still halfway.
  for (const [book, readers] of [
    [blindBook, [a.id, b.id]],
    [earlyBook, [a.id, b.id]],
    [pastBook, [a.id, b.id]],
    [leftBook, [a.id, b.id]],
    [rejoinBook, [a.id, b.id, f.id, g.id]],
    [soloBook, [a.id]],
    [upcomingBook, [a.id, b.id]],
  ] as const) {
    for (const id of readers) await setProgress(id, book, 10);
  }
  await setProgress(c.id, blindBook, 5);
  await setProgress(c.id, leftBook, 3);
});

test("blind: only finished readers rate; everyone sees how many have, never a score", async () => {
  await ana.goto(`/es/books/${blindBook}`);
  await expect(ana.getByRole("heading", { name: "Valoración" })).toBeVisible();
  await expect(rating(ana).getByText("Aún nadie ha puntuado")).toBeVisible();
  await rate(ana, 8);
  await expect(rating(ana).getByText("Tu nota: 8. Puedes cambiarla hasta que se desvele la valoración.")).toBeVisible();
  await expect(rating(ana).getByText("1 de 3 ha puntuado")).toBeVisible();
  // It can change until the reveal, and the stamp follows.
  await rate(ana, 7);
  await expect(rating(ana).getByText("Tu nota: 7.", { exact: false })).toBeVisible();
  await expect(rating(ana).getByRole("radio", { name: "7", exact: true })).toBeChecked();

  // Bea: the count, no score, nothing picked, no average, no names.
  await bea.goto(`/es/books/${blindBook}`);
  await expect(rating(bea).getByText("1 de 3 ha puntuado")).toBeVisible();
  await expect(rating(bea).getByText(/Tu nota:/)).toHaveCount(0);
  await expect(rating(bea).getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(rating(bea).getByRole("img")).toHaveCount(0);
  await expect(rating(bea).getByRole("listitem")).toHaveCount(0);
  await rate(bea, 9);
  await expect(rating(bea).getByText("2 de 3 han puntuado")).toBeVisible();
  // Not an admin: no early reveal.
  await expect(rating(bea).getByText("Desvelar la valoración")).toHaveCount(0);

  // Caio is halfway: he'll rate when he finishes.
  await caio.goto(`/es/books/${blindBook}`);
  await expect(rating(caio).getByText("2 de 3 han puntuado")).toBeVisible();
  await expect(rating(caio).getByText("Cuando lo termines, podrás puntuarlo.")).toBeVisible();
  await expect(rating(caio).getByRole("radio")).toHaveCount(0);

  // Dani doesn't read it: seeing it all shows the count, nothing to rate.
  await dani.goto(`/es/books/${blindBook}`);
  await dani.getByText("Ver todo, con spoilers").click();
  await dani.getByRole("button", { name: "Sí, enséñamelo todo" }).click();
  await expect(rating(dani).getByText("2 de 3 han puntuado")).toBeVisible();
  await expect(rating(dani).getByRole("radio")).toHaveCount(0);
  // No score or name reaches the page at all.
  const html = await dani.content();
  expect(html).not.toContain("Tu nota");
  expect(html).not.toContain("Nota del club");
  expect(html).not.toContain("Quién puso qué");
});

test("the last club rater's score reveals it, with who gave what, and the readers hear of it", async () => {
  await setProgress(ids.caio, blindBook, 10);
  await caio.goto(`/es/books/${blindBook}`);
  await rate(caio, 6);
  // (7 + 9 + 6) / 3
  await expect(rating(caio).getByRole("img", { name: "Nota del club: 7,3 de 10" })).toBeVisible();
  await expect(rating(caio).getByText("(3 puntuaciones)")).toBeVisible();
  // A club score is in the list now, not on its own line.
  await expect(rating(caio).getByText(/Tu nota/)).toBeHidden();
  await expect(rating(caio).getByRole("radio")).toHaveCount(0);
  const list = "Quién puso qué en el club";
  await expect(scoreOf(caio, list, "Ana")).toContainText("7");
  await expect(scoreOf(caio, list, "Bea")).toContainText("9");
  await expect(scoreOf(caio, list, "Caio")).toContainText("6");

  await ana.goto(`/es/books/${blindBook}`);
  await expect(rating(ana).getByRole("img", { name: "Nota del club: 7,3 de 10" })).toBeVisible();
  await expect(rating(ana).getByRole("radio")).toHaveCount(0);

  // Everyone reading it, the last rater included.
  await expect((await bell(ana)).getByText("Ya está la valoración de «Follas de outono»")).toBeVisible();
  await expect((await bell(caio)).getByText("Ya está la valoración de «Follas de outono»")).toBeVisible();
});

test("an admin reveals it early; a club reader who hadn't rated rates as a later reading", async () => {
  await ana.goto(`/es/books/${earlyBook}`);
  // Nothing to reveal before the first score.
  await expect(rating(ana).getByText("Desvelar la valoración")).toHaveCount(0);
  await rate(ana, 5);
  await expect(rating(ana).getByText("1 de 2 ha puntuado")).toBeVisible();
  await rating(ana).getByText("Desvelar la valoración").click();
  await expect(rating(ana).getByText(/Las notas que hay ahora se verán, con el nombre/)).toBeVisible();
  await rating(ana).getByRole("button", { name: "Sí, desvelarla" }).click();
  await expect(rating(ana).getByRole("img", { name: "Nota del club: 5 de 10" })).toBeVisible();
  await expect(rating(ana).getByText("(1 puntuación)")).toBeVisible();

  await bea.goto(`/es/books/${earlyBook}`);
  await expect(rating(bea).getByRole("img", { name: "Nota del club: 5 de 10" })).toBeVisible();
  await expect(rating(bea).getByText(/Tu nota irá aparte de la del club/)).toBeVisible();
  await rate(bea, 9);
  await expect(rating(bea).getByText("1 lectura más tarde: 9 de 10")).toBeVisible();
  await expect(rating(bea).getByText(/Tu nota: 9\. Va aparte/)).toBeVisible();
  await expect(scoreOf(bea, "Lecturas más tarde", "Bea")).toContainText("9");
  await expect(scoreOf(bea, "Quién puso qué en el club", "Ana")).toContainText("5");
  // The club's rating didn't move.
  await expect(rating(bea).getByRole("img", { name: "Nota del club: 5 de 10" })).toBeVisible();

  // Bea hears of it; Ana, who revealed it, doesn't.
  await expect((await bell(bea)).getByText("Ya está la valoración de «Mar de fondo»")).toBeVisible();
  await expect((await bell(ana)).getByText("Ya está la valoración de «Mar de fondo»")).toBeHidden();
});

test("a late reader of a past book rates once finished, shown apart", async () => {
  await newRating(ids.ana, pastBook, 8);
  await newRating(ids.bea, pastBook, 6);
  await revealRatings(pastBook);
  // Eva joins after its month ended: not a club reader.
  await setProgress(ids.eva, pastBook, 4);
  await setJoinedAt(ids.eva, pastBook, new Date());

  await eva.goto(`/es/books/${pastBook}`);
  await expect(rating(eva).getByRole("img", { name: "Nota del club: 7 de 10" })).toBeVisible();
  await expect(rating(eva).getByText("Cuando lo termines, podrás puntuarlo.")).toBeVisible();
  await expect(rating(eva).getByRole("radio")).toHaveCount(0);

  await setProgress(ids.eva, pastBook, 10);
  await eva.goto(`/es/books/${pastBook}`);
  await rate(eva, 10);
  await expect(rating(eva).getByText("1 lectura más tarde: 10 de 10")).toBeVisible();
  // And can change it any time.
  await rate(eva, 9);
  await expect(rating(eva).getByText("1 lectura más tarde: 9 de 10")).toBeVisible();
  await expect(rating(eva).getByRole("img", { name: "Nota del club: 7 de 10" })).toBeVisible();

  await ana.goto(`/es/books/${pastBook}`);
  await expect(rating(ana).getByText("1 lectura más tarde: 9 de 10")).toBeVisible();
  await expect(scoreOf(ana, "Lecturas más tarde", "Eva")).toContainText("9");
});

test("the last missing rater leaving the book doesn't reveal it: the deadline or an admin does", async () => {
  await newRating(ids.ana, leftBook, 4);
  await newRating(ids.bea, leftBook, 8);
  await caio.goto(`/es/books/${leftBook}`);
  await expect(rating(caio).getByText("2 de 3 han puntuado")).toBeVisible();
  await caio.getByRole("button", { name: "Dejar de leerlo" }).click();
  await expect(caio.getByRole("button", { name: "Me apunto" })).toBeVisible();
  // Leaving to see the blind scores doesn't show them (2026-12-09).
  await expect(rating(caio).getByRole("img", { name: /Nota del club/ })).toBeHidden();
  await bea.goto(`/es/books/${leftBook}`);
  await expect(rating(bea).getByText("2 de 2 han puntuado")).toBeVisible();
  await expect(rating(bea).getByRole("img", { name: /Nota del club/ })).toBeHidden();
  await expect((await bell(bea)).getByText("Ya está la valoración de «Camiños de ferro»")).toBeHidden();
});

test("someone who left in the book's month and rejoins counts as joining now: a later reader", async () => {
  // Fran left before the book's month ended; Gil after it.
  const now = new Date();
  await setLeft(ids.fran, rejoinBook, new Date(now.getFullYear(), now.getMonth(), 1 - 10));
  await setLeft(ids.gil, rejoinBook, now);
  await fran.goto(`/es/books/${rejoinBook}`);
  await expect(rating(fran).getByText(/^Lo dejaste\. Si vuelves a apuntarte/)).toBeVisible();
  await fran.getByRole("button", { name: "Me apunto" }).click();
  await expect(rating(fran).getByText(/No lo leíste con el club en su mes/)).toBeVisible();
  await expect(rating(fran).getByRole("radio")).toHaveCount(0);
  // Joined now, after its month.
  expect((await joinedAt(ids.fran, rejoinBook)).getTime()).toBeGreaterThan(Date.now() - 60_000);

  // Gil read it with the club (he left after its month): rejoining keeps
  // him a club reader, and he rates with the club.
  await gil.goto(`/es/books/${rejoinBook}`);
  await gil.getByRole("button", { name: "Me apunto" }).click();
  await expect(rating(gil).getByRole("button", { name: "Puntuar" })).toBeVisible();
  expect((await joinedAt(ids.gil, rejoinBook)).getTime()).toBe(0);

  // Ana, Bea and Gil make the club's rating; Fran doesn't count.
  await ana.goto(`/es/books/${rejoinBook}`);
  await expect(rating(ana).getByText("Aún nadie ha puntuado")).toBeVisible();
  await rate(ana, 7);
  await expect(rating(ana).getByText("1 de 3 ha puntuado")).toBeVisible();
});

test("no rating for a past book with a single reader, nor before a book's month", async () => {
  await ana.goto(`/es/books/${soloBook}`);
  await expect(ana.getByRole("heading", { name: "Lectura de unha soa", level: 1 })).toBeVisible();
  await expect(ana.getByRole("heading", { name: "Valoración" })).toBeHidden();
  await expect(rating(ana)).toBeHidden();

  await ana.goto(`/es/books/${upcomingBook}`);
  await expect(ana.getByRole("heading", { name: "Aínda por vir", level: 1 })).toBeVisible();
  await expect(rating(ana)).toBeHidden();
});
