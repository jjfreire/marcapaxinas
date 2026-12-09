# Hardening: findings from the architecture review

Work list for the `fix/consistency` branch (M7 in `PLAN.md`), from an architecture analysis and three read-only reviews (spoilers and authorization, security and operations, architecture and consistency) of `main` at `b7a0fd0`, 2026-12-09. The maintainer's decisions are in `PLAN.md` (Decisions, 2026-12-09) and folded in below.

What the reviews found sound: no spoiler leak (content past progress, deleted text, blind ratings, vote secrecy, notifications and pushes); all 52 Server Actions re-check the session, ownership, cross-book ids, and vote phases inside the transaction; peeking blocks writes on the server too; Server Actions reject a foreign `Origin` (Next's docs; a missing one passes and `SameSite=Lax` covers it); writes inside `db.transaction()` go only through `tx`; every page renders in `Suspense`; no hardcoded copy or raw colours; no module-level import cycles.

Line numbers drift: find each item by its symbol. Tick an item in the commit that fixes it, with the commit's subject in mind for the next session.

## 1. Bugs and decided behaviour

- [x] **Club time zone everywhere** (F13). `currentMonth()` / `currentWallTime()` in `lib/data.ts` use the server's zone (UTC on Vercel and in Docker), while meetups and deadlines are in `club.timeZone`: on the 1st, "this month" is last month until 01:00/02:00 in Madrid, and a meetup turns past an hour or two late. Home mixes both. Use `instantToWall(new Date(), club.timeZone)` (`lib/zoned.ts`), already used by `lib/ratings.ts` and `lib/notify-due.ts`; one way to get "now" (today there are four: `renderNow()`, these two, and `connection()` + `new Date()` by hand in votes, club and the shell); drop the comment in `lib/home.ts` that describes the drift.
- [x] **`revalidatePath` before `redirect`** in `deleteCharacter` and `mergeCharacter` (F09). The other five actions that redirect without it (join, login link, language, logout, leave) change cookies, which already invalidates the client cache: write that exception in `CLAUDE.md`. Pick one form of the path (`"/[lang]"` or `` `/${lang}` ``).
- [x] **Merging characters confirms** (R3-15) in a red `Confirm`: «X»'s takes move to «Y» and «X» goes; it can't be undone. `AuthorControls`' delete box reuses `Confirm`'s classes instead of copying them.
- [x] **Typed form error codes** (R3-02). `FormState<E>` lists the errors an action returns and `ComposeForm` needs a message for each (`Record<E | "invalidForm", string>`), so a missing one fails to compile: it found the reflection form showing "check the marked fields" for `saveFailed`, and character and quote forms without `positionBeforeParent`. `fixSuggestion` returns `suggestionGone` for a withdrawn suggestion and `notAllowed` for someone else's (it said "only admins" for both). The words differ on purpose where the messages do (`forbidden` = admins only, `notAllowed` = not yours, `notManager` = the book's creator or an admin; `saveFailed` for edits without field marks), so they stay.
- [ ] **The other forms' error codes**: `AuthorControls` (edit and delete actions), and the book, club, vote, join, login and push forms still map codes by hand with a fallback; type their actions too.
- [x] **Leaving a book doesn't reveal blind ratings for the leaver** (R1-03). If the only club reader left to rate leaves, the reveal happens at once and they see the scores without rating. Re-check the reveal on leaving only when the leaver had rated; otherwise the deadline or an admin reveals.
- [x] **"Club is quiet" counts final reflections** (F02). `clubQuiet` in `lib/notify-due.ts` counts your own writing (kept) but not reflections.
- [x] **A suggestion shows "edited"** (R3-17): `suggestions.edited_at` is written and never read.
- [x] **Quotes store `page` only on chapter books**, like notes (R1-04).
- [x] **Docker first start** (R2-02). After `git clone`, `./data` doesn't exist; Docker creates it as root and the `node` user can't create the database. Create it in the image or document `mkdir data` (checked with a real container: `Permission denied`). Fixed by `scripts/docker-start.sh`: it starts as root, hands `/app/data` to `node` and runs again as `node` with `setpriv` (no new privileges), then `exec`s Next, which also makes Node PID 1 so `docker stop` takes 0.2 s instead of 10 (half of R2-10).

## 2. Structure, without behaviour changes

- [x] **One spoiler predicate** (F01). The rule `position <= progress` is written by hand in about 20 places: `lib/discussion.ts`, `lib/news.ts`, `lib/unlock.ts` (`inRange`, the seed), `lib/notify.ts` (`readersAt`, mirrored), `lib/notify-due.ts` (raw SQL), `lib/reflections.ts` (in JS), `lib/shelf.ts`, `lib/book-page.tsx` and `sawUpTo` in `app/[lang]/actions.ts` (effective progress with peeking, twice), and JS checks in the character and note actions. All correct today. `lib/spoilers.ts`: `visibleAt(column, progress)`, `unlockedBetween(column, from, to)`, `effectiveProgress(reading)`, used everywhere and unit-tested.
- [x] **Rating reveal out of the route** (F05). `lib/notify-due.ts` imports `app/[lang]/books/[id]/rating/reveal.ts`, which 9 files in 6 folders import. Move `reveal.ts` and `state.ts` to `lib/` (with `monthStartsAt` beside `monthEndsAt`); the route keeps its actions and `parts.tsx`.
- [x] **Shared components out of routes** (F06). `components/confirm.tsx` imports `CancelButton` from `app/[lang]/club/`; `votes/new/vote-form.tsx` imports `MonthField` and `MeetingAtField` from `books/new/`; `rating/parts.tsx` imports `ScrollToHash` from `reflections/`. Move them to `components/`.
- [x] **Layer rule** (F07, R3-20). `components/` importing Server Actions from routes is accepted (write it in `CLAUDE.md`); an ESLint `no-restricted-imports` rule keeps `lib/` from importing `app/`.
- [x] **UI out of `lib/book-page.tsx`** (R3-03): its 7 components to `components/book/`; `bookPage()` and `memberPage()` stay in `lib/`.
- [x] **One `Db` type** (F03): copied in `lib/books.ts`, `lib/votes.ts`, `lib/club-reading.ts`, `rating/state.ts` (and `Tx` in `lib/members.ts`). Export `Db` and a read-only `ReadDb` (`Pick<…, "select">`, as in `lib/cloth.ts`) from `db/index.ts`.
- [x] **One name per reader type** (F04): `Reader` in `lib/home.ts` was `TimelineReader`, which it uses now; the one in `lib/discussion-actions.ts` is `BookViewer` (not `Writer`: `readerFor` returns non-readers too).
- [x] **`parseForm`** (F10). 14 `.parse()` calls throw (a 500) on forged input where the other 44 use `safeParse` and return a form error; in `deleteCharacter`/`mergeCharacter` it runs before the session check. A helper in `lib/forms.ts` built on `formValues` (today there are three ways to read `FormData`), and the `own()` pattern from `reflections/actions.ts` for bound ids (`ownQuote`, `ownTake`, `editNote`, `deleteNote`).
- [x] **Unit tests with Vitest** (F08) in `pnpm check` (`pnpm test:unit`, `tests/unit/`): the spoiler helpers (the SQL they write), `votePhase` and `stampValues`, the club's wall time (the 1st in Madrid, daylight saving, impossible dates), a book's month, `ratingDeadline`, `formatMeetingWith` against `formatMeeting` in the three languages, `negotiateLocale`, `pickCloth`. `server-only` is aliased to an empty module and `db/` gets an in-memory database instead of moving the functions out. To add: unlock ranges and anything pure that a bug touches.
- [x] **Single sources of truth** (R3-06 to R3-09): closed lists (locales, notification categories, tabs, content kinds; done: `locales` from `i18n/config.ts` in the schema, `notifyCategories` in `lib/notify-text.ts` for prefs, their form and `getPrefs`, `bookTabs` in the schema for tabs, visits and the unlock link), length limits and date regexes outside `limits` (`db/schema.ts`; done: `fieldLimits` in `lib/limits.ts`, `monthSchema` and `wallTimeSchema` in `lib/forms.ts`), rules written in both page and action (3 members to vote, the edit window; done: `MIN_VOTE_MEMBERS`, `mayWithdraw`, `withinEditWindow`, `isLonely`), copied queries (named readers of a book, `sawUpTo`; done: `getClub()` for the club row outside `vapidKeys`, `readersOf` in `notifyRevealed`, `getReading` in `setProgress`, the login link's queries in `lib/auth.ts`, `readersByBook` for Home's and the Club's cards, `namesOf` for pickers, `getCharacter` in the take actions).
- [x] **Copied UI** (R3-04, R3-13): `cardClass`, the section header, `readers()` and the id hash between Home, Books and Club; `ShelfTabs` vs `Tabs`, which claim to match and no longer do. Now `components/book-card.tsx` (`checkoutCardClass`, `BookCardHeader`, `readerCount`), `Section` in `components/blocks.tsx`, `idHash` from `lib/cloth.ts`, and `indexTabClass` for both tab rows (the shelves' tabs gain the book tabs' narrower padding under 360px).
- [x] **Dictionaries** (R3-05, R3-14, R3-16): one plural shape (14 `xOne`/`xOther` pairs vs 25 `{one, other}`); dead key `shelf.empty`; Client Components get the keys they use, not whole sections (`VoteForm` gets about 85). Every count is `{ one, other }` through `plural(copy, count, params)`; `pick(section, keys)` in `i18n/config.ts` sends `VoteForm` and Me's push parts only their keys (the prop types name them). Small sections (`common`, `units`, `login`, `join`) and ones a form uses nearly whole (`book`, `club`) still go whole.
- [x] **Small consistency** (F12, R3-10, R3-11, R3-17, R3-18, R3-19): push's default locale `"es"` vs `defaultLocale`; people sorted three ways (two `Intl.Collator`s and bytes in SQL; done: `byName(locale)` in `lib/format.ts` for every list of people); the request origin computed twice; dead exports (`hasReflection`, `getMyPositions`, `ReflectionView`) and needless ones; four `"use server"` files not named `actions.ts`; parallel reads inside a transaction follow two rules. Done: `defaultLocale` for push; `requestOrigin()` in `lib/origin.ts` for the invite link and the push contact; the three dead exports gone and nine internal ones unexported; `reading-actions.ts` and `seen-actions.ts`, and `idSchema` (now in `lib/forms.ts`) for every id, the vote page's route param included; reads on a transaction one at a time (`clothNeighbours`; rule in `CLAUDE.md`).
- [x] **Build-only packages out of `dependencies`** (R3-01): `shadcn` (the whole CLI, 193 of 326 production packages) and `tw-animate-css` are only CSS imports compiled at build time.

## 3. Operations

- [ ] **Clock errors are logged** (R2-09): `runDue` and push failures are swallowed by `.catch(() => {})` (`instrumentation.ts`, `notifications/actions.ts`, `lib/notify.ts`, `components/due-tick.tsx`); `notifyOrThrow` exists but every caller swallows it.
- [ ] **N+1 queries** (F17): `clubQuiet` (one query per book and per reader), `waitingRaters` (three per book on every Home render), `shelfCards`, `store()` per recipient, `savePushSubscription`. Each is a network round trip on Turso.
- [x] **Login links** (F16): delete a link when it's used (`DELETE … RETURNING` instead of `UPDATE used_at`) and purge expired ones in the daily job.
- [ ] **Reminder deduplication survives the 30-day purge** (R2-07): today a "rate it" reminder can repeat.
- [ ] **Service worker opens only same-origin URLs** (R2-08).
- [ ] **Security headers** (R2-04): `frame-ancestors`/`X-Frame-Options`, `nosniff`, `Referrer-Policy`, no `X-Powered-By`. No nonce CSP (it would make every page dynamic).
- [ ] **Docker** (R2-03, R2-10, R2-11, R2-13): publish on `127.0.0.1:3000` behind the HTTPS proxy; `exec` so Node gets `SIGTERM`; log rotation; hot backup without `sqlite3` on the host and a restore procedure; base image pinned by digest, actions by SHA.
- [ ] **Vercel migrates before building** (R2-12): document that a failed build leaves the database migrated, or reorder.
- [ ] **Foreign keys** (R1-05): deletes rely on `ON DELETE CASCADE`; `PRAGMA foreign_keys` is on in local libSQL, unverified on Turso. Verify, and set it if needed.

## 4. Features (M7 slices, each with both reviews)

- [ ] **Rotating invite code** (R1-01, R2-05): see M7.
- [ ] **Unique member names** (R2-06): see M7.
- [ ] **Former members and "Delete for good"** (R2-14): see M7.
- [ ] **Error page** (F11): see M7.
- [ ] **`CRON_SECRET`** (F15): see M7.
- [ ] **`PLAN.md` Status down to about ten lines** (F18), when M7 ends.

## Not doing

- Session expiry and "log out other devices" (F14): a club of friends, nothing sensitive shared (Decisions, 2026-12-09).
- Shortening a book reveals the position of the furthest thing ahead of the editor (R1-02): accepted (Decisions, 2026-12-09).
