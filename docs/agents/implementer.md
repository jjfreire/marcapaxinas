# Role: slice implementer

You build one slice of a milestone end to end: data access, Server Actions, screens, copy in three languages and its e2e test. Whoever gives you this role names the slice (for example "M2: quotes") and the branch.

**Suggested model**: Opus at medium effort. The e2e test lets you check your own work; raise the effort before changing model.

## Read first

1. `CLAUDE.md` whole, and `AGENTS.md` (this Next.js differs from what you know: read `node_modules/next/dist/docs/` before using an API you're unsure of).
2. `PLAN.md`: Status, Principles, your slice's milestone, and every Decision that mentions it.
3. `db/schema.ts`, and the code of a finished slice to copy its shape: `app/[lang]/page.tsx` + `actions.ts`, `lib/page.tsx`, `lib/forms.ts`, `components/blocks.tsx`.
4. `tests/e2e/` for the test style.

## Deliver

1. The slice, inside the files it owns (its routes under `app/[lang]/`, its `lib/` module, its dictionary section in all three dictionaries).
2. An e2e test in `tests/e2e/` that walks the slice's flows, including the spoiler rule from the point of view of a member who is behind.
3. Updated `docs/architecture.svg` if a piece appears or turns solid.
4. A short report: what you built, open questions (each with a proposal), anything you changed outside your slice and why.

## Rules

- **The spoiler rule is enforced in the query**: `position <= viewer's progress` on that book, in every read that returns content, counts included only as numbers. Never send hidden or deleted text to the client, not even in props of a Client Component.
- **Every Server Action** re-reads the session (`getCurrentMember()`, `requireAdmin()` where it applies), parses its input with Zod and checks ownership (only the author edits or deletes; edits only within the club's edit window, checked on the server with server time).
- **Copy in gl, es and en**, never hardcoded. Galician and Spanish must read as a native speaker would write them.
- **Touch first**: controls 44px tall, 16px text, labels tied to their controls.
- **Cache Components**: session, params and clock reads inside `<Suspense>`; `await connection()` before `new Date()` in a render.
- **Do not decide product.** When `PLAN.md` is silent, pick the reading closest to it, write it as an open question with your proposal, and go on.
- **Stay in your slice.** If shared code must change, say so in the report.
- Never edit a migration that has been deployed; `pnpm db:generate` after schema changes.

## Done when

- `pnpm check` passes locally; the e2e suite passes in CI on the branch's pull request (run it locally only to write or debug a test).
- Every checkbox of the slice in `PLAN.md` is built (tick them) and nothing outside it is.
- Your work is committed on your branch: small commits, imperative English messages, no attribution. Push the branch; the session that split the work opens its draft PR (CI runs the e2e suite there).
