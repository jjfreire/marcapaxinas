// The Club screen, redesigned (PLAN.md, 2026-11-30): how many members and
// since when, the running vote, this month's books with their timelines
// and who reads none of them, the members as a plain list, past votes,
// and for admins only the invite link and the "Administrar" rows. Member
// management moved to /club/members.
//
// Order dependency: this spec sorts before m1 (alphabetically, with one
// worker), and m1 starts from a club with no members and no books. So
// every id goes into `made` right after it's created, and afterAll purges
// them all, even when a test fails half-way.

import { expect, type Page, test } from "@playwright/test";

import {
  BASE_URL,
  cancelVote,
  emptyClub,
  ensureClub,
  newBook,
  newMember,
  newPastVote,
  newVotingVote,
  purge,
  setProgress,
} from "./fixtures";
import { E2E_INVITE_CODE } from "./server-env";

test.describe.configure({ mode: "serial" });

let uxia: Page;
let brais: Page;
const made = { members: [] as string[], books: [] as string[], votes: [] as string[] };
let liveVote: string;
let wonVote: string;

function month(offset: number) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const section = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test.beforeAll(async ({ browser }) => {
  await ensureClub();
  await emptyClub();
  const member = async (name: string, options: Parameters<typeof newMember>[2]) => {
    const m = await newMember(browser, name, options);
    made.members.push(m.id);
    return m;
  };
  const book = async (...args: Parameters<typeof newBook>) => {
    const id = await newBook(...args);
    made.books.push(id);
    return id;
  };
  const vote = async (created: Promise<string>) => {
    const id = await created;
    made.votes.push(id);
    return id;
  };
  const u = await member("Uxía", { admin: true, avatar: "🦉" });
  const b = await member("Brais", { avatar: null });
  const e = await member("Elena", { avatar: "🐝" });
  await member("Fran", { avatar: "🐢" });
  uxia = u.page;
  brais = b.page;

  const first = await book("Memorias dun neno labrego", 10);
  const second = await book("Os eidos", 12);
  // Elena reads next month's book early: still nothing of this month's.
  const next = await book("Longa noite de pedra", 8, { monthOffset: 1 });
  const old = await book("Arraianos", 9, { monthOffset: -2 });
  const gone = await book("Libro que se borrou", 9, { monthOffset: -4 });
  await setProgress(u.id, first, 4);
  await setProgress(b.id, second, 2);
  await setProgress(e.id, next, 1);

  liveVote = await vote(newVotingVote(month(1), [u.id, b.id]));
  wonVote = await vote(newPastVote(month(-2), old));
  await vote(newPastVote(month(-1), null));
  await cancelVote(await vote(newPastVote(month(-3), null)));
  // Its winner's book was deleted afterwards: no row, nothing to name.
  await vote(newPastVote(month(-4), gone));
  await purge({ books: [gone] });
});

test.afterAll(async () => {
  await purge(made);
});

test("a member sees the club: count, this month's timelines, who reads none, the members", async () => {
  await brais.goto("/es/club");
  await expect(brais.getByText(/^4 miembros, desde \S+ de \d{4}$/)).toBeVisible();

  const thisMonth = brais.getByRole("region", { name: /^Este mes: \S+ de \d{4}$/ });
  await expect(thisMonth.getByRole("link", { name: "Memorias dun neno labrego" })).toHaveAttribute("href", /\/es\/books\//);
  await expect(thisMonth.getByRole("img", { name: "Hasta dónde ha leído cada lector: Uxía, leído hasta el cap. 4" })).toBeVisible();
  await expect(thisMonth.getByRole("img", { name: "Hasta dónde ha leído cada lector: Brais (tú), leído hasta el cap. 2" })).toBeVisible();
  await expect(thisMonth.getByText("Este mes no leen: Elena y Fran.")).toBeVisible();
  await expect(brais.getByText("No lee ningún libro de este mes.")).toHaveCount(0);

  // You first, then by name; no avatar shows the initial; nothing to tap.
  const members = section(brais, "Miembros");
  const rows = members.getByRole("listitem");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText("Brais");
  await expect(rows.nth(0)).toContainText("Tú");
  await expect(rows.nth(0)).not.toContainText("🙂");
  await expect(rows.nth(1)).toContainText("Elena");
  await expect(rows.filter({ hasText: "Uxía" })).toContainText("admin");
  await expect(members.getByRole("button")).toHaveCount(0);
  await expect(members.getByRole("link")).toHaveCount(0);
});

test("a member sees the running vote and past votes, each linking to its page", async () => {
  await brais.goto("/es/club");
  const vote = brais.getByRole("region", { name: /^Votación para / });
  await expect(vote.getByText("Votación abierta")).toBeVisible();
  await expect(vote.getByRole("link", { name: "Ir a la votación" })).toHaveAttribute("href", `/es/votes/${liveVote}`);

  const past = section(brais, "Votaciones pasadas");
  const rows = past.getByRole("link");
  // The cancelled one isn't there; the newest month comes first.
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("sin libro");
  await expect(rows.nth(1)).toContainText("Arraianos");
  await rows.nth(1).click();
  await expect(brais).toHaveURL(new RegExp(`/es/votes/${wonVote}$`));
  await expect(brais.getByText("Votación terminada")).toBeVisible();
});

test("only admins get the invite link and the admin rows; the code never reaches anyone else", async () => {
  await brais.goto("/es/club");
  await expect(section(brais, "Miembros")).toBeVisible();
  await expect(section(brais, "Invitar")).toHaveCount(0);
  await expect(section(brais, "Administrar")).toHaveCount(0);
  expect(await brais.content()).not.toContain(E2E_INVITE_CODE);
  const html = await (await brais.request.get("/es/club")).text();
  expect(html).not.toContain(E2E_INVITE_CODE);

  await brais.goto("/es/club/members");
  await expect(brais.getByText("Solo quien administra el club puede hacer esto.")).toBeVisible();
  await expect(brais.getByRole("button", { name: /^Hacer admin a / })).toHaveCount(0);

  await uxia.goto("/es/club");
  // Admins get the same plain list: no buttons in it either.
  const members = section(uxia, "Miembros");
  await expect(members.getByRole("listitem").nth(0)).toContainText("Uxía");
  await expect(members.getByRole("listitem").nth(0)).toContainText("Tú");
  await expect(members.getByRole("button")).toHaveCount(0);

  const invite = section(uxia, "Invitar");
  await expect(invite.getByLabel("Enlace de invitación")).toHaveValue(`${BASE_URL}/es/join/${E2E_INVITE_CODE}`);
  await expect(invite.getByText("Cualquiera con este enlace puede entrar en el club.")).toBeVisible();
  await invite.getByRole("button", { name: "Copiar" }).click();
  await expect(invite.getByRole("button", { name: "Copiado" })).toBeVisible();
});

test("Administrar: go to the running vote or open one, manage members, settings", async () => {
  await uxia.goto("/es/club");
  const admin = section(uxia, "Administrar");
  // The running vote's block above already links to it; a second can't be opened.
  await expect(admin.getByRole("listitem")).toHaveCount(2);
  await expect(admin.getByRole("link", { name: "Abrir una votación" })).toHaveCount(0);
  await expect(admin.getByRole("link", { name: "Ajustes del club" })).toHaveAttribute("href", "/es/club/settings");

  await cancelVote(liveVote);
  await uxia.reload();
  await expect(admin.getByRole("link", { name: "Abrir una votación" })).toHaveAttribute("href", "/es/votes/new");
  // A cancelled vote isn't a past vote.
  await expect(section(uxia, "Votaciones pasadas").getByRole("link")).toHaveCount(2);

  await admin.getByRole("link", { name: "Gestionar miembros" }).click();
  await expect(uxia.getByRole("heading", { name: "Gestionar miembros" })).toBeVisible();
  await expect(uxia.getByRole("button", { name: "Hacer admin a Brais" })).toBeVisible();
  await uxia.getByRole("link", { name: "Volver al club" }).click();
  await expect(uxia).toHaveURL(/\/es\/club$/);

  // Every screen under a section has the same "←" left of its title.
  for (const [path, title, back, to] of [
    ["/es/club/settings", "Ajustes del club", "Volver al club", /\/es\/club$/],
    ["/es/votes/new", "Nueva votación", "Volver al club", /\/es\/club$/],
    ["/es/books/new", "Nuevo libro", "Volver a los libros", /\/es\/books\?tab=club$/],
  ] as const) {
    await uxia.goto(path);
    await expect(uxia.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await uxia.getByRole("link", { name: back }).filter({ visible: true }).click();
    await expect(uxia).toHaveURL(to);
  }
});

test("past 10 members, the rest of the list waits behind a disclosure", async ({ browser }) => {
  for (const name of ["Antía", "Bieito", "Carme", "Duarte", "Eloi", "Iago", "Lois", "Mar"]) {
    made.members.push((await newMember(browser, name)).id);
  }
  await brais.goto("/es/club");
  const members = section(brais, "Miembros");
  await expect(members.getByRole("listitem").filter({ visible: true })).toHaveCount(8);
  await expect(members.getByRole("listitem").nth(0)).toContainText("Brais");
  await members.getByText("Ver los 12 miembros").click();
  await expect(members.getByRole("listitem").filter({ visible: true })).toHaveCount(12);
});
