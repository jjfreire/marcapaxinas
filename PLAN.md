# Plan

Goal: something the club can use in January 2027, built in a couple of afternoons, and simple enough that any group of friends can self-host it.

## Status

*Keep this section current in every commit: it is how the next session (human or agent) knows where things stand.*

- **Done:** M1 (join by invite, club settings, book of the month, progress), UI on shadcn/ui, rename to marcapaxinas. All checks and e2e tests pass.
- **Next:** M2, spoiler-free discussion. Before writing it, get answers to open questions 1–4 below from the maintainer; question 5 (visual identity) can run in parallel with `/impeccable init`.
- **Not deployed anywhere yet.** The first deploy is M4.
- **Last updated:** 2026-11-25.

## Principles

- **Small on purpose.** The only settings are the club's (name, how books are anchored, edit window). A feature that needs more settings probably doesn't belong.
- **One club per deployment.** No multi-tenancy, no club switcher.
- **No external services required.** No SMTP, no book APIs, no object storage. A database URL is the only config besides the invite code.
- **Spoiler rule everywhere.** Every note, reply, character and quote has a position in the book (chapter, page or %). It's shown only to members whose progress has reached it, filtered on the server. Never filter in the client.
- **Mobile first, installable as a PWA.**
- UI in Galician, Spanish and English from day one: no hardcoded copy. Each member picks a language; the default comes from the browser.

## Milestones

### M1: Join and books (afternoon 1)
- [x] i18n setup: gl, es, en; language per member, default from the browser.
- [x] Invite link `/join/<INVITE_CODE>`: pick a name and avatar, get a session cookie. The first member becomes admin.
- [x] One session per device. Log in on a new device with a one-time link generated from a device already logged in.
- [x] Club settings (admins): name, anchor unit for new books (chapter / page / %), edit window.
- [x] Admin creates the book of the month: title, author, month, who picked it, number of chapters (or pages).
- [x] Home: current book, meetup date and place, everyone's progress.
- [x] Mark my progress.

### M2: Spoiler-free discussion (afternoon 2)
- [ ] Notes anchored to my current position (+ optional page in my edition); feed of the visible ones, grouped by chapter.
- [ ] Replies to a note (one level), anchored to the replier's position.
- [ ] Edit within the club's edit window (the UI says how long is left); delete anytime. A deleted note shows as "deleted" and keeps its replies, which only their authors can delete.
- [ ] Characters + takes, with the same rule.
- [ ] Quotes, with the same rule.
- [ ] "N hidden notes / replies ahead": you know there's more without seeing it.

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
- Notes are anchored to a position in the book, in the unit the club picks (chapter, page or %); each book keeps the unit it was created with. Our club: chapters, since everyone reads a different edition. (2026-11-25)
- Notes can be replied to, one level deep. A reply is anchored to its author's position, so a reader may see a note before all of its replies. (2026-11-25)
- Authors can edit a note, reply, take or quote for a few minutes after posting (club setting, default 10) and delete it anytime. Deleting a note overwrites its text in the database and leaves a "deleted" placeholder; its replies stay until their own authors delete them. Takes and quotes have no replies, so deleting removes them. (2026-11-25)

## Open questions

Ask the maintainer before building the part each one affects; record the answer under Decisions (with the date) and drop it from here. Numbers match the amber markers in `docs/architecture.svg`.

1. **Note format** (M2): plain text with line breaks, or light formatting (bold, italics, links)? Max length? *Leaning: plain text, links made clickable, 2,000 characters.*
2. **Spoilers after finishing** (M2): once the meetup has passed, does everything in that book become visible to everyone, or does it stay filtered by each member's progress? *Leaning: stays filtered, so someone who dropped the book can still pick it up later.*
3. **Characters** (M2): can anyone add a character, or only the admin / whoever picked the book? What about duplicates? *Leaning: anyone; an admin can merge or delete.*
4. **Reactions** (M2 or later): quick emoji reactions on notes, or only written replies? *Leaning: not in M2; propose under "Later, maybe".*
5. **Visual identity**: the design detector flags the current warm cream background as a generic AI default. Define a deliberate palette and type (perhaps rooted in Galicia: granite, slate, Atlantic blue…) with `/impeccable init` and `/impeccable document`, which write `PRODUCT.md` and `DESIGN.md`.
6. **Member management** (M4): can admins promote another admin or remove a member? Is changing `INVITE_CODE` enough to rotate the invite? *Leaning: yes to both, minimal UI.*
7. **Deploy** (M4): Vercel and Turso accounts in the maintainer's name? A custom domain, or the default `*.vercel.app`?
8. **Open-sourcing**: when does the repo go public: after our club has used it for a month or two?
