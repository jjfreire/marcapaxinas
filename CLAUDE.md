@AGENTS.md

# marcapaxinas

Self-hosted, open-source (AGPL-3.0) book club app for small groups of friends. Its core is spoiler-free async discussion: content is anchored to a position in the book (chapter, page or %) and only shown to members who have read that far. Read `README.md` for the pitch and `PLAN.md` for scope and milestones.

## Working in this repo

- **Start with the Status section of `PLAN.md`**: where things stand, what's next, and which open questions block it.
- **Ask the maintainer for requirements whenever something isn't settled** in `PLAN.md` (behaviour, copy, scope, look). Don't guess: propose a default with a one-line reason, ask, then record the answer under Decisions with the date. The maintainer writes in Spanish; answer in Spanish.
- **Every commit leaves the repo ready for another session**: `pnpm check` green (the e2e suite runs on GitHub, see Rules), the Status section of `PLAN.md` updated, milestone checkboxes ticked, `docs/architecture.svg` current. Push after committing.
- **Splitting work between agents**: roles in `docs/agents/` (implementer, reviewer-spoilers, reviewer-ux), also available as project subagents (`marcapaxinas-*`). Foundation first, then one slice per implementer, and both reviews before merging; see `docs/agents/README.md`.
- Design tooling: impeccable is pinned in devDependencies and installed for this project only with `pnpm setup:agent` (skill in `.claude/skills/`, hooks in the untracked `.claude/settings.local.json`; both gitignored). Use `/impeccable critique` and `/impeccable audit` when a milestone's screens are done, and `pnpm lint:design` (static) or `pnpm exec impeccable detect http://localhost:3000/...` (rendered pages). Its live mode stays off: `.claude/settings.json` sets `IMPECCABLE_LIVE_COPY_AGENT=off`, so it never launches an agent without permission prompts. Extra components can come from coss ui through the shadcn CLI (`pnpm dlx shadcn@latest add @coss/<name>`) when shadcn lacks one; anti-slop was considered and not adopted.

## Rules

- **The app's name is `marcapaxinas`**: lowercase and without an accent, in every language and everywhere it names the app (UI, titles, README, repo, PWA manifest). The common noun keeps its correct spelling in each language: *marcapáxinas* (gl), *marcapáginas* (es), *bookmark* (en). E.g. "marcapaxinas é unha app que fai de marcapáxinas para o teu club".
- **Spoiler filtering happens on the server**, in the query: `position <= viewer's progress` on that book. Never send hidden content (or a deleted note's text) to the client.
- **Keep it small.** Don't add features outside `PLAN.md`; propose them there instead.
- **No required external services** (email, book APIs, storage). The only config is `DATABASE_URL` (+ `DATABASE_AUTH_TOKEN`) and `INVITE_CODE`.
- The same code must run on a local SQLite file (Docker) and on Turso (Vercel). Don't use anything that works on only one of them.
- UI copy in Galician, Spanish and English, never hardcoded: every string goes through i18n, in all three languages. Code, identifiers, comments, docs and commits in English.
- Validate every server action input with Zod.
- Dependencies wait 7 days after release (`minimumReleaseAge` and `trustPolicy` in `pnpm-workspace.yaml`, `cooldown` in `.github/dependabot.yml`). A version that can't wait, usually a security fix, goes in `minimumReleaseAgeExclude` as `name@version` only after checking its publisher, repository, dependencies, install scripts and diff, with a comment saying why.
- Schema changes: edit `db/schema.ts`, then `pnpm db:generate`. Never edit a migration once it has been deployed anywhere; add a new one.
- `pnpm check` must pass before committing. The e2e suite runs in CI on every push to `main` and to an open pull request: work on a branch with a draft PR, and merge only with CI green. Run `pnpm test:e2e` locally only to write a test or debug a failure. Each milestone adds an e2e test that walks its flows (`tests/e2e/`).

## How the app is put together

- Every route lives under `app/[lang]/` (`gl`, `es`, `en`); `proxy.ts` redirects anything else to the device's language (cookie, then `Accept-Language`). UI copy is in `i18n/dictionaries/`: `es.ts` is the source of truth and the `Dictionary` type makes `gl.ts` and `en.ts` complete. Server Components get it with `getDictionary()`; Client Components receive the slice they need as props; Server Actions get the locale as a `lang` form field.
- Cache Components is on. Anything that reads the session (`getCurrentMember()`), `params` or the clock renders inside `<Suspense>`; pages use `memberPage()` from `lib/page.tsx` inside one. Call `await connection()` before `new Date()` in a render (see `currentMonth()`).
- The look (palette, type, components, do's and don'ts) is in `DESIGN.md`; new screens follow it.
- UI is built from shadcn/ui on Base UI (`components/ui/`, added with `pnpm dlx shadcn@latest add <name>`; the code is ours to edit) plus app-level blocks in `components/blocks.tsx` (`FormField`, `Panel`, `Title`, `PageSkeleton`). Colours are the shadcn tokens in `app/globals.css` (`bg-background`, `text-muted-foreground`, `bg-primary`…), never raw hex in components. Controls are sized for touch: 44px tall and 16px text (iOS Safari zooms into smaller inputs); keep that when adding components. Prefer native controls on mobile (`NativeSelect`, date inputs).
- Writes take turns in-process (`db/serial-writes.ts` wraps the libSQL client; `pnpm test:sqlite-busy` checks it): on a local file a second writer would fail with `SQLITE_BUSY` while a transaction is open, and a busy timeout can't help because the client is synchronous (waiting blocks the event loop). So inside `db.transaction()` write only through `tx`, never `db` (it would wait for itself); the client's `timeout` is only for other processes on the file (scripts, e2e fixtures).
- `drizzle-kit generate` quirks on SQLite: write CHECKs as `sql.raw` with unqualified column names (it qualifies `${t.col}` with the temporary table name when it recreates a table), don't use expression indexes (it quotes them as a column; use a stored key column instead, like `characters.name_key`), and read each generated migration before applying it.
- A Server Action that ends in `redirect()` calls ``revalidatePath(`/${lang}`, "layout")`` first, or the client may show a prefetched, stale copy of the target page (seen after editing a book). Not needed when the action sets or deletes a cookie (join, login, language, logout, leave): that already invalidates the client's router cache. An action without a `lang` field uses `revalidatePath("/[lang]", "layout")`, which covers every language.
- `buttonVariants({ className })` concatenates without merging, so a size's `px-4` can beat your `px-0`: wrap it in `cn(buttonVariants(...), "px-0")` when overriding. `<Button className>` already merges.
- After a Server Action, `ComposeForm` also calls `router.refresh()` on success: on the characters list, the server's `refresh()` returned the new tree but the client didn't apply it.
- Next keeps the pages you just left mounted but hidden (React Activity), so their text is still in the DOM after a client navigation. In e2e, assert that something isn't shown with `toBeHidden()` or scope it to the current page; `toHaveCount(0)` can fail on the previous page's leftovers (it never passes wrongly, so spoiler checks stay safe).
- No `line-clamp` on vertical text: it needs `display: -webkit-box`, which WebKit (every browser on iOS) always lays out horizontally, whatever `writing-mode` says. Spine titles clip at `2lh` and get their ellipsis from `SpineTitle` in `components/bookshelf.tsx`.
- If a production build looks stale (old styles after a CSS change), delete `.next` and build again: Turbopack's build cache has served outdated CSS here. The e2e run always builds from scratch.
- Server Actions re-check the session (and `requireAdmin()` where it applies) and parse input with Zod; forms show errors with `useActionState` and `FormState` (`lib/forms.ts`).
- Sessions and one-time login links store only SHA-256 hashes of their tokens (`lib/auth.ts`). One-time links are used by a POST from a button, never by the GET of the link, because chat apps fetch links for previews.

## Diagrams

`docs/architecture.svg` is plain SVG, edited by hand: white background, slate palette, brand icons from Simple Icons (CC0). Solid boxes are in the repo, dashed ones are decided but not built; amber numbers mark open questions from `PLAN.md`. `docs/spoilers.svg`, in the same style, explains the spoiler rule (shown in the README); a change to the rule updates it too. `docs/club-reading.svg` (README) explains when a book is the club's (2 readers in its month), the blind ratings and reading a past book late; a change to those rules (`lib/club-reading.ts`, the rating block, `lib/unlock.ts`) updates it. `docs/navigation.svg` (DESIGN.md) maps the screens, where "←" goes, the crumbs and prev/next, and where actions and notifications land; adding or moving a screen, a redirect or a notification's link updates it. A change that adds, removes or builds a piece updates the architecture diagram in the same commit (a dashed box turns solid when it's built; a question's marker goes when it's answered).
