# Contributing

Thanks for wanting to help. A few things to know first.

## The scope is small on purpose

marcapaxinas is one club per deployment, with as few settings as possible. [PLAN.md](PLAN.md) decides what's in: its milestones, principles and decision log. **To propose a feature, open an issue first** and describe the club problem it solves; if it fits, it goes into PLAN.md before any code. Bug fixes, translations and small improvements to what's there are welcome straight away.

## Rules that matter

- **Spoilers are filtered on the server**, in the query (`position <= the viewer's progress` on that book). Never send hidden content, or a deleted note's text, to the client. A leak counts as a security bug: see [SECURITY.md](SECURITY.md).
- **Every UI string goes through i18n, in Galician, Spanish and English** (`i18n/dictionaries/`; `es.ts` is the source of truth and the `Dictionary` type makes the others complete). Code, comments, docs and commits are in English.
- **Validate every Server Action input with Zod**, and re-check the session (and admin rights where they apply) inside the action.
- **The same code runs on a local SQLite file (Docker) and on Turso (Vercel).** Don't use anything that works on only one of them.
- **Schema changes**: edit `db/schema.ts`, then `pnpm db:generate`, and read the generated migration. Never edit a migration that has been released; add a new one.
- **No required external services** (email, book APIs, storage).
- The look follows [DESIGN.md](DESIGN.md): touch-sized controls (44px, 16px text), the theme's colour tokens, never raw hex.

[CLAUDE.md](CLAUDE.md) has the full list, with the framework quirks this codebase works around.

## Before opening a pull request

```sh
pnpm check      # lint, typecheck, unit tests (Vitest), SQLite concurrency check
pnpm test:e2e   # end-to-end tests in Chrome, against a production build
```

Both must pass (CI runs them too). A change to a user-visible flow comes with an e2e test in `tests/e2e/`.

## License

marcapaxinas is [AGPL-3.0-or-later](LICENSE). By contributing you agree that your contribution is released under the same license.

The app links to its source code (Me and the public landing page) through `SOURCE_URL` in `lib/source.ts`. If you deploy a modified version, point it at your fork, so its users can get the code they're running.

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).
