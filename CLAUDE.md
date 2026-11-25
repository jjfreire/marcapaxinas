@AGENTS.md

# marcapáginas

Self-hosted, open-source (AGPL-3.0) book club app for small groups of friends. Its core is spoiler-free async discussion: content is anchored to a position in the book (chapter, page or %) and only shown to members who have read that far. Read `README.md` for the pitch and `PLAN.md` for scope and milestones.

## Rules

- **Spoiler filtering happens on the server**, in the query: `position <= viewer's progress` on that book. Never send hidden content (or a deleted note's text) to the client.
- **Keep it small.** Don't add features outside `PLAN.md`; propose them there instead.
- **No required external services** (email, book APIs, storage). The only config is `DATABASE_URL` (+ `DATABASE_AUTH_TOKEN`) and `INVITE_CODE`.
- The same code must run on a local SQLite file (Docker) and on Turso (Vercel). Don't use anything that works on only one of them.
- UI copy in Galician, Spanish and English, never hardcoded: every string goes through i18n, in all three languages. Code, identifiers, comments, docs and commits in English.
- Validate every server action input with Zod.
- Schema changes: edit `db/schema.ts`, then `pnpm db:generate`. Never edit a migration once it has been deployed anywhere; add a new one.
- `pnpm check` must pass before committing.

## Diagrams

`docs/architecture.svg` is plain SVG, edited by hand: white background, slate palette, brand icons from Simple Icons (CC0). Solid boxes are in the repo, dashed ones are decided but not built; amber numbers mark open questions from `PLAN.md`. A change that adds, removes or builds a piece updates the diagram in the same commit (a dashed box turns solid when it's built; a question's marker goes when it's answered).
