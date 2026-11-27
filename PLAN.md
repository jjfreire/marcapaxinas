# Plan

Goal: something the club can use in January 2027, built in a couple of afternoons, and simple enough that any group of friends can self-host it.

## Status

*Keep this section current in every commit: it is how the next session (human or agent) knows where things stand.*

- **Done:** M1 (join by invite, club settings, book of the month, progress), UI on shadcn/ui, rename to marcapaxinas. All checks and e2e tests pass.
- **Done since:** new palette (Radix sage/jade/tomato, WCAG AA, design detector clean).
- **Done since:** agent roles in `docs/agents/` (+ project subagents `marcapaxinas-*`).
- **Done since:** M2 built (notes + replies, characters + takes, quotes, book page with tabs, "more ahead" counts); e2e covers it.
- **Done since:** both reviewers ran on M2 (round 1). Spoilers: no direct leak; the duplicate-name and merge side channels are fixed (see Decisions). UX: edit/delete now report errors and keep the text, admin actions ask to confirm, per-kind "more ahead" copy, notes counted once, hints read by screen readers, copy fixed in gl/es, composer last on every tab, 44px targets, full-strength focus ring.
- **Done since:** the maintainer tried M2 on a phone, which led to M3 being redesigned (several books per month, joining a book, shelves, votes; see Decisions). Visual direction picked ("Mestura 1", `DESIGN.md`); "·" separators removed from the UI. Copy button works over plain HTTP (falls back from `navigator.clipboard`).
- **Done since:** M3 foundation. `DESIGN.md` applied (tokens, Literata + Courier Prime, card-index tabs, stamps, bottom navigation Home / Books / Club / Me); schema for book creators, readers (`progress.left_at`) and `club.books_added_by`; `lib/books.ts` permissions; only readers write (`writerFor`), joining and leaving on the book page; Books and Club screens; club settings moved to `/club/settings`. Local SQLite now runs in WAL mode and the e2e fixtures wait for locks: that was the `SQLITE_BUSY` flake.
- **Done since:** M3 home merged (both reviews passed in two rounds): my unfinished books with a timeline of reader seals, this month's books to join.
- **Done since:** M3 manage books merged (both reviews passed in two rounds): the "who adds books" setting, editing and deleting books (two steps, counts only), "Edit book" on the book page for its creator and admins.
- **Done since:** M3 notes index merged (both reviews passed in two rounds): the Notes tab lists positions with visible notes from your position backwards, each chapter's notes on their own page 20 at a time, prev/next at the top and bottom. **M3 is done**; 31 e2e tests pass.
- **Done since:** from the maintainer's M3 review: someone who doesn't read a book can see it all with spoilers after confirming (`spoiler_peeks`), and gets that choice instead of empty tabs. Both reviews passed in two rounds. Also from that review: finished books stay on home until their meetup; Books has "My books" / "All" tabs with my stamp on each book. Both reviews passed in two rounds.
- **Done since:** from a beta tester's phone review (2026-11-25): one typeface (Literata); the book form's month as two selects in the app's language and a written-out meetup preview under the native picker, plus the iOS date-input overflow fix (unverified on a real iPhone).
- **Done since:** home sections you can tell apart: bigger sticky headings with counts, a full card for what I read, a quiet one for finished books, a dashed one for books to join.
- **Done since:** book page navigation: composers behind a button at the end of each list (it scrolls the form into view and focuses it), bordered tappable index rows with "→", and a one-row sticky bar ("←" + tabs, none when there are no tabs). All five points of the beta tester's review are in; both reviews passed for each slice.
- **Done since:** M4 PWA: manifest, a stamp-red ribbon icon in every size (`scripts/icons.mjs`), standalone viewport and iOS metadata, a branded not-found in three languages (`app/global-not-found.tsx` behind Next's experimental `globalNotFound` flag; if a Next upgrade drops it, a catch-all `app/[lang]/[...rest]/page.tsx` calling `notFound()` is the stable fallback). Deploy guide in `docs/deploy.md`; `vercel-build` migrates before building.
- **Done since:** M4 member management (both reviews passed in two rounds): soft removal (`members.removed_at`) that keeps what they wrote, admin roles with "one admin remains" re-checked inside the transaction, leaving from Me with a random admin handover. Known minor gaps from the review: the forged-removal e2e lacks a positive control for the removal action id; `leaveClub` doesn't re-check the member is still active (harmless).
- **Done since:** **M4 is done.** Our club runs at `https://marcapaxinas.vercel.app` (Vercel Hobby, function region next to the Turso database in `aws-eu-west-1`; env vars for Production only). The club was created by the maintainer on 2026-11-26. 55 e2e tests pass.
- **Done since:** public landing page on `/{gl,es,en}` for unauthenticated visitors (checkout-card demo with `Timeline` and `AheadMarker`, two basic steps, server-side spoiler note, explicit language selector), replacing the bare "need an invite" front door; 55 e2e tests pass.
- **Done since:** CLI recovery script `scripts/login-link.mjs` (`pnpm login-link [<name-or-id>]`) to mint 15-minute one-time login links for any active member (including a locked-out sole admin), disambiguating duplicate names by UUID; 56 e2e tests pass.
- **Done since:** crowded progress timelines collapse 4+ readers at the same position into one upright base seal plus a `+N` seal (pill-shaped for two digits) without swallowing neighbouring chapters, remove seal rotation, and expand inline on tap to list every reader with their avatar grouped by position; 57 e2e tests pass.
- **Done since:** prevented Android Chrome from triggering credit-card autofill on the book form's chapter/page count (`autoComplete="off"` on `BookForm` and `autoComplete="transaction-amount"` on `length`, verified on a real Android device); 57 e2e tests pass.
- **Done since:** review of the above (2026-11-27), no bugs found. Follow-ups: `Timeline` is a Server Component again and hands only its strings to the client part (`components/timeline-view.tsx`), per the "Client Components get the slice they need" rule; the reader list is always rendered (hidden when closed) so `aria-controls` points at it; the landing footer is generic instead of a personal credit; `scripts/login-link.mjs` always closes its connection. 57 e2e tests pass.
- **Done since:** first club feedback (2026-11-27): progress can be changed from the book's page (`components/progress-form.tsx`, shared with home; `RefreshForm` calls `router.refresh()` like the other book-page forms), so a book marked finished by mistake goes back. Notifications moved to M5; the e-book reader idea was turned down. 58 e2e tests pass.
- **Done since:** M5 votes merged (both reviews passed in two rounds): a club time zone setting, an admin opens a vote from Club (deadlines with a time, 7 and 14 days ahead at 22:00 by default), one suggestion each that can hide its author until it closes, 3-2-1 stamps hidden until it closes, results with who stamped what, and an admin confirms the winner as the month's book. Writes that depend on the phase re-check it inside a write transaction (libsql transactions are `BEGIN IMMEDIATE`). 62 e2e tests pass.
- **Done since:** M5 "new" marks merged (both reviews passed in two rounds): what others wrote since my last visit to a book's tab (its index page) is marked "Novedad", tabs with news get a dot, and home cards say "N novedades", all up to my progress (`lib/news.ts`, `tab_visits`; the visit is recorded from the client after the page shows, never while rendering). The first deploy seeds visits for existing readers. 63 e2e tests pass.
- **Done since:** M5 notifications merged (both reviews passed in two rounds): the bell in the header (what was sent to me, 30 days, read on opening) and Web Push per device from Me (state, test, per-kind switches), with `web-push` and VAPID keys generated into the club row. Book news (one per book, counting up), replies, votes (opened, voting started, results), winner, new books, meetup changes, and morning reminders from `lib/notify-due.ts` (after a page shows via `tick()`, `/api/cron` daily on Vercel, a 10-minute timer on Docker). Pushes go only to the browsers' push services; a subscription dies with its session. The e2e suite decrypts real pushes from a fake push service (`tests/e2e/push-service.*`, `PUSH_TEST_HOSTS`). 68 e2e tests pass. **M5 is done.** Still to try on real phones: an Android and an installed iPhone, with the test button.
- **Done since:** the intermittent Club-screen e2e failure fixed: the test before it checked "Libros" in the bottom nav right after clicking a book, which also holds on the shelf it came from, so it passed before the navigation ended, and the next test grabbed the shelf's "Club" link just as Next hid it (Playwright then waits on that hidden element). It now waits for the book page. Also scoped the "vote gone from home" check to its own vote, and the notifications spec cancels its test vote. Three full runs in a row green, 68 tests.
- **Next:** the club tries M5 on their phones (push needs the https deploy). Then M6 (the meetup: blind ratings). Still to check on a real iPhone: the date input no longer overflows the book form.
- **Last updated:** 2026-11-27.

## Principles

- **Small on purpose.** The only settings are the club's (name, how books are anchored, edit window, who adds books). A feature that needs more settings probably doesn't belong.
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

### M3: The shelf
- [x] Visual direction "Mestura 1" written down in `DESIGN.md` and applied to the existing screens.
- [x] Club setting: who adds books (every member / only admins). A book records who added it; its creator and admins edit or delete it.
- [x] Several books per month. Members join a book ("Apúntome") and can leave it; the progress board lists its readers.
- [x] Home: my unfinished books (any month), then this month's books I haven't joined. Progress shown as a timeline.
- [x] Books screen: Read / Reading / Upcoming, by month.
- [x] Club screen: every member with their avatar and progress on this month's books.
- [x] Notes tab as a chapter index; each chapter's notes on their own page, 20 at a time.
- [x] Bottom navigation: Home / Books / Club / Me.

### M4: Ship it
- [x] Member management: admins promote a member to admin or remove one.
- [x] PWA manifest + icons.
- [x] Deploy guide for Vercel + Turso and for Docker.
- [x] Deploy for our club.

### M5: Votes and notifications
- [x] Club time zone setting (deadlines with a time close at the club's hour).
- [x] An admin opens a vote for a month: suggestion deadline and voting deadline (day and time). Only in clubs of 3 or more. A card on home while it runs, and its own page.
- [x] Members suggest one book each, which is a candidate straight away (optionally without their name until it closes).
- [x] Voting with 3-2-1 stamps, hidden until it closes; then points and who stamped what; the winner becomes that month's book.
- [x] "New" marks: what was written in a book's tab since my last visit there, and "N new" on its home card.
- [x] A bell in the header with the notifications sent (also without push).
- [x] Push notifications: turn them on per device in Me (with its state and a test button), choose the types; book news, replies to my notes, votes, new books, meetup changes, reminders (daily job).

### M6: The meetup
- [ ] Blind rating 1–10, revealed when every reader has rated or the admin reveals it.
- [ ] Read books show their ratings and quotes (fuel for the December awards).
- [ ] The shelf: Books' "Read" view becomes a bookshelf, one shelf per year, with each read book as a drawn spine; tapping one pulls it out to show its card (month, who picked it, the club's rating, quotes, the way to the conversation).

### Later, maybe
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
- Spoilers stay filtered by progress forever, also after the meetup: you only see what was anchored at or before where you are. (2026-11-25) Exception: a member who doesn't read a book can choose to see all of it, after confirming on the book page; the choice is stored per book on the server and can be undone. While it's on they see the book as if finished, can't write in it and aren't on its progress board; joining the book turns it off, so they're back behind their own progress. A non-reader who hasn't chosen and has seen nothing of the book gets that choice (join, or see everything) instead of empty tabs. (2026-11-25)
- Anyone can add a character; a name is rejected only if the person adding it can already see a character with that name. Admins can delete a character or merge it into another (its takes move over; the target keeps its position). (2026-11-25)
  - Why not reject every duplicate: the reviewer showed that any check against hidden characters spoils them (the error itself, the "more ahead" count, the stored casing, its hidden takes). So hidden twins can exist until someone can see both and an admin merges them; merging never moves a character earlier, which could reveal a twist. (2026-11-25, after the M2 spoiler review)
- No emoji reactions or other quick-fire interactions, now or later: the app is for thinking things through and writing, not for reacting. (2026-11-25)
- Each book has its own page with tabs (Notes / Characters / Quotes); home keeps the book, the meetup and the progress, and links there. (2026-11-25)
- Visual identity: replace the cream background with a well-composed palette first; Galician roots are set aside for now. (2026-11-25; superseded the same day by the direction below)
- Visual direction "Mestura 1", picked from three directions and two mixes: the library checkout card (paper, ink, stamp red; Literata with Courier Prime), stamps for positions and actions, and a timeline with one stamp per reader for progress. Details in `DESIGN.md`. (2026-11-25)
- No "·" as a separator anywhere in the UI: it reads as generated. Use separate lines, spacing or parentheses. (2026-11-25)
- One typeface: Literata for everything, labels in bold uppercase with wide tracking; Courier Prime is dropped (the typewriter face didn't sit with the rest). (2026-11-25, after the maintainer's phone review)
- Native date pickers show the phone's language, which a page can't change: the book's month is two selects (month names from the server in the app's language) and the meetup keeps the native picker with the chosen date written out under it in the app's language. Day and month names come from the server, because some browsers lack Galician. (2026-11-25)
- Books belong to whoever reads them, not to the month: a month can have several books (e.g. two takes on the same topic, debated at one meetup). Members join a book ("Apúntome") and can leave it; leaving keeps their progress and what they wrote. Only readers appear on its progress board and can write in it; reading follows the usual spoiler rule. (2026-11-25)
- A club setting says who adds books: every member or only admins. The book records who added it; its creator and admins edit it (the length can't drop below the highest position already used) and delete it (everything in it goes, after a warning that says how many notes, quotes and characters will be lost). (2026-11-25)
- Whoever adds a book joins it as a reader (they almost always read it, and can leave it from the book page). (2026-11-25)
- Home shows my unfinished books from any month (so last month's book stays while I finish it), then this month's books I haven't joined. Everything else lives on the Books screen, split into Read / Reading / Upcoming by month. A Club screen lists every member with their progress on this month's books, without their notes. (2026-11-25)
- A book I finished stays on home, as a compact "finished" card with the meetup and the way to the conversation, until the day of its meetup is over (compared by day, since the server's clock may be UTC; with no meetup, until its month is over): whoever finishes early still needs to know when and where. Home always ends with a link to the club's whole shelf. (2026-11-25)
- The Books screen has two card-index tabs: "My books" (the ones I read or finished, each with my stamp: finished, my position, or not started) and "All" (the club's whole shelf, so books I don't read can be found, joined or seen with spoilers). It opens on "My books", or on "All" if I read none. A book's pages belong to Books in the bottom navigation. (2026-11-25)
- The Notes tab is an index of the chapters that have notes, from my position backwards, with a count each; a chapter's notes open on their own page in conversation order, 20 at a time with "show more". Built for long books with many notes (100 chapters, reading the 87th). (2026-11-25)
- Votes (superseded in part by the M5 decisions of 2026-11-27 below): any admin can open one for a given month, in clubs of at least 3 members (with 2 there's nothing to vote). It sets a suggestion deadline, a voting deadline (independent of the month: voting on March's book can end on 12 January) and a max number of suggestions per member. Members suggest books with the same fields as a book plus an optional reason; the admin admits or discards each one. Voting uses 3-2-1 stamps on different candidates, one stamp fewer than there are candidates and at most three (2 candidates: one stamp; 3: 2 and 1; 4 or more: 3, 2 and 1; 1 candidate: no vote, the admin confirms it). Results stay hidden until it closes; the admin can close either phase early and breaks ties. The winner becomes that month's book. Who adds books (the setting above) still applies outside votes. (2026-11-25)
- Milestone order: the shelf (M3), then ship it (M4) so the club uses it in January, then votes (M5), then the meetup (M6). (2026-11-25)
- Repo layout stays as it is: the root holds what each tool expects there; no move to `src/`. (2026-11-25)
- Editing a book's length: the minimum (highest position used by live notes, replies, characters, takes, quotes or anyone's progress) is shown as a number only when it is within the editor's own progress; otherwise the error just says the book has been read or discussed past that point. Known limit: a manager can still find the highest used position by trying lengths (never what is there); removing it would mean dropping the floor and orphaning positions. (2026-11-25, after the M3 spoiler review)
- Member management stays minimal: admins can promote another member to admin and remove a member; rotating the invite means changing `INVITE_CODE`. (2026-11-25)
- Removing a member keeps everything they wrote, under their name: they lose access (sessions and login links go), and they leave the Club screen, progress boards, timelines and "who picked it" choices. Conversations never break. Admins can make another member admin and turn an admin back into a member, as long as one admin remains. Anyone can leave the club from "Me", after confirming; if the last admin leaves, a random remaining member becomes admin; the only member can't leave. (2026-11-26)
- Our club deploys to a free `*.vercel.app` address (the maintainer will be walked through setting it up). The PWA icon is a stamp-red bookmark ribbon on paper. (2026-11-26)
- Deploy accounts (Vercel, Turso) in the maintainer's name. The domain is decided later; ideally no extra cost. (2026-11-25)
- The repo goes public later, once the features have been tried and the club actually uses it. (2026-11-25)
- Lost login recovery is CLI-only (no UI for admins to mint links for others): anyone with `DATABASE_URL` (+ `DATABASE_AUTH_TOKEN`) can run `scripts/login-link.mjs` with a member's name or UUID to issue a 15-minute one-time login link; calling it with no arguments or an ambiguous name lists active members with their UUIDs and current reads. (2026-11-26)
- The public landing carries no personal credit: every instance shows it, so its footer says the app is free software for book clubs among friends. (2026-11-27)
- Clubs of up to about 30 members. (2026-11-27)
- A reader changes their progress from the book's page too ("Cambiar", next to the progress stamp, opens the same control as on home below that line; "Edit book" and "Leave" share the row under it), not only on home: a finished book leaves home, so a book marked finished by mistake could never go back. From the club's first days of testing. (2026-11-27)
- Notifications move to M5, both the "new since my last visit" marks and push notifications (asked for by the club after the first days of testing). Whatever a notification says follows the spoiler rule: only what is at or before the member's progress, and no content on the lock screen. (2026-11-27)
- M5 votes, details (2026-11-27), replacing the admission step and the per-member maximum above. Two phases: the call (members put forward their book until the suggestion deadline), then the vote (3-2-1 stamps until the voting deadline). Deadlines are a day and a time in the club's time zone; when opening, they default to 7 and 14 days ahead at 22:00. One suggestion per member, a candidate straight away (no admission); its author can fix the title and author within the club's edit window, and withdraw it (to put forward another) while the call is open; an admin can withdraw any suggestion (a duplicate, a joke). Suggestions show the title, author, reason and who put it forward; whoever suggests can choose to hide their name, and the form warns that it is revealed when the vote closes. You may stamp your own suggestion. When the vote closes, an admin confirms the winner ("Add X to March"), which is also where they break a tie or confirm a single candidate; that creates the month's book from the suggestion (picked by its author), and the meetup is added by editing the book. No candidates: the vote ends without a book. While voting, nobody sees anyone's stamps; once it closes, everyone sees each candidate's points and who stamped what. The vote shows on home (a card while it runs) and on its own page. (2026-11-27)
- The club has a time zone setting (on Club, with the other settings) so deadlines with a time close at the club's hour: the server runs on UTC on Vercel. A new club takes the creating admin's browser time zone; the existing club gets Europe/Madrid. (2026-11-27)
- M5 notifications (2026-11-27). What counts as news: notes and replies, characters and takes, quotes, always only at or before the member's progress. "New" marks are per book and tab: opening Notes, Characters or Quotes of a book records the time, and what was written after it shows as new on the next visit; the book's home card says how many. Push notifications, sent only to members who turned them on (per device, from Me → Notifications, which shows the device's state, explains how to fix a blocked or uninstallable one, e.g. iPhone needs the app installed, and has "Send me a test notification"), each type switchable per member (all on when turning them on; the choice applies to all their devices): book news (one notification per book that replaces the previous one: "3 new in X"), replies to my notes, votes (one opens, voting starts, results are out), the winner confirmed as the month's book, a book added to this month or the next, the meetup's date or place changed on a book I read, and reminders. Reminders come from a daily job in the morning, about 10:00 club time (Vercel Hobby: one cron a day, so a fixed hour; Docker: an internal timer): the meetup is today; the day before a vote's deadline, to whoever hasn't suggested or voted yet; after 7 days without marking progress on a book I read ("How far are you in X?"); and after 7 days with nothing written in the month's book, to its readers. Each at most once per week and book where it repeats. No notification carries content (titles of books yes, never what someone wrote). The job is idempotent (a log of what was sent), so its endpoint needs no secret and no new config. Web Push keys (VAPID) are generated on first use and stored in the database. (2026-11-27)
- A bell at the top right, next to the avatar, lists the notifications the member was sent (everyone gets them there, with push on or not): a stamp dot when something is unread, no number; opening it marks all as read; kept 30 days; each one leads to its place (the book, the vote). It opens as a panel under the header with a short animation (off with reduced motion); coss ui's Popover or Sheet (Base UI, like our components) is the starting point. (2026-11-27)
- On Me, logging out and leaving the club go last, under their own heading, in `destructive` red, each saying what happens (logging out: only this device, and getting back in needs a one-time link from another signed-in device, or from whoever looks after the club's app) and confirmed inline. (2026-11-27)
- Notifications in practice (from the M5 spoiler review, 2026-11-27): a push goes only to the browsers' push services (Google, Apple, Mozilla, Microsoft), never to an arbitrary address; a device's subscription is tied to the session it was turned on in, so logging out or being removed stops it; a failed notification never fails what the member did; "a week" in weekly reminders is a fixed 7-day window, so two can come a day apart at its edge; moving your progress back drops an unread "N new in X" for that book. (2026-11-27)
- The shelf (decided 2026-11-27, built in M6): Books' "Read" view becomes a bookshelf, one shelf per year, newest first. Spines are drawn (no covers: no book APIs), in the app's paper, card and ink tones with the month label in stamp (one accent), the spine's thickness from the book's length, its title vertical; at least 44px wide, each with its full name for screen readers, scrolled sideways on a phone, and a list view as an alternative. Tapping a spine pulls the book out and shows its card. This month's and upcoming books stay a list (there's something to do there). Inspired by hft.md's quant shelf, not a copy. (2026-11-27)
- Final reflections (asked for by the maintainer, 2026-11-27, built at once): once you finish a book you can leave one final reflection, in a "Final reflections" block on top of the book's Notes tab, invited from the finished card on home. One per member and book, editable or deletable any time (no edit window), notes' formatting up to 3,000 characters. Only members at the book's end (finished, or seeing it all) read them; the others see "N final reflections: you'll see them when you finish". A new one is book news for those who finished it (the bell, push, the "new" marks). Deleting the book takes them too. (2026-11-27)
- On Android, Chrome shows its own silent "Tap to copy the URL for this app" notification while the installed app is open (Chromium shows it for every installed web app except `display: minimal-ui`). We keep `standalone` (no browser bar) and leave it; a member can silence that Chrome category without affecting marcapaxinas's notifications. iPhone has nothing like it. (2026-11-27)
- "New" means written after my last visit, not "became visible to me": something written long ago past my progress isn't marked new when I reach it (the spoiler rule hides it until then, and its date is old). Only a tab's own page counts as a visit (the chapters index, the characters list, the quotes), so opening one chapter doesn't clear the marks on the others. On the first deploy, existing readers start with their books' tabs seen. (2026-11-27)
- No e-book reader in the app: it would need file storage (no disk on Vercel, and no required external services), sharing the files raises copyright issues, and it's bigger than the rest of the app; marking the chapter already keeps progress current. (2026-11-27)
- Crowded progress timelines: up to 3 readers at a position show individual upright seals; 4 or more collapse to one base seal (`TI`/`TÚ`/`YOU` if present, else the first reader) with a straight `+N` seal above it (pill-shaped at 10+), reserving a lane for close neighbouring chapters instead of folding them in. Tapping the timeline or its toggle opens an inline list of all readers with their avatars grouped by position. (2026-11-26)

## Open questions

Ask the maintainer before building the part each one affects; record the answer under Decisions (with the date) and drop it from here. Numbers match the amber markers in `docs/architecture.svg`.

(None right now.)
