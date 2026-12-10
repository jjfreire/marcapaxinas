# marcapaxinas

[![CI](https://github.com/jjfreire/marcapaxinas/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/jjfreire/marcapaxinas/actions/workflows/ci.yml)
[![License: AGPL-3.0-or-later](https://img.shields.io/badge/license-AGPL--3.0--or--later-blue)](LICENSE)

marcapaxinas is a web app for a book club of friends. You talk about the book while you read it, and you never see a comment about a chapter you haven't reached yet. *Marcapáxinas* is Galician for bookmark.

You install it once for your club, on your own computer or on a free cloud service. There is no account to create anywhere and nobody else holds your data.

> Status: early. It was built for one club of about ten friends, who already use it: December's book is their first. Everything in [PLAN.md](PLAN.md) works, and things will change as they use it.

## How it works

Each member marks how far they've read: a chapter, a page or a percentage, whichever the club picks for that book. Everything someone writes is tied to the point where they were. You see what others wrote up to your own point, and the rest stays hidden until you get there. The app tells you how much is waiting ahead, without showing it.

![The spoiler rule](docs/spoilers.svg)

<p>
  <img src="docs/screenshots/home.png" alt="Home: this month's book with everyone's progress on a timeline" width="260">
  <img src="docs/screenshots/notes.png" alt="A chapter's notes and replies, only up to where you've read" width="260">
  <img src="docs/screenshots/shelf.png" alt="The club's shelf in dark mode: one bound spine per month" width="260">
</p>

## What your club gets

- Notes and replies on each chapter (or page, or percentage), plus a page per character with each member's opinion, and a collection of quotes. All of it follows the rule above.
- A timeline per book with where each reader is.
- More than one book a month if you like. Each member joins the ones they read.
- Votes to choose the next book: everyone suggests one, then gives 3, 2 and 1 points. Nobody sees the points until the vote closes.
- A score from 1 to 10 for each book, hidden until everyone has scored it or the meetup arrives. After finishing, each member can leave a final reflection.
- A shelf with every book the club has read, one spine per month, and a shelf with your own. You can pick up an old book later and read what the others wrote as you catch up.
- Marks for what's new since your last visit, and notifications on your phone. A notification says that something happened, never what someone wrote.
- Galician, Spanish and English. On a phone you can add it to the home screen and use it like an app.

![When a book is the club's: readers, ratings, late readers](docs/club-reading.svg)

It stays small on purpose. One installation serves one club, and it has no chat of its own, since your club already has a group chat. It doesn't look books up online either: you type the title and the author.

## Run it for your club

![Architecture](docs/architecture.svg)

You need a place to run it and an address with HTTPS, because phones only allow notifications and installing the app over HTTPS. There are two ways to set it up:

| Where | What you need | Cost |
|---|---|---|
| Your own machine (a Raspberry Pi, an old PC or a rented server) | Docker; Cloudflare Tunnel gives you HTTPS from home | Free, or what the server costs |
| Free cloud | Accounts on [Vercel](https://vercel.com) and [Turso](https://turso.tech) | Free for a club this size |

[docs/deploy.md](docs/deploy.md) walks through both, including backups and updates. With Docker, the short version is:

```sh
cp .env.example .env   # write an invite code (16+ characters) in INVITE_CODE
docker compose up -d
```

Then open `https://<your address>/join/<invite code>`. The first person to join creates the club and becomes its admin, and the others join with the same link.

## Work on the code

You need Node 26 and pnpm.

```sh
pnpm install
cp .env.example .env
pnpm db:migrate   # creates the database in ./data/marcapaxinas.db
pnpm dev
```

Open `http://localhost:3000/join/<INVITE_CODE>`. To try it on a phone on the same Wi-Fi, run `pnpm dev -H 0.0.0.0` and open `http://<your computer's IP>:3000/join/<INVITE_CODE>`.

| Command | What it does |
|---|---|
| `pnpm check` | Lint and type check |
| `pnpm test:e2e` | Browser tests in Chrome, on a production build with a fresh database |
| `pnpm db:generate` | Create a migration after changing `db/schema.ts` |
| `pnpm db:migrate` | Apply pending migrations |
| `pnpm db:studio` | Browse the database |

It's built with Next.js, TypeScript, Tailwind, shadcn/ui, Drizzle and SQLite (libSQL), and tested with Playwright. The look, a library checkout card with paper, ink and a red stamp, is described in [DESIGN.md](DESIGN.md).

## How it's made

AI coding agents write most of the code, guided and reviewed by the maintainer. Their instructions and the project's decision log are public: [CLAUDE.md](CLAUDE.md), [AGENTS.md](AGENTS.md), [docs/agents/](docs/agents/) and [PLAN.md](PLAN.md).

To contribute, read [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). To report a security problem, follow [SECURITY.md](SECURITY.md).

## License

`SPDX-License-Identifier: AGPL-3.0-or-later`

marcapaxinas is free software: you can redistribute it and/or modify it under the terms of the [GNU Affero General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

In practice you can use it, change it and run it for your club. If you run a changed version for other people, you have to offer them your changes too. The app links to its source code from the Me page and the welcome page; if you change it, point `SOURCE_URL` in [`lib/source.ts`](lib/source.ts) at your copy.
