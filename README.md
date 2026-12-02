# marcapaxinas

*Marcapáxinas* is Galician for bookmark.

A tiny, self-hosted app for a book club of friends: **spoiler-free async discussion while you read**, plus the little rituals for the monthly meetup.

> Status: early development. Built first for one real club of ~10 friends starting in January 2027.

## The idea

Everyone marks how far they've read (by chapter, page or %, as the club prefers), and anything posted is anchored to where its author was. **You only see what others wrote up to the point you've reached.** No more "don't read the group chat until you finish".

![The spoiler rule](docs/spoilers.svg)

![When a book is the club's: readers, ratings, late readers](docs/club-reading.svg)

Planned for the first version:

- The month's books (one, or several to debate together), who's reading each, and how far they've got on a progress timeline with an expandable reader list.
- Notes and replies anchored to a chapter (or page, or %), hidden from anyone who hasn't got there.
- Character cards with each member's take, which can change as the book goes on.
- Saved quotes.
- Votes to pick upcoming books.
- What's new since your last visit, and push notifications, never past where you've read.
- Blind ratings: hidden until everyone has rated (or the meetup starts).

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

## License

[AGPL-3.0](LICENSE). You can use, modify and host it freely; if you offer a modified version to others over a network, you must share your changes.
