// M5: a tie the tiebreaks can't settle (same points, as many stamps, as
// many of the top one). An admin either picks one of the tied books or
// opens a second round among them (2026-12-13): a new vote, voting from
// now, that the first round hands on to.

import { expect, type Page, test } from "@playwright/test";

import { emptyClub, ensureClub, newMember, newVotingVote } from "./fixtures";

test.describe.configure({ mode: "serial" });

let ana: Page; // admin
let bea: Page;
let caio: Page;
let dora: Page;
let firstUrl: string;
let runoffUrl: string;

test.beforeAll(async ({ browser }) => {
  await ensureClub();
  await emptyClub();
  const a = await newMember(browser, "Ana", { admin: true });
  const b = await newMember(browser, "Bea");
  const c = await newMember(browser, "Caio");
  const d = await newMember(browser, "Dora");
  [ana, bea, caio, dora] = [a.page, b.page, c.page, d.page];
  // Candidato 1 by Bea, 2 by Caio, 3 by Dora: stamps of 2 and 1.
  firstUrl = `/es/votes/${await newVotingVote("2032-03", [b.id, c.id, d.id])}`;
});

const candidate = (page: Page, title: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title, exact: true }) });

async function stamp(page: Page, points: number, title: string) {
  const radio = page.getByRole("radio", { name: `Sello de ${points} ${points === 1 ? "punto" : "puntos"} para «${title}»` });
  await page.locator(`label[for="${await radio.getAttribute("id")}"]`).click();
  await expect(radio).toBeChecked();
}

async function vote(page: Page, url: string, stamps: [number, string][]) {
  await page.goto(url);
  for (const [points, title] of stamps) await stamp(page, points, title);
  await page.getByRole("button", { name: "Votar" }).click();
  await expect(page.getByText("Voto guardado. Puedes cambiarlo hasta el cierre.")).toBeVisible();
}

test("a tie no tiebreak settles: the admin can pick one or open a second round", async () => {
  // Candidato 1: 2 + 1; Candidato 2: 2 + 1; Candidato 3: 2. Same points,
  // as many stamps and as many 2s.
  await vote(ana, firstUrl, [
    [2, "Candidato 1"],
    [1, "Candidato 2"],
  ]);
  await vote(dora, firstUrl, [
    [2, "Candidato 2"],
    [1, "Candidato 1"],
  ]);
  await vote(bea, firstUrl, [[2, "Candidato 3"]]);

  await ana.goto(firstUrl);
  await ana.getByText("Cerrar la votación ahora").click();
  await ana.getByRole("button", { name: "Sí, cerrar la votación" }).click();
  await expect(ana.getByRole("heading", { name: "Resultados" })).toBeVisible();

  const tie = "Empate: quien administra el club elige cuál se lee o abre una segunda vuelta entre ellos.";
  await bea.goto(firstUrl);
  await expect(bea.getByText(tie)).toBeVisible();
  await expect(bea.getByText("Hacer una segunda vuelta")).toHaveCount(0);
  // The note already says who decides: no second line saying it again.
  await expect(bea.getByText("Falta que quien administra el club lo confirme.")).toBeHidden();

  // Either of the tied books, or a second round.
  await expect(ana.getByText(tie)).toBeVisible();
  await expect(ana.getByRole("button", { name: /^Elegir este libro: «Candidato 1»/ })).toBeVisible();
  await expect(ana.getByRole("button", { name: /^Elegir este libro: «Candidato 2»/ })).toBeVisible();
  await expect(ana.getByRole("button", { name: /^Elegir este libro: «Candidato 3»/ })).toHaveCount(0);
  await ana.getByText("Hacer una segunda vuelta").click();
  await expect(ana.getByText("Se vota solo entre los libros empatados, desde ahora, y se avisa a todo el club.")).toBeVisible();
  await expect(ana.getByLabel("Votación hasta")).toHaveValue(/T22:00$/);
  await ana.getByRole("button", { name: "Sí, abrir la segunda vuelta" }).click();
  await ana.waitForURL((u) => /^\/es\/votes\/[0-9a-f-]{36}$/.test(u.pathname) && u.pathname !== firstUrl);
  runoffUrl = new URL(ana.url()).pathname;
  await expect(ana.getByRole("heading", { level: 1, name: /^Segunda vuelta para marzo de 2032$/ })).toBeVisible();
  await expect(ana.getByText(/^Votación hasta el .*, 22:00$/)).toBeVisible();
});

test("the second round: only the tied books, voting at once, everyone told; tied again, the admin picks", async () => {
  // Everyone is told, without waiting for the cron.
  await caio.goto("/es");
  await caio.getByRole("button", { name: /^Avisos/ }).click();
  await expect(
    caio.getByRole("dialog").getByText(/^Segunda vuelta: ya se puede votar el libro de marzo de 2032 entre los empatados, hasta el /),
  ).toHaveCount(1);

  await caio.goto(runoffUrl);
  await expect(candidate(caio, "Candidato 1")).toBeVisible();
  await expect(candidate(caio, "Candidato 2")).toBeVisible();
  await expect(caio.getByRole("heading", { name: "Candidato 3" })).toHaveCount(0);
  // Names are known by now: the first round revealed them.
  await expect(candidate(caio, "Candidato 1")).toContainText("Propuesta de Bea");
  // Its own way back to the first round.
  await caio.getByRole("link", { name: "Ver la primera vuelta" }).click();
  await expect(caio).toHaveURL(new RegExp(`${firstUrl}$`));
  // The first round now points to the second, and nobody can pick from it.
  await expect(caio.getByText("Hubo empate: se decide en una segunda vuelta.")).toBeVisible();
  await expect(caio.getByText("Falta que quien administra el club lo confirme.")).toBeHidden();
  await ana.goto(firstUrl);
  await expect(ana.getByRole("button", { name: /^Elegir este libro/ })).toHaveCount(0);
  await expect(ana.getByText("Hacer una segunda vuelta")).toHaveCount(0);
  await expect(ana.getByRole("heading", { name: "Administrar la votación" })).toHaveCount(0);
  await ana.getByRole("link", { name: "Ir a la segunda vuelta" }).click();
  await expect(ana).toHaveURL(new RegExp(`${runoffUrl}$`));

  // Two books: one stamp of 1 each; still none on your own.
  await vote(caio, runoffUrl, [[1, "Candidato 1"]]);
  await expect(candidate(caio, "Candidato 2").getByRole("radio")).toHaveCount(0);
  // The books stay as the first round voted them, even within the edit window.
  await expect(candidate(caio, "Candidato 2").getByText("Corregir título o autor")).toHaveCount(0);
  await vote(ana, runoffUrl, [[1, "Candidato 2"]]);

  // Tied again, 1 to 1: the admin picks, no third round (2026-12-15).
  await ana.goto(runoffUrl);
  await ana.getByText("Cerrar la votación ahora").click();
  await ana.getByRole("button", { name: "Sí, cerrar la votación" }).click();
  const again = "Empate otra vez: quien administra el club elige cuál se lee.";
  await expect(ana.getByText(again)).toBeVisible();
  await expect(ana.getByText("Hacer una segunda vuelta")).toHaveCount(0);
  await dora.goto(runoffUrl);
  await expect(dora.getByText(again)).toBeVisible();
  const confirm = ana.getByRole("button", { name: /^Elegir este libro: «Candidato 1»/ });
  await confirm.click();
  await expect(ana).toHaveURL(/\/es\/books\/[0-9a-f-]{36}$/);
  await expect(ana.getByRole("heading", { level: 1, name: "Candidato 1" })).toBeVisible();
});
