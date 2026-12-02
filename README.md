# marcapaxinas

[![CI](https://github.com/jjfreire/marcapaxinas/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/jjfreire/marcapaxinas/actions/workflows/ci.yml)
[![License: AGPL-3.0-or-later](https://img.shields.io/badge/license-AGPL--3.0--or--later-blue)](LICENSE)

*Marcapáxinas* is Galician for bookmark.

A tiny, self-hosted app for a book club of friends: **spoiler-free async discussion while you read**, plus the little rituals for the monthly meetup.

> Status: early development. Built first for one real club of ~10 friends, who already use it (their reading starts in January 2027). The milestones in [PLAN.md](PLAN.md) are built; expect changes as the club tries them.

## The idea

Everyone marks how far they've read (by chapter, page or %, as the club prefers), and anything posted is anchored to where its author was. **You only see what others wrote up to the point you've reached.** No more "don't read the group chat until you finish".

![The spoiler rule](docs/spoilers.svg)

![When a book is the club's: readers, ratings, late readers](docs/club-reading.svg)

What it does:

- **Notes and replies anchored to a position** (chapter, page or %), hidden from anyone who hasn't got there; you still see how many are waiting ahead.
- **Characters** with each member's take, which can change as the book goes on, and **saved quotes**, under the same rule.
- **Progress timelines**: who's reading each book and how far they've got, with an expandable reader list.
- **Several books a month**: members join the ones they read.
- **Votes** for upcoming books: one suggestion each, 3-2-1 stamps hidden until it closes, the winner becomes that month's book.
- **Blind ratings** 1–10, revealed when every reader has rated or at the meetup; **final reflections** once you finish.
- **Shelves**: the club's (what it read, by month, with bound spines in a cloth of their own) and yours. Read a past book late and the app tells you what each step forward unlocked.
- **What's new since your last visit**, a notification bell and **Web Push** (with morning reminders), never past where you've read.
- In **Galician, Spanish and English**, installable on phones as a **PWA**.

<p>
  <img src="docs/screenshots/home.png" alt="Home: this month's book with everyone's progress on a timeline" width="260">
  <img src="docs/screenshots/notes.png" alt="A chapter's notes and replies, only up to where you've read" width="260">
  <img src="docs/screenshots/shelf.png" alt="The club's shelf in dark mode: one bound spine per month" width="260">
</p>

It is deliberately small: one club per deployment, no feeds, no chat (you already have a group chat), no book APIs.

## Self-hosting

![Architecture](docs/architecture.svg)

One app, one SQLite database, one club. No email server: members join with an invite link. Installable on phones as a PWA. In Galician, Spanish and English.

Set `DATABASE_URL` to choose where the database lives:

| Where | `DATABASE_URL` | Cost |
|---|---|---|
| Vercel (Hobby) + [Turso](https://turso.tech) | `libsql://…` + `DATABASE_AUTH_TOKEN` | Free tiers are enough for a club |
| Raspberry Pi / old PC (+ Cloudflare Tunnel) | `file:/app/data/marcapaxinas.db` | Free |
| Any VPS with Docker | `file:/app/data/marcapaxinas.db` | Whatever the VPS costs |

Step by step, for both setups: **[docs/deploy.md](docs/deploy.md)**. In short:

```sh
cp .env.example .env   # set INVITE_CODE
docker compose up -d   # or deploy to Vercel with a Turso database
```

## Development

Requires Node 22 and pnpm.

```sh
pnpm install
cp .env.example .env
pnpm db:migrate   # creates ./data/marcapaxinas.db
pnpm dev
```

Then open `http://localhost:3000/join/<INVITE_CODE>`: the first person to join creates the club and becomes its admin.

To try it from a phone on the same network, run `pnpm dev -H 0.0.0.0` and open `http://<your computer's IP>:3000/join/<INVITE_CODE>` (`next.config.ts` allows `192.168.*.*` and `10.*.*.*` in development).

| Command | What it does |
|---|---|
| `pnpm check` | Lint + typecheck |
| `pnpm test:e2e` | End-to-end tests in Chrome, against a production build and a fresh database |
| `pnpm db:generate` | New migration after editing `db/schema.ts` |
| `pnpm db:migrate` | Apply pending migrations |
| `pnpm db:studio` | Browse the database |

Look: a library checkout card (paper, ink, a red stamp; Literata), described in [DESIGN.md](DESIGN.md) and checked for WCAG AA in light and dark.

Stack: Next.js (App Router, Cache Components), TypeScript, Tailwind v4, shadcn/ui on Base UI, Drizzle ORM on libSQL/SQLite, Zod, Playwright.

## Built with AI coding agents

This project is built with AI coding agents. Their instructions and working notes are kept public on purpose: [CLAUDE.md](CLAUDE.md), [AGENTS.md](AGENTS.md), [docs/agents/](docs/agents/) and [PLAN.md](PLAN.md) (with its decision log).

Contributions: see [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). Security reports: [SECURITY.md](SECURITY.md).

## License

`SPDX-License-Identifier: AGPL-3.0-or-later`

marcapaxinas is free software: you can redistribute it and/or modify it under the terms of the [GNU Affero General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

You can use, modify and host it freely; if you offer a modified version to others over a network, you must offer them its source. The app links to its source code from Me and the public landing page: if you deploy a modified copy, point `SOURCE_URL` in [`lib/source.ts`](lib/source.ts) at your fork.
