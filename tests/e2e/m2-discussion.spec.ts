// M2: spoiler-free discussion. Ana is at chapter 3, Xan and Uxía (admin)
// at chapter 10 of a 20-chapter book. Everything anchored past Ana's
// progress must stay out of her pages, and the "more ahead" numbers must
// say only how many.

import { expect, type Locator, type Page, test } from "@playwright/test";

import { characterId, ensureClub, newBook, newMember, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

let bookId: string;
let ana: Page;
let xan: Page;
let uxia: Page;

test.beforeAll(async ({ browser }) => {
  await ensureClub(10);
  bookId = await newBook("A praia dos afogados", 20);
  const a = await newMember(browser, "Ana", { avatar: "🦉" });
  const x = await newMember(browser, "Xan", { avatar: "🐢" });
  const u = await newMember(browser, "Uxía", { admin: true, avatar: "🐝" });
  await setProgress(a.id, bookId, 3);
  await setProgress(x.id, bookId, 10);
  await setProgress(u.id, bookId, 10);
  [ana, xan, uxia] = [a.page, x.page, u.page];
});

const url = (path = "") => `/es/books/${bookId}${path}`;
// Assertions that something is shown filter by visibility (an author's
// own text also sits in the folded edit form). Assertions that something
// is NOT there stay strict: hidden content must not be in the page at all.
const card = (page: Page, text: string): Locator =>
  page.locator('[data-slot="card"]').filter({ hasText: text });
// A note and its replies on a chapter's page (ruled lines, not cards).
const thread = (page: Page, text: string): Locator => page.locator("article").filter({ hasText: text });

async function postNote(page: Page, text: string, position?: number) {
  await page.goto(url());
  await page.getByRole("button", { name: "Escribir una nota" }).click();
  await page.getByLabel("Nueva nota").fill(text);
  if (position !== undefined) await page.locator("#note-position").selectOption(String(position));
  await page.getByRole("button", { name: "Publicar nota" }).click();
  // A new note opens its position's page, with the note focused.
  // (Its `?note=` is dropped from the URL once it is focused.)
  await expect(page).toHaveURL(/\/notes\/\d+$/);
  await expect(page.getByLabel("Nueva nota")).toHaveValue("");
}

test("a note past your progress stays hidden; one anchored earlier shows", async () => {
  await postNote(xan, "**Pedro** é o culpable");
  await xan.goto(url("/notes/10"));
  await expect(xan.locator("strong", { hasText: "Pedro" })).toBeVisible();

  await ana.goto(url());
  await expect(ana.getByText("é o culpable")).toHaveCount(0);
  await expect(ana.getByText("Hay 1 nota más adelante: la verás cuando llegues.").filter({ visible: true })).toBeVisible();
  await ana.goto(url("/notes/10"));
  await expect(ana.getByText("é o culpable")).toHaveCount(0);

  await postNote(xan, "Comeza moi ben, mira https://example.com/mapa.", 2);
  await ana.goto(url());
  await expect(ana.getByText("Hay 1 nota más adelante: la verás cuando llegues.").filter({ visible: true })).toBeVisible();
  await expect(ana.getByLabel("Nueva nota")).toHaveAttribute("maxlength", "2000");
  await ana.getByRole("link", { name: /cap\. 2/ }).click();
  await expect(ana).toHaveURL(new RegExp(`/notes/2$`));
  await expect(ana.getByText("Comeza moi ben").filter({ visible: true })).toBeVisible();
  await expect(ana.getByRole("link", { name: "https://example.com/mapa" })).toHaveAttribute(
    "href",
    "https://example.com/mapa",
  );
});

test("replies are anchored between the note and your progress", async () => {
  await ana.goto(url("/notes/2"));
  const note = thread(ana, "Comeza moi ben");
  await note.locator("summary", { hasText: "Responder" }).click();
  // The note is at chapter 2: a reply can't go before it.
  await expect(note.locator('select[name="position"] option').first()).toHaveText("cap. 2");
  await note.getByLabel("Tu respuesta").fill("A min tamén me enganchou");
  await note.getByRole("button", { name: "Publicar respuesta" }).click();
  await expect(thread(ana, "Comeza moi ben").getByText("A min tamén me enganchou").filter({ visible: true })).toBeVisible();

  await xan.goto(url("/notes/2"));
  const xanThread = thread(xan, "Comeza moi ben");
  await expect(xanThread.getByText("A min tamén me enganchou").filter({ visible: true })).toBeVisible();
  await xanThread.locator("summary", { hasText: "Responder" }).click();
  await xanThread.getByLabel("Tu respuesta").fill("Agarda ao capítulo 9");
  await xanThread.getByRole("button", { name: "Publicar respuesta" }).click();
  await expect(thread(xan, "Comeza moi ben").getByText("Agarda ao capítulo 9").filter({ visible: true })).toBeVisible();

  await ana.reload();
  await expect(ana.getByText("Agarda ao capítulo 9")).toHaveCount(0);
  await expect(thread(ana, "Comeza moi ben").getByText("1 respuesta más adelante").filter({ visible: true })).toBeVisible();
});

test("edit within the window; deleting leaves a placeholder and keeps replies", async () => {
  await ana.goto(url("/notes/2"));
  const reply = ana.locator("li").filter({ hasText: "A min tamén me enganchou" });
  await reply.getByRole("button", { name: /^Editar/ }).click();
  await expect(reply.getByText(/Te quedan \d+ min para editar\./).filter({ visible: true })).toBeVisible();
  await reply.getByLabel("Editar").fill("A min tamén me enganchou moito");
  await reply.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(ana.getByText("A min tamén me enganchou moito").filter({ visible: true })).toBeVisible();
  await expect(ana.locator("li").filter({ hasText: "moito" }).getByText(/con cambios/).filter({ visible: true })).toBeVisible();

  await xan.goto(url("/notes/2"));
  const note = thread(xan, "Comeza moi ben");
  await note.getByRole("button", { name: "Borrar" }).first().click();
  await expect(note.getByText("Quedará como «nota eliminada»").filter({ visible: true })).toBeVisible();
  await note.getByRole("button", { name: "Sí, borrar" }).click();

  await ana.reload();
  const placeholder = thread(ana, "Nota eliminada");
  await expect(placeholder).toBeVisible();
  await expect(placeholder.getByText("Comeza moi ben")).toHaveCount(0);
  await expect(placeholder.getByText("A min tamén me enganchou moito").filter({ visible: true })).toBeVisible();

  // If the window closes while you're typing, saving says so and keeps your text.
  await ana.reload();
  const reply2 = ana.locator("li").filter({ hasText: "A min tamén me enganchou moito" });
  await reply2.getByRole("button", { name: /^Editar/ }).click();
  await reply2.getByLabel("Editar").fill("Texto que non se pode gardar");
  await ensureClub(0);
  await reply2.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(ana.getByText(/Ya no se puede editar: pasó el tiempo/)).toBeVisible();
  await expect(reply2.getByLabel("Editar")).toHaveValue("Texto que non se pode gardar");

  // Once the window is over, there's no way to edit.
  await ensureClub(0);
  await ana.reload();
  await expect(ana.getByRole("button", { name: /^Editar/ })).toHaveCount(0);
  await ensureClub(10);
});

test("characters stay hidden until reached, and a duplicate name doesn't spoil", async () => {
  await xan.goto(url("/characters"));
  await xan.getByRole("button", { name: "Añadir personaje" }).click();
  await xan.getByLabel("Nombre").fill("Pedro");
  await xan.locator("#character-position").selectOption("8");
  await xan.getByRole("button", { name: "Guardar personaje" }).click();
  // A new character opens its page.
  await expect(xan.getByRole("heading", { name: "Pedro" })).toBeVisible();
  const pedro = await characterId(bookId, "Pedro");

  await ana.goto(url("/characters"));
  await expect(ana.getByRole("link", { name: /Pedro/i })).toHaveCount(0);
  await expect(ana.getByText("Hay 1 personaje más adelante: lo verás cuando llegues.").filter({ visible: true })).toBeVisible();
  await ana.goto(url(`/characters/${pedro}`));
  await expect(ana.getByRole("heading", { name: "Pedro" })).toHaveCount(0);

  // Ana adds the same name at chapter 3. Nothing tells her it already
  // exists ahead: she gets her own character, spelled as she typed it,
  // and the count of what's ahead doesn't move.
  await ana.goto(url("/characters"));
  await ana.getByRole("button", { name: "Añadir personaje" }).click();
  await ana.getByLabel("Nombre").fill("pedro");
  await ana.getByRole("button", { name: "Guardar personaje" }).click();
  await expect(ana.getByRole("heading", { name: "pedro" })).toBeVisible();
  await ana.goto(url("/characters"));
  await expect(ana.getByRole("link", { name: /^pedro.*cap\. 3/ })).toBeVisible();
  await expect(ana.getByText("Hay 1 personaje más adelante: lo verás cuando llegues.").filter({ visible: true })).toBeVisible();

  // Against a character she can see, a duplicate is an error, and what she typed stays.
  await ana.getByRole("button", { name: "Añadir personaje" }).click();
  await ana.getByLabel("Nombre").fill("PEDRO");
  await ana.getByRole("button", { name: "Guardar personaje" }).click();
  await expect(ana.getByText("Ese personaje ya está en este libro.").filter({ visible: true })).toBeVisible();
  await expect(ana.getByLabel("Nombre")).toHaveValue("PEDRO");

  // Xan, who can see both, finds the twins.
  await xan.goto(url("/characters"));
  await expect(xan.getByRole("link", { name: /Pedro/i })).toHaveCount(2);
});

test("admins merge a twin into the one that appears first; it keeps its position", async () => {
  const later = await characterId(bookId, "Pedro", "Pedro");
  const earlier = await characterId(bookId, "pedro", "pedro");
  await uxia.goto(url(`/characters/${later}`));
  await uxia.locator("summary", { hasText: "Fusionar" }).click();
  await uxia.getByLabel("Fusionar con").selectOption({ label: "pedro" });
  // It asks once more, naming both: merging can't be undone.
  await expect(
    uxia.getByText("Las opiniones de «Pedro» pasan a «pedro» y «Pedro» desaparece. No se puede deshacer."),
  ).toBeVisible();
  await uxia.getByRole("button", { name: "Sí, fusionar" }).click();

  await expect(uxia).toHaveURL(new RegExp(`/characters/${earlier}$`));
  await uxia.goto(url("/characters"));
  await expect(uxia.getByRole("link", { name: /Pedro/i })).toHaveCount(1);
  await expect(uxia.getByRole("link", { name: /pedro.*cap\. 3/ })).toBeVisible();
});

test("takes follow the same rule", async () => {
  const pedro = await characterId(bookId, "pedro");
  await xan.goto(url(`/characters/${pedro}`));
  await xan.getByRole("button", { name: "Escribir una opinión" }).click();
  await xan.getByLabel("¿Qué te parece ahora?").fill("Non me fío nada del");
  await xan.getByRole("button", { name: "Publicar opinión" }).click();
  await expect(xan.getByText("Non me fío nada del").filter({ visible: true })).toBeVisible();

  await ana.goto(url(`/characters/${pedro}`));
  await expect(ana.getByText("Non me fío nada del")).toHaveCount(0);
  await expect(ana.getByText("Hay 1 opinión más adelante: la verás cuando llegues.").filter({ visible: true })).toBeVisible();
  await ana.getByRole("button", { name: "Escribir una opinión" }).click();
  await ana.getByLabel("¿Qué te parece ahora?").fill("Parece bo tipo");
  await ana.getByRole("button", { name: "Publicar opinión" }).click();
  await expect(ana.getByText("Parece bo tipo").filter({ visible: true })).toBeVisible();
  await expect(ana.getByRole("heading", { name: "Administrar" })).toHaveCount(0);

  await xan.reload();
  await expect(xan.getByText("Parece bo tipo").filter({ visible: true })).toBeVisible();

  // Takes have no replies: deleting removes them.
  const take = card(ana, "Parece bo tipo");
  await take.getByRole("button", { name: "Borrar" }).click();
  await take.getByRole("button", { name: "Sí, borrar" }).click();
  await expect(ana.getByText("Parece bo tipo")).toHaveCount(0);
});

test("quotes follow the same rule", async () => {
  await xan.goto(url("/quotes"));
  await xan.getByRole("button", { name: "Añadir una cita" }).click();
  await xan.getByLabel("Cita", { exact: true }).fill("A néboa entraba pola ría coma un animal cansado.");
  await xan.getByLabel("Página en tu edición").fill("120");
  await xan.getByRole("button", { name: "Guardar cita" }).click();
  await expect(xan.getByText("pág. 120 en su edición").filter({ visible: true })).toBeVisible();

  await ana.goto(url("/quotes"));
  await expect(ana.getByText("A néboa entraba")).toHaveCount(0);
  await expect(ana.getByText("Hay 1 cita más adelante: la verás cuando llegues.").filter({ visible: true })).toBeVisible();
  await expect(ana.getByLabel("Cita", { exact: true })).toHaveAttribute("maxlength", "600");
});
