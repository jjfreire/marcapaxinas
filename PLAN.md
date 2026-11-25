# Plan

Goal: something the club can use in January 2027, built in a couple of afternoons, and simple enough that any group of friends can self-host it.

## Principles

- **Small on purpose.** If a feature needs a settings page, it probably doesn't belong.
- **One club per deployment.** No multi-tenancy, no club switcher.
- **No external services required.** No SMTP, no book APIs, no object storage. A database URL is the only config besides the invite code.
- **Spoiler rule everywhere.** Anything anchored to a milestone is filtered on the server by the viewer's progress. Never filter in the client.
- **Mobile first, installable as a PWA.**
- UI in Galician, Spanish and English from day one: no hardcoded copy. Each member picks a language; the default comes from the browser.

## Milestones

### M1: Join and books (afternoon 1)
- [ ] i18n setup: gl, es, en; language per member, default from the browser.
- [ ] Invite link `/join/<INVITE_CODE>`: pick a name and avatar, get a session cookie. The first member becomes admin.
- [ ] One session per device. Log in on a new device with a one-time link generated from a device already logged in.
- [ ] Admin creates the book of the month: title, author, month, who picked it, milestones.
- [ ] Home: current book, meetup date and place, everyone's progress.
- [ ] Mark my progress.

### M2: Spoiler-free discussion (afternoon 2)
- [ ] Notes anchored to my current milestone; feed of the visible ones, grouped by milestone.
- [ ] Characters + takes, with the same rule.
- [ ] Quotes, with the same rule.
- [ ] "N hidden notes ahead": you know there's more without seeing it.

### M3: The meetup
- [ ] Blind rating 1–10, revealed when everyone has rated or the admin reveals it.
- [ ] Past books with their ratings and quotes (fuel for the December awards).

### M4: Ship it
- [ ] PWA manifest + icons.
- [ ] Deploy guide for Vercel + Turso and for Docker.
- [ ] Deploy for our club.

### Later, maybe
- Push notifications (new notes past my progress, meetup reminders).
- Vote on the next book.
- Year-end awards page.
- More languages.

## Decisions

- One club per deployment. (2026-11-25)
- Login only by invite link, no email; one session per device, new devices via a one-time link. (2026-11-25)
- UI in Galician, Spanish and English; code, docs and commits in English. (2026-11-25)
- Database: SQLite file locally / in Docker, Turso on serverless hosts. (2026-11-25)

## Open questions

Numbered as in `docs/architecture.svg`.

1. Can members edit or delete a note after posting it? (Leaning: delete only, so a reply never loses its context.)
2. What is a note (or character take, or quote) anchored to, and so what is "progress"? Options: chapter (the same in every edition), page (natural, but differs between editions and ebooks) or percentage (works for ebooks, odd for paper). The schema now uses per-book milestones as a general version of chapters.
