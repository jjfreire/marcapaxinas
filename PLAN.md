# Plan

Goal: something the club can use in January 2027, built in a couple of afternoons, and simple enough that any group of friends can self-host it.

## Status

*Keep this section current in every commit: it is how the next session (human or agent) knows where things stand.*

- **Done:** M1 (join by invite, club settings, book of the month, progress), UI on shadcn/ui, rename to marcapaxinas. All checks and e2e tests pass.
- **Done since:** new palette (Radix sage/jade/tomato, WCAG AA, design detector clean).
- **Done since:** agent roles in `docs/agents/` (+ project subagents `marcapaxinas-*`).
- **Done since:** M2 built (notes + replies, characters + takes, quotes, book page with tabs, "more ahead" counts); e2e covers it.
- **Done since:** both reviewers ran on M2 (round 1). Spoilers: no direct leak; the duplicate-name and merge side channels are fixed (see Decisions). UX: edit/delete now report errors and keep the text, admin actions ask to confirm, per-kind "more ahead" copy, notes counted once, hints read by screen readers, copy fixed in gl/es, composer last on every tab, 44px targets, full-strength focus ring.
- **Next:** the maintainer reviews M2 on a phone (pending, 2026-11-25). Then M3 (blind ratings, past books). Left for later from the UX review: progress can only be changed on home (the link says so). Known flake: `characters stay hidden until reached…` in `m2-discussion.spec.ts` failed once in four runs on 2026-11-25; if it fails again, keep the trace in `test-results/` and find the race.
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
- [x] Book page with tabs: Notes / Characters / Quotes.
- [x] Notes anchored to a position I pick (≤ my progress; + optional page in my edition), minimal formatting, 2,000 characters; feed of the visible ones, grouped by chapter.
- [x] Replies to a note (one level), anchored between the parent's position and the replier's progress.
- [x] Edit within the club's edit window (the UI says how long is left); delete anytime. A deleted note shows as "deleted" and keeps its replies, which only their authors can delete.
- [x] Characters (anyone adds; duplicates rejected; admins delete or merge) + takes (1,000 characters), with the same rule.
- [x] Quotes (600 characters, optional page), with the same rule.
- [x] "N hidden notes / replies ahead": you know there's more without seeing it.

### M3: The meetup
- [ ] Blind rating 1–10, revealed when everyone has rated or the admin reveals it.
- [ ] Past books with their ratings and quotes (fuel for the December awards).

### M4: Ship it
- [ ] Member management: admins promote a member to admin or remove one.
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
- Notes, replies, character takes and quotes allow minimal formatting: **bold**, *italics*, clickable links and line breaks; nothing else (no headings, lists or images). Limits: notes and replies 2,000 characters, takes 1,000, quotes 600. (2026-11-25)
- When writing, the author picks the position to anchor at, from 0 up to their own progress (default: their progress). A reply can't be anchored before its parent. (2026-11-25)
- Spoilers stay filtered by progress forever, also after the meetup: you only see what was anchored at or before where you are. (2026-11-25)
- Anyone can add a character; a name is rejected only if the person adding it can already see a character with that name. Admins can delete a character or merge it into another (its takes move over; the target keeps its position). (2026-11-25)
  - Why not reject every duplicate: the reviewer showed that any check against hidden characters spoils them (the error itself, the "more ahead" count, the stored casing, its hidden takes). So hidden twins can exist until someone can see both and an admin merges them; merging never moves a character earlier, which could reveal a twist. (2026-11-25, after the M2 spoiler review)
- No emoji reactions or other quick-fire interactions, now or later: the app is for thinking things through and writing, not for reacting. (2026-11-25)
- Each book has its own page with tabs (Notes / Characters / Quotes); home keeps the book, the meetup and the progress, and links there. (2026-11-25)
- Visual identity: replace the cream background with a well-composed palette first; Galician roots are set aside for now. (2026-11-25)
- Member management stays minimal: admins can promote another member to admin and remove a member; rotating the invite means changing `INVITE_CODE`. (2026-11-25)
- Deploy accounts (Vercel, Turso) in the maintainer's name. The domain is decided later; ideally no extra cost. (2026-11-25)
- The repo goes public later, once the features have been tried and the club actually uses it. (2026-11-25)

## Open questions

Ask the maintainer before building the part each one affects; record the answer under Decisions (with the date) and drop it from here. Numbers match the amber markers in `docs/architecture.svg`.

1. **Domain** (M4): which one, if any; ideally free (`*.vercel.app`) or very cheap.
