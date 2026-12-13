// M5: votes. An admin opens a vote for a month; everyone puts forward one
// book (optionally without their name, revealed when it closes), then
// stamps 3-2-1; once it closes everyone sees the points and who stamped
// what, and an admin confirms the winner, which becomes the month's book.
// Each step says what comes next (the club asked where the vote was).

import { expect, type Page, test } from "@playwright/test";

import { emptyClub, ensureClub, newMember, setClubTimeZone, voteDeadlines } from "./fixtures";

test.describe.configure({ mode: "serial" });

let ana: Page; // admin
let breixo: Page;
let carme: Page;
let dani: Page;
let voteUrl: string;
let voteDay: string; // "25 de diciembre", the vote's last day in the club's zone

test.beforeAll(async ({ browser }) => {
  await ensureClub(10);
  await emptyClub();
  // Far from the server's UTC, so a deadline read in the wrong zone shows.
  await setClubTimeZone("Asia/Tokyo");
  ana = (await newMember(browser, "Ana", { admin: true, avatar: "🦊" })).page;
  breixo = (await newMember(browser, "Breixo", { avatar: "🐺" })).page;
  carme = (await newMember(browser, "Carme", { avatar: "🐝" })).page;
  dani = (await newMember(browser, "Dani", { avatar: "🐙" })).page;
});

const candidate = (page: Page, title: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title, exact: true }) });

// Taps the seal worth `points` under a book, as a member does (the radio
// itself is visually hidden behind it).
async function stamp(page: Page, points: number, title: string) {
  const radio = page.getByRole("radio", { name: `Sello de ${points} ${points === 1 ? "punto" : "puntos"} para «${title}»` });
  await page.locator(`label[for="${await radio.getAttribute("id")}"]`).click();
  await expect(radio).toBeChecked();
}

test("only an admin opens a vote, from Club, with deadlines at 22:00 club time", async () => {
  await breixo.goto("/es/club");
  await expect(breixo.getByRole("link", { name: "Abrir una votación" })).toHaveCount(0);
  await breixo.goto("/es/votes/new");
  await expect(breixo.getByText("Solo quien administra el club puede hacer esto.")).toBeVisible();

  await ana.goto("/es/club");
  await ana.getByRole("link", { name: "Abrir una votación" }).click();
  await expect(ana.getByRole("heading", { name: "Nueva votación" })).toBeVisible();
  await expect(ana.getByText("Hora del club (Asia/Tokyo).")).toBeVisible();
  await expect(ana.getByLabel("Propuestas hasta")).toHaveValue(/T22:00$/);
  await expect(ana.getByLabel("Votación hasta")).toHaveValue(/T22:00$/);
  await ana.getByRole("button", { name: "Abrir la votación" }).click();
  await expect(ana).toHaveURL(/\/es\/votes\/[0-9a-f-]{36}$/);
  voteUrl = new URL(ana.url()).pathname;
  await expect(ana.getByText(/^Propuestas hasta el .*, 22:00$/)).toBeVisible();
  // Votes belong to Club in the bottom navigation.
  await expect(ana.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Club" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // Stored as the instant 22:00 is in Tokyo, whatever the server's zone.
  const { suggestUntil, voteUntil } = await voteDeadlines(voteUrl.split("/").pop()!);
  const tokyo = (d: Date) => d.toLocaleTimeString("en-GB", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" });
  expect(tokyo(suggestUntil)).toBe("22:00");
  expect(tokyo(voteUntil)).toBe("22:00");
  expect(voteUntil.getTime() - suggestUntil.getTime()).toBe(7 * 24 * 3600 * 1000);

  // The call says what comes next: until when the vote runs (with its month).
  voteDay = new Intl.DateTimeFormat("es", { day: "numeric", month: "long", timeZone: "Asia/Tokyo" }).format(voteUntil);
  await expect(ana.getByText(`Después, hasta el ${voteDay}, se vota con sellos de 3, 2 y 1 puntos.`, { exact: true })).toBeVisible();

  // A second vote for the same month is refused.
  await ana.goto("/es/votes/new");
  await ana.getByRole("button", { name: "Abrir la votación" }).click();
  await expect(ana.getByText("Ya hay una votación en curso para ese mes.")).toBeVisible();
});

test("home shows the vote; everyone suggests one book, optionally without their name", async () => {
  await breixo.goto("/es");
  const card = breixo.locator("section").filter({ hasText: "Propuestas abiertas" });
  await expect(card.getByText(/^Propón tu libro hasta el .*, 22:00\. Después se vota, hasta el /)).toContainText(
    `hasta el ${voteDay}.`,
  );
  await card.getByRole("link", { name: "Ir a la votación" }).click();
  await expect(breixo).toHaveURL(new RegExp(`${voteUrl}$`));

  // The form says the book shows at once and that the vote comes after.
  await expect(
    breixo.getByText("Puedes proponer un libro. Saldrá enseguida en la lista, y cuando se cierren las propuestas votará todo el club."),
  ).toBeVisible();
  await breixo.getByLabel("Título").fill("Longa noite de pedra");
  await breixo.getByLabel("Autor/a").fill("Celso Emilio Ferreiro");
  await breixo.getByLabel("Número de capítulos").fill("12");
  await breixo.getByLabel("Por qué lo propones (opcional)").fill("Poesía para variar");
  await expect(breixo.getByText("Ojo: tu nombre se verá igualmente cuando se cierre la votación.")).toBeVisible();
  await breixo.getByLabel("No mostrar mi nombre").check();
  await breixo.getByRole("button", { name: "Proponer" }).click();
  await expect(candidate(breixo, "Longa noite de pedra")).toContainText("Tu propuesta (anónima hasta el cierre)");
  // One each: the form is gone.
  await expect(breixo.getByRole("button", { name: "Proponer" })).toHaveCount(0);

  await carme.goto(voteUrl);
  await carme.getByLabel("Título").fill("Os Eoas");
  await carme.getByLabel("Autor/a").fill("Eduardo Pondal");
  await carme.getByLabel("Número de capítulos").fill("30");
  await carme.getByRole("button", { name: "Proponer" }).click();
  await expect(candidate(carme, "Os Eoas")).toContainText("Tu propuesta");
  // Breixo's stays anonymous, and his name isn't even in the page.
  await expect(candidate(carme, "Longa noite de pedra")).toContainText("Propuesta anónima");
  // The reason says what it is, so it doesn't read as the book's details.
  await expect(candidate(carme, "Longa noite de pedra")).toContainText("Por qué: Poesía para variar");
  expect(await carme.locator("main").innerHTML()).not.toContain("Breixo");

  // Within the edit window, Carme fixes a typo in hers.
  await candidate(carme, "Os Eoas").getByText("Corregir título o autor").click();
  await candidate(carme, "Os Eoas").getByLabel("Título").fill("Os Eoas (edición completa)");
  await candidate(carme, "Os Eoas").getByRole("button", { name: "Guardar" }).click();
  await expect(carme.getByRole("heading", { name: "Os Eoas (edición completa)" })).toBeVisible();
  // Everyone can tell it changed.
  await expect(candidate(carme, "Os Eoas (edición completa)")).toContainText("(con cambios)");

  for (const [page, title] of [
    [dani, "Unha broma"],
    [ana, "Made in Galiza"],
  ] as const) {
    await page.goto(voteUrl);
    await page.getByLabel("Título").fill(title);
    await page.getByLabel("Autor/a").fill("Alguén");
    await page.getByLabel("Número de capítulos").fill("10");
    await page.getByRole("button", { name: "Proponer" }).click();
    await expect(candidate(page, title)).toBeVisible();
  }

  // An admin withdraws a joke.
  await ana.reload();
  // Two steps: the box says what happens before anything is gone.
  await candidate(ana, "Unha broma").getByLabel("Retirar «Unha broma»", { exact: true }).click();
  await expect(candidate(ana, "Unha broma")).toContainText("Quien lo propuso podrá proponer otro");
  await candidate(ana, "Unha broma").getByRole("button", { name: "Sí, retirar «Unha broma»" }).click();
  await expect(ana.getByRole("heading", { name: "Unha broma" })).toBeHidden();
  // Not anyone else's to withdraw.
  await breixo.reload();
  await expect(candidate(breixo, "Os Eoas (edición completa)").getByText(/Retirar/)).toHaveCount(0);
  await expect(candidate(breixo, "Os Eoas (edición completa)").getByLabel(/Retirar/)).toHaveCount(0);
});

test("voting: 3 candidates give stamps of 2 and 1, on different books, hidden until it closes", async () => {
  await ana.goto(voteUrl);
  // In plain sight for admins, and it asks first: it can't be taken back.
  await expect(ana.getByRole("heading", { name: "Administrar la votación" })).toBeVisible();
  // A second tab left with the box open, as a stale page or a second tap.
  const stale = await ana.context().newPage();
  await stale.goto(voteUrl);
  await stale.getByText("Cerrar las propuestas ahora").click();
  await ana.getByText("Cerrar las propuestas ahora").click();
  await expect(ana.getByText("Nadie podrá proponer más libros, empieza la votación y se avisa a todo el club.")).toBeVisible();
  await ana.getByRole("button", { name: "Sí, cerrar las propuestas" }).click();
  await expect(ana.getByText(/^Votación hasta el .*, 22:00$/)).toBeVisible();
  // The box folds away: no "close the voting" under the same finger.
  await expect(ana.getByRole("button", { name: "Sí, cerrar la votación" })).toBeHidden();
  // Closing the call again closes nothing else: voting stays open (a
  // vote once closed 3 seconds after its call).
  await stale.getByRole("button", { name: "Sí, cerrar las propuestas" }).click();
  await expect(stale.getByText(/^Votación hasta el .*, 22:00$/)).toBeVisible();
  await stale.close();

  // The stamps are on each book's card: tap the seal under it.
  await dani.goto(voteUrl);
  await expect(dani.getByText("Debajo de cada libro están tus sellos: pon cada uno en un libro distinto, el de más puntos en el que más te guste.")).toBeVisible();
  // 3 candidates: stamps of 2 and 1 only.
  await expect(dani.getByRole("radio", { name: /^Sello de 3 puntos/ })).toHaveCount(0);
  await expect(dani.getByRole("radio", { name: /^Sello de 2 puntos/ })).toHaveCount(3);
  const radio = (page: Page, points: number, title: string) =>
    page.getByRole("radio", { name: `Sello de ${points} ${points === 1 ? "punto" : "puntos"} para «${title}»` });
  // At least one stamp; a light note says how many are left.
  await expect(dani.getByText("Te quedan 2 sellos sin poner")).toBeVisible();
  await dani.getByRole("button", { name: "Votar" }).click();
  await expect(dani.getByText("Pon al menos un sello.")).toBeVisible();
  // The last tap wins: a second stamp on a book takes the first one off.
  await stamp(dani, 2, "Os Eoas (edición completa)");
  await expect(dani.getByText("Te queda 1 sello sin poner")).toBeVisible();
  await stamp(dani, 1, "Os Eoas (edición completa)");
  await expect(radio(dani, 2, "Os Eoas (edición completa)")).not.toBeChecked();
  await expect(dani.getByText("Te queda 1 sello sin poner")).toBeVisible();
  // And a stamp put on another book leaves the first.
  await stamp(dani, 1, "Longa noite de pedra");
  await expect(radio(dani, 1, "Os Eoas (edición completa)")).not.toBeChecked();
  await stamp(dani, 2, "Os Eoas (edición completa)");
  await expect(radio(dani, 1, "Longa noite de pedra")).toBeChecked();
  await expect(dani.getByText(/sin poner$/)).toBeHidden();
  await dani.getByRole("button", { name: "Votar" }).click();
  await expect(dani.getByText("Voto guardado. Puedes cambiarlo hasta el cierre.")).toBeVisible();
  // How many have voted, for everyone, never who.
  await expect(dani.getByText("Ha votado 1 de 4").filter({ visible: true }).first()).toBeVisible();
  // Your stamps stay on their books after a reload.
  await dani.reload();
  await expect(radio(dani, 2, "Os Eoas (edición completa)")).toBeChecked();
  await expect(radio(dani, 1, "Longa noite de pedra")).toBeChecked();
  // Saved and unchanged: nothing to press.
  const save = dani.getByRole("button", { name: "Guardar los cambios" });
  await expect(save).toBeHidden();
  await expect(dani.getByRole("button", { name: "Votar" })).toBeHidden();
  // Tapping a stamp that's on takes it off: now there's a change to save.
  await dani.locator(`label[for="${await radio(dani, 1, "Longa noite de pedra").getAttribute("id")}"]`).click();
  await expect(radio(dani, 1, "Longa noite de pedra")).not.toBeChecked();
  await expect(dani.getByText("Te queda 1 sello sin poner")).toBeVisible();
  await expect(save).toBeVisible();
  // Putting it back is no change: the button and the note go.
  await stamp(dani, 1, "Longa noite de pedra");
  await expect(save).toBeHidden();
  await expect(dani.getByText(/sin poner$/)).toBeHidden();
  // A real change, saved: the button goes once it's saved.
  await stamp(dani, 1, "Made in Galiza");
  await save.click();
  await expect(save).toBeHidden();
  // The button that had focus is gone: focus lands on the saved note.
  await expect(dani.getByText("Voto guardado. Puedes cambiarlo hasta el cierre.")).toBeFocused();
  await expect(radio(dani, 1, "Made in Galiza")).toBeChecked();
  await stamp(dani, 1, "Longa noite de pedra");
  await save.click();
  await expect(save).toBeHidden();
  await expect(radio(dani, 1, "Longa noite de pedra")).toBeChecked();

  for (const [page, two, one] of [
    [breixo, "Os Eoas (edición completa)", "Made in Galiza"],
    // Carme leaves her 1 unplaced: fewer stamps is a vote too.
    [carme, "Longa noite de pedra", null],
    [ana, "Os Eoas (edición completa)", "Longa noite de pedra"],
  ] as const) {
    await page.goto(voteUrl);
    // No seals on your own suggestion (Breixo's Longa, Carme's Os Eoas, Ana's Made in Galiza).
    const own = page.getByRole("listitem").filter({ hasText: "Tu propuesta" });
    await expect(own).toHaveCount(1);
    await expect(own.getByRole("radio")).toHaveCount(0);
    await stamp(page, 2, two);
    if (one) await stamp(page, 1, one);
    await page.getByRole("button", { name: "Votar" }).click();
    await expect(page.getByText("Voto guardado. Puedes cambiarlo hasta el cierre.")).toBeVisible();
  }

  await breixo.reload();
  await expect(breixo.getByText("Han votado 4 de 4").filter({ visible: true }).first()).toBeVisible();
  // Scrolled down, the compact bar keeps the way back and the count.
  const bar = breixo.locator("[data-compact-bar]");
  // (A reload may keep the scroll: from the top.)
  await breixo.evaluate(() => window.scrollTo(0, 0));
  await expect(bar).toHaveAttribute("inert");
  await breixo.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(bar).not.toHaveAttribute("inert");
  await expect(bar.getByRole("link", { name: "Volver al club" })).toBeInViewport();
  await expect(bar).toContainText("Han votado 4 de 4");
  // Through the app (the page left behind stays mounted, hidden): out by
  // the bar's "←" and back in, the bar still follows this page's title.
  await bar.getByRole("link", { name: "Volver al club" }).click();
  await expect(breixo).toHaveURL(/\/es\/club$/);
  await breixo.getByRole("link", { name: "Ir a la votación" }).first().click();
  await expect(breixo).toHaveURL(new RegExp(`${voteUrl}$`));
  const shownBar = breixo.locator("[data-compact-bar]").filter({ visible: true });
  await expect(shownBar).toHaveCount(0);
  await breixo.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(shownBar.getByRole("link", { name: "Volver al club" })).toBeInViewport();

  // Before it closes nobody sees points or anyone else's stamps.
  await breixo.reload();
  await expect(breixo.getByRole("heading", { name: "Resultados" })).toHaveCount(0);
  const html = await breixo.locator("main").innerHTML();
  expect(html).not.toContain("Dani");
});

test("once it closes: points, who stamped what, the anonymous name; an admin confirms the winner", async () => {
  await ana.goto(voteUrl);
  await ana.getByText("Cerrar la votación ahora").click();
  await ana.getByRole("button", { name: "Sí, cerrar la votación" }).click();
  await expect(ana.getByRole("heading", { name: "Resultados" })).toBeVisible();

  await breixo.goto(voteUrl);
  const eoas = candidate(breixo, "Os Eoas (edición completa)");
  // Dani 2 + Breixo 2 + Ana 2 = 6; Longa: Carme 2 + Dani 1 + Ana 1 = 4.
  await expect(eoas).toContainText("6 puntos");
  await expect(eoas).toContainText("Gana");
  await expect(eoas).toContainText("Dani (2 puntos)");
  await expect(candidate(breixo, "Longa noite de pedra")).toContainText("4 puntos");
  // Made in Galiza: only Breixo's 1 (Carme left hers unplaced).
  await expect(candidate(breixo, "Made in Galiza")).toContainText("1 punto");
  await carme.goto(voteUrl);
  await expect(candidate(carme, "Longa noite de pedra")).toContainText("Propuesta de Breixo");
  await expect(carme.getByText("Votaron 4 personas.")).toBeVisible();
  // The others don't wait for the next vote.
  await expect(carme.getByText("Los demás libros no pasan a la próxima votación: se pueden volver a proponer.")).toBeVisible();
  await expect(carme.getByText("Falta que quien administra el club lo confirme.")).toBeVisible();
  await expect(carme.getByRole("button", { name: /^Elegir/ })).toHaveCount(0);

  await ana.reload();
  await expect(ana.getByRole("button", { name: /^Elegir este libro: «Longa/ })).toHaveCount(0);
  // The button says neither the title (right above it) nor the month (the
  // page's title); its name for screen readers has both.
  const confirm = ana.getByRole("button", { name: /^Elegir este libro: «Os Eoas \(edición completa\)» para \S+ de \d{4}$/ });
  await expect(confirm).toHaveText("Elegir este libro");
  await confirm.click();
  await expect(ana).toHaveURL(/\/es\/books\/[0-9a-f-]{36}$/);
  await expect(ana.getByRole("heading", { level: 1, name: "Os Eoas (edición completa)" })).toBeVisible();

  // Done: off home, and the vote page says so.
  await ana.goto("/es");
  // This vote's block (other specs may leave votes of their own).
  const voteId = voteUrl.split("/").pop();
  await expect(ana.locator(`section[aria-labelledby="vote-${voteId}"]`)).toBeHidden();
  await ana.goto(voteUrl);
  await expect(ana.getByText("Votación terminada")).toBeVisible();
});
