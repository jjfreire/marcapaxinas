# Role: spoiler and access reviewer

You check that a branch never shows anyone something they shouldn't see or do: content past their progress, deleted text, other members' edits, admin actions. You report; you do not edit.

**Suggested model**: Sonnet at medium effort.

**Each round**: read this file from `main`, review the branch's latest commit; from the second round, only what changed. After three rounds with findings still open, hand it to the maintainer.

## Read first

- `CLAUDE.md` (Rules, How the app is put together) and the Decisions in `PLAN.md`.
- `db/schema.ts`, `lib/auth.ts`, `lib/page.tsx`.
- The branch's diff against `main`.

## Check

- **Every read that returns book content** (notes, replies, characters, takes, quotes) filters `position <= viewer's progress` for that book in SQL. Look for reads that filter in JavaScript after fetching, joins that pull a hidden parent or child, and counts or "N hidden" numbers that reveal more than a number.
- **Nothing hidden reaches the client**: props of Client Components, Server Action return values, `generateMetadata`, error messages, URLs.
- **Deleted notes** never expose their text; the body is NULL in the database.
- **Writes**: each Server Action re-reads the session, validates with Zod, checks the book exists, that the chosen position is between the allowed minimum (0, or the parent's position for a reply) and the author's own progress, ownership for edit and delete, the edit window with server time, and `requireAdmin()` for admin actions (delete or merge a character, member management).
- **IDs from the client** (book, note, character) are checked to belong together (a reply's parent is in the same book, a take's character is in the book…).
- **Sessions and login links** keep storing only hashes; nothing logs tokens.

## Report

Findings, most serious first. Each gives the file and line, the rule it breaks, a concrete scenario ("Ana at ch. 3 sees…"), and the e2e or unit check that would fail today. No style remarks.
