// M6: blind ratings. Club readers score a book 1 to 10 without seeing
// anyone else's score or an average, only how many have rated; the last
// score (or an admin) reveals the club's rating, which is then fixed.
// Later readers rate once they finish, shown apart. A book with a single
// reader in its month isn't a club reading and has no rating.

import { expect, type Page, test } from "@playwright/test";

import { ensureClub, newBook, newMember, newRating, revealRatings, setJoinedAt, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

let ana: Page;
let bea: Page;
let caio: Page;
let dani: Page;
let eva: Page;
const ids: Record<string, string> = {};
let blindBook: string;
let earlyBook: string;
let pastBook: string;
let soloBook: string;

const rating = (page: Page) => page.locator("#rating");

async function rate(page: Page, score: number) {
  await rating(page).getByRole("radio", { name: String(score), exact: true }).check();
  // "Puntuar" the first time, "Cambiar nota" after.
  await rating(page).getByRole("button", { name: /^(Puntuar|Cambiar nota)$/ }).click();
}

test.beforeAll(async ({ browser }) => {
  await ensureClub();
  blindBook = await newBook("Follas de outono", 10);
  earlyBook = await newBook("Mar de fondo", 10);
  pastBook = await newBook("A casa do faro", 10, { monthOffset: -1 });
  soloBook = await newBook("Lectura de unha soa", 10, { monthOffset: -1 });
  const a = await newMember(browser, "Ana", { admin: true, avatar: "🦊" });
  const b = await newMember(browser, "Bea", { avatar: "🐺" });
  const c = await newMember(browser, "Caio", { avatar: "🐌" });
  const d = await newMember(browser, "Dani", { avatar: "🦉" });
  const e = await newMember(browser, "Eva", { avatar: "🐢" });
  [ana, bea, caio, dani, eva] = [a.page, b.page, c.page, d.page, e.page];
  Object.assign(ids, { ana: a.id, bea: b.id, caio: c.id, eva: e.id });
  // Three club readers; Caio is still halfway (the rating often comes at
  // the meetup).
  await setProgress(a.id, blindBook, 10);
  await setProgress(b.id, blindBook, 10);
  await setProgress(c.id, blindBook, 5);
  await setProgress(a.id, earlyBook, 10);
  await setProgress(b.id, earlyBook, 10);
  await setProgress(a.id, pastBook, 10);
  await setProgress(b.id, pastBook, 10);
  await setProgress(a.id, soloBook, 10);
});

test("blind: each rater sees only their own score; everyone sees how many have rated", async () => {
  await ana.goto(`/es/books/${blindBook}`);
  await expect(ana.getByRole("heading", { name: "Valoración" })).toBeVisible();
  await expect(rating(ana).getByText("0 de 3 han puntuado")).toBeVisible();
  await rate(ana, 8);
  await expect(rating(ana).getByText("Tu nota: 8. Puedes cambiarla hasta que se desvele la valoración.")).toBeVisible();
  await expect(rating(ana).getByText("1 de 3 ha puntuado")).toBeVisible();
  // It can change until the reveal, and the stamp follows.
  await rate(ana, 7);
  await expect(rating(ana).getByText("Tu nota: 7.", { exact: false })).toBeVisible();
  await expect(rating(ana).getByRole("radio", { name: "7", exact: true })).toBeChecked();
  await expect(rating(ana).getByText("1 de 3 ha puntuado")).toBeVisible();

  // Bea: the count, no score, nothing picked, no average.
  await bea.goto(`/es/books/${blindBook}`);
  await expect(rating(bea).getByText("1 de 3 ha puntuado")).toBeVisible();
  await expect(rating(bea).getByText(/Tu nota:/)).toHaveCount(0);
  await expect(rating(bea).getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(rating(bea).getByRole("img")).toHaveCount(0);
  await rate(bea, 9);
  await expect(rating(bea).getByText("2 de 3 han puntuado")).toBeVisible();
  // Not an admin: no early reveal.
  await expect(rating(bea).getByText("Desvelar la valoración")).toHaveCount(0);

  // Dani doesn't read it: seeing it all shows the count, nothing to rate.
  await dani.goto(`/es/books/${blindBook}`);
  await dani.getByText("Ver todo, con spoilers").click();
  await dani.getByRole("button", { name: "Sí, enséñamelo todo" }).click();
  await expect(rating(dani).getByText("2 de 3 han puntuado")).toBeVisible();
  await expect(rating(dani).getByRole("radio")).toHaveCount(0);
  await expect(rating(dani).getByRole("img")).toHaveCount(0);
  // No score reaches the page at all.
  const html = await dani.content();
  expect(html).not.toContain("Tu nota");
  expect(html).not.toContain("Nota del club");
});

test("the last club rater's score reveals the club's rating, fixed from then on", async () => {
  await caio.goto(`/es/books/${blindBook}`);
  await expect(rating(caio).getByText("2 de 3 han puntuado")).toBeVisible();
  await rate(caio, 6);
  // (7 + 9 + 6) / 3
  await expect(rating(caio).getByRole("img", { name: "Nota del club: 7,3 de 10" })).toBeVisible();
  await expect(rating(caio).getByText("(3 puntuaciones)")).toBeVisible();
  await expect(rating(caio).getByText("Tu nota: 6", { exact: true })).toBeVisible();
  await expect(rating(caio).getByRole("radio")).toHaveCount(0);

  await ana.goto(`/es/books/${blindBook}`);
  await expect(rating(ana).getByRole("img", { name: "Nota del club: 7,3 de 10" })).toBeVisible();
  await expect(rating(ana).getByText("Tu nota: 7", { exact: true })).toBeVisible();
  await expect(rating(ana).getByRole("radio")).toHaveCount(0);
  // Nobody's score but your own.
  await expect(rating(ana).getByText(/Bea|Caio/)).toHaveCount(0);
});

test("an admin reveals it early; a club reader who hadn't rated rates as a later reading", async () => {
  await ana.goto(`/es/books/${earlyBook}`);
  // Nothing to reveal before the first score.
  await expect(rating(ana).getByText("Desvelar la valoración")).toHaveCount(0);
  await rate(ana, 5);
  await expect(rating(ana).getByText("1 de 2 ha puntuado")).toBeVisible();
  await rating(ana).getByText("Desvelar la valoración").click();
  await expect(rating(ana).getByText(/ya no se podrán cambiar/)).toBeVisible();
  await rating(ana).getByRole("button", { name: "Sí, desvelarla" }).click();
  await expect(rating(ana).getByRole("img", { name: "Nota del club: 5 de 10" })).toBeVisible();
  await expect(rating(ana).getByText("(1 puntuación)")).toBeVisible();

  await bea.goto(`/es/books/${earlyBook}`);
  await expect(rating(bea).getByRole("img", { name: "Nota del club: 5 de 10" })).toBeVisible();
  await expect(rating(bea).getByText(/Tu nota irá aparte de la del club/)).toBeVisible();
  await rate(bea, 9);
  await expect(rating(bea).getByText("1 lectura más tarde: 9 de 10")).toBeVisible();
  await expect(rating(bea).getByText(/Tu nota: 9\. Va aparte/)).toBeVisible();
  // The club's rating didn't move.
  await expect(rating(bea).getByRole("img", { name: "Nota del club: 5 de 10" })).toBeVisible();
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
});

test("a past book with a single reader has no rating", async () => {
  await ana.goto(`/es/books/${soloBook}`);
  await expect(ana.getByRole("heading", { name: "Lectura de unha soa", level: 1 })).toBeVisible();
  await expect(ana.getByRole("heading", { name: "Valoración" })).toBeHidden();
  await expect(rating(ana)).toBeHidden();
});
