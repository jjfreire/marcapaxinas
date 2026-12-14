// One deployment = one club. Every member of the instance belongs to it.
//
// Spoiler rule (the core of the app): every note, reply, character and
// quote has a `position` in the book (a chapter, a page or a percentage,
// depending on the book's `anchorUnit`). A member only sees it once their
// own progress on that book is >= that position. Filter in the query,
// never in the client.

import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// Relative: drizzle-kit reads this file without the app's path aliases.
import { locales } from "../i18n/config";

export const anchorUnits = ["chapter", "page", "percent"] as const;
// A book's tabs, in the order shown: news dots, visits and the unlock
// notice's link are per tab.
export const bookTabs = ["notes", "characters", "quotes"] as const;
export type BookTab = (typeof bookTabs)[number];
export const revealCauses = ["all", "deadline", "admin"] as const;
// A book's binding cloth on the shelf (2026-12-02), in this order: the
// backfill of migration 0012 deals them out cyclically in it.
export const cloths = ["granate", "botella", "marino", "tabaco", "pizarra", "ocre", "papel"] as const;
// Who can add books to the club (decided 2026-11-25).
export const bookAdders = ["everyone", "admins"] as const;

// Length limits for what members write (decided 2026-11-25). Enforced by
// Zod in the Server Actions and by CHECKs here.
export const limits = { note: 2000, take: 1000, quote: 600, characterName: 80, suggestionReason: 500, reflection: 3000 } as const;

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const timestamp = (name: string) => integer(name, { mode: "timestamp" });

const createdAt = () =>
  timestamp("created_at")
    .notNull()
    .default(sql`(unixepoch())`);

// The club's settings: a single row (id = 1), edited by admins in the app.
export const club = sqliteTable(
  "club",
  {
    id: integer("id").primaryKey().default(1),
    name: text("name").notNull(),
    // Default for new books; each book keeps its own (see books.anchorUnit).
    anchorUnit: text("anchor_unit", { enum: anchorUnits })
      .notNull()
      .default("chapter"),
    // How long after posting a note, reply or quote its author may edit it.
    // The UI says so next to the edit button.
    editWindowMinutes: integer("edit_window_minutes").notNull().default(10),
    // Who adds books: every member, or only admins. A book's creator and
    // admins can always edit or delete it.
    booksAddedBy: text("books_added_by", { enum: bookAdders }).notNull().default("everyone"),
    // IANA name ("Europe/Madrid"). Deadlines with a time (votes) close at
    // the club's hour: the server may run on UTC (decided 2026-11-27). A
    // new club takes its creator's browser zone.
    timeZone: text("time_zone").notNull().default("Europe/Madrid"),
    // Web Push (M5): the VAPID key pair, generated on first use, and the
    // app's origin, used as the keys' contact ("subject"). No config.
    vapidPublicKey: text("vapid_public_key"),
    vapidPrivateKey: text("vapid_private_key"),
    pushSubject: text("push_subject"),
    // The invite link's code once it has changed (M7, decided 2026-12-09):
    // on every removal and on an admin's demand. Until then, INVITE_CODE.
    // Stored as is: admins see and copy the link (lib/invite.ts).
    inviteCode: text("invite_code"),
    createdAt: createdAt(),
  },
  (t) => [check("club_single_row", sql`${t.id} = 1`)],
);

export const members = sqliteTable("members", {
  id: id(),
  name: text("name").notNull(),
  // Short visual identifier shown next to the name, e.g. an emoji.
  avatar: text("avatar"),
  isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
  // Null means "use the browser's language".
  locale: text("locale", { enum: locales }),
  createdAt: createdAt(),
  // Set when an admin removes them or they leave (decided 2026-11-26). The
  // row stays, so what they wrote keeps their name; they lose access and
  // drop out of every list of members and readers. Never delete a member
  // row: notes, takes, quotes and progress cascade with it. "Delete for
  // good" (2026-12-09) empties the name and avatar instead (lib/names.ts).
  removedAt: timestamp("removed_at"),
});

// Login is by invite link, not email: no SMTP needed to self-host.
// One session per device. Only hashes of tokens are stored.
export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
  lastSeenAt: timestamp("last_seen_at"),
});

// One-time links to log in on a new device, created from a device that
// already has a session.
export const loginLinks = sqliteTable("login_links", {
  tokenHash: text("token_hash").primaryKey(),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: createdAt(),
});

export const books = sqliteTable(
  "books",
  {
    id: id(),
    title: text("title").notNull(),
    author: text("author").notNull(),
    // The month the club reads it, as "YYYY-MM".
    month: text("month").notNull(),
    pickedBy: text("picked_by").references(() => members.id, {
      onDelete: "set null",
    }),
    // Who added it to the app (null for books added before M3, or if that
    // member was removed): they and admins may edit or delete it.
    createdBy: text("created_by").references(() => members.id, {
      onDelete: "set null",
    }),
    // Copied from club.anchorUnit when the book is created, so changing
    // the club setting never reinterprets an existing book's positions.
    anchorUnit: text("anchor_unit", { enum: anchorUnits }).notNull(),
    // Positions go from 1 to `length`: number of chapters, number of
    // pages, or 100 for percent.
    length: integer("length").notNull(),
    // Local wall-clock time of the meetup, "YYYY-MM-DDTHH:mm" (what an
    // <input type="datetime-local"> gives). The club meets in one place,
    // so no time zone is stored.
    meetingAt: text("meeting_at"),
    meetingPlace: text("meeting_place"),
    // Blind ratings stay hidden until everyone has rated or this is set.
    ratingsRevealedAt: timestamp("ratings_revealed_at"),
    // Why they were revealed (2026-12-02): every club rater rated ("all"),
    // the deadline passed ("deadline": undone if the deadline moves back
    // to the future), or an admin did ("admin"). Null while blind. A
    // reveal can be undone (blind again) except an "all" one.
    ratingsRevealCause: text("ratings_reveal_cause", { enum: revealCauses }),
    // Its binding cloth (2026-12-02): picked once at creation, different
    // from the two books before it and the one after (lib/cloth.ts),
    // never changed by an edit. It marks the book's identity only: its
    // spine, its shelf card, its page's header.
    cloth: text("cloth", { enum: cloths }).notNull().default("papel"),
    createdAt: createdAt(),
  },
  (t) => [check("books_length_positive", sql`${t.length} >= 1`)],
);

// How far each member has read: the last position they finished.
// 0 = not started.
//
// A row also means "this member reads this book" (they joined it, or
// marked progress): they appear on its progress board and can write in
// it. Leaving sets `leftAt` and keeps the position, so what they could
// already see stays visible and what they wrote stays.
export const progress = sqliteTable(
  "progress",
  {
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    updatedAt: createdAt(),
    leftAt: timestamp("left_at"),
    // When they first joined (rejoining keeps it): a book is a club
    // reading if at least 2 joined by the end of its month (2026-11-27).
    // The app sets it; the SQL default (0, "always") only exists because
    // SQLite can't add a column with a non-constant default, and
    // migration 0010 seeds the readers that were there.
    joinedAt: timestamp("joined_at")
      .notNull()
      .default(sql`0`)
      .$defaultFn(() => new Date()),
    // When their progress reached the book's end (cleared if it goes
    // back): where the book stands on their own shelf.
    finishedAt: timestamp("finished_at"),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.bookId] })],
);

// Thoughts while reading, and replies to them (one level deep: a reply's
// parent is always a top-level note).
//
// A reply is anchored to its author's progress when they wrote it, which
// is >= the parent's position (they could see the parent). So a reader
// may see a note but not all of its replies yet.
//
// Deleting is soft: the body is overwritten with NULL and `deletedAt` is
// set, so the thread keeps its shape ("deleted note") and replies stay
// until their own authors delete them.
export const notes = sqliteTable(
  "notes",
  {
    id: id(),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    parentId: text("parent_id").references((): AnySQLiteColumn => notes.id, {
      onDelete: "cascade",
    }),
    position: integer("position").notNull(),
    // Optional page in the author's own edition, shown as a hint
    // ("ch. 7, p. 85 in their edition") when anchoring by chapter.
    page: integer("page"),
    body: text("body"),
    createdAt: createdAt(),
    editedAt: timestamp("edited_at"),
    deletedAt: timestamp("deleted_at"),
  },
  (t) => [
    index("notes_book_position").on(t.bookId, t.position),
    index("notes_parent").on(t.parentId),
    check(
      "notes_body_iff_not_deleted",
      sql.raw(`("deleted_at" IS NULL) = ("body" IS NOT NULL)`),
    ),
    check("notes_body_length", sql.raw(`length("body") <= ${limits.note}`)),
    check("notes_position_nonnegative", sql.raw(`"position" >= 0`)),
  ],
);

// Anyone can add one. A name is rejected only if the adder can already
// see a character with that name (ignoring case): checking hidden ones
// would spoil them, so hidden twins can exist until an admin merges them.
export const characters = sqliteTable(
  "characters",
  {
    id: id(),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // `name` trimmed and lowercased (see lib/discussion.ts): what makes two
    // characters "the same name". A column, because drizzle-kit can't
    // generate an index on lower(name) for SQLite.
    nameKey: text("name_key").notNull(),
    // Where the character appears: hidden from members who haven't got there.
    position: integer("position").notNull(),
    createdBy: text("created_by").references(() => members.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    index("characters_book_name_key").on(t.bookId, t.nameKey),
    check("characters_name_length", sql.raw(`length("name") <= ${limits.characterName}`)),
    check("characters_position_nonnegative", sql.raw(`"position" >= 0`)),
  ],
);

// A member's opinion of a character at a given point of the book.
// Several per member, so opinions can evolve as the book goes on.
// Nobody replies to takes, so deleting one removes it.
export const characterTakes = sqliteTable(
  "character_takes",
  {
    id: id(),
    characterId: text("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt(),
    editedAt: timestamp("edited_at"),
  },
  (t) => [
    index("character_takes_character_position").on(t.characterId, t.position),
    check("character_takes_body_length", sql.raw(`length("body") <= ${limits.take}`)),
  ],
);

// Nobody replies to quotes either: deleting one removes it.
export const quotes = sqliteTable(
  "quotes",
  {
    id: id(),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    page: integer("page"),
    text: text("text").notNull(),
    createdAt: createdAt(),
    editedAt: timestamp("edited_at"),
  },
  (t) => [
    index("quotes_book_position").on(t.bookId, t.position),
    check("quotes_text_length", sql.raw(`length("text") <= ${limits.quote}`)),
  ],
);

// A member who doesn't read a book chose to see all of it, spoilers
// included, after confirming (decided 2026-11-25). While the row exists
// their pages show the book as if they had finished it; they still can't
// write in it. Joining the book removes the row.
export const spoilerPeeks = sqliteTable(
  "spoiler_peeks",
  {
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.bookId] })],
);

// Blind ratings, 1–10 (M6, 2026-11-27). Hidden until the book's
// `ratingsRevealedAt`: set when every club reader (lib/club-reading.ts)
// has rated, the deadline passed, or by an admin. Ratings given after
// that are `later` (a late reader's), shown apart. A reveal can be undone
// (2026-12-02): the club raters' later ones then count with the club again.
export const ratings = sqliteTable(
  "ratings",
  {
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    score: integer("score").notNull(),
    later: integer("later", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.memberId, t.bookId] }),
    check("ratings_score_range", sql`${t.score} BETWEEN 1 AND 10`),
  ],
);

// M5 votes (decided 2026-11-25, details 2026-11-27). An admin opens one
// for a month; members put forward one book each until `suggestUntil`
// (the call), then stamp 3-2-1 until `voteUntil`. Deadlines are instants:
// the form's day and time are read in the club's time zone. Closing a
// phase early moves its deadline to now. Stamps stay hidden until the
// vote closes; then an admin confirms the winner, which creates the
// month's book (`bookId`).
export const votes = sqliteTable(
  "votes",
  {
    id: id(),
    // "YYYY-MM": the month the winner will be read.
    month: text("month").notNull(),
    suggestUntil: timestamp("suggest_until").notNull(),
    voteUntil: timestamp("vote_until").notNull(),
    createdBy: text("created_by").references(() => members.id, { onDelete: "set null" }),
    cancelledAt: timestamp("cancelled_at"),
    // The book the confirmed winner became. If that book is deleted later,
    // the vote stays done (`confirmedAt`).
    bookId: text("book_id").references(() => books.id, { onDelete: "set null" }),
    confirmedAt: timestamp("confirmed_at"),
    // A second round (2026-12-13): a vote among the books still tied in
    // this one, opened by an admin instead of picking one. Voting starts at
    // once (`suggestUntil` is when it was opened). While it isn't
    // cancelled, the first round is over and waits for nothing.
    runoffOf: text("runoff_of").references((): AnySQLiteColumn => votes.id),
    createdAt: createdAt(),
  },
  (t) => [
    index("votes_month").on(t.month),
    index("votes_runoff_of").on(t.runoffOf),
    check("votes_deadlines_in_order", sql.raw(`"vote_until" >= "suggest_until"`)),
  ],
);

// One per member and vote, a candidate straight away. Its author fixes
// the title and author within the club's edit window and may withdraw it
// while the call is open; admins may withdraw any during the call.
// Withdrawing deletes the row. `anonymous` hides the name until the vote
// closes (the form says it is revealed then).
export const suggestions = sqliteTable(
  "suggestions",
  {
    id: id(),
    voteId: text("vote_id")
      .notNull()
      .references(() => votes.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    author: text("author").notNull(),
    // The club's unit when it was suggested, which the book keeps if it
    // wins (the club setting may change mid-vote), and the length in it;
    // null when anchoring by %.
    anchorUnit: text("anchor_unit", { enum: anchorUnits }).notNull(),
    length: integer("length"),
    reason: text("reason"),
    anonymous: integer("anonymous", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
    editedAt: timestamp("edited_at"),
  },
  (t) => [
    uniqueIndex("suggestions_vote_member").on(t.voteId, t.memberId),
    check("suggestions_reason_length", sql.raw(`length("reason") <= ${limits.suggestionReason}`)),
    check("suggestions_length_positive", sql.raw(`"length" IS NULL OR "length" >= 1`)),
  ],
);

// A member's stamps on a vote: each value (3, 2, 1, or fewer with few
// candidates) once, each on a different candidate.
export const stamps = sqliteTable(
  "stamps",
  {
    voteId: text("vote_id")
      .notNull()
      .references(() => votes.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    suggestionId: text("suggestion_id")
      .notNull()
      .references(() => suggestions.id, { onDelete: "cascade" }),
    points: integer("points").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.voteId, t.memberId, t.points] }),
    uniqueIndex("stamps_vote_member_suggestion").on(t.voteId, t.memberId, t.suggestionId),
    check("stamps_points_range", sql.raw(`"points" BETWEEN 1 AND 3`)),
  ],
);

// M5 "new" marks (decided 2026-11-27): when a member last opened a book's
// tab. What others wrote after `since` shows as new. `seenAt` moves on
// every visit; `prevSeenAt` keeps the visit before, so browsing from the
// index into a chapter within one sitting (30 minutes) keeps the marks.
export const tabVisits = sqliteTable(
  "tab_visits",
  {
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    tab: text("tab", { enum: bookTabs }).notNull(),
    seenAt: timestamp("seen_at").notNull(),
    prevSeenAt: timestamp("prev_seen_at"),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.bookId, t.tab] })],
);

// M5 notifications (decided 2026-11-27). Every notification a member is
// sent lands here (the bell), and goes out by push to their devices too.
// It stores a kind and its parameters, not text, so it reads in the
// viewer's language; nothing anyone wrote is ever in it (book titles and
// names yes). Book news collapses: while unread, one row per book counts
// up (`collapseKey`). Reminders carry a `dedupeKey`, so the daily job can
// run any number of times (claimed in notification_events, which outlives
// the row). Kept 30 days.
export const notificationKinds = [
  "bookNews",
  "reply",
  "voteOpened",
  "votingStarted",
  "voteResults",
  "winnerConfirmed",
  "bookAdded",
  "meetupChanged",
  "meetupToday",
  "suggestTomorrow",
  "voteTomorrow",
  "progressStale",
  "clubQuiet",
  "ratingsRevealed",
  "rateFinished",
  "rateTomorrow",
] as const;

export const notifications = sqliteTable(
  "notifications",
  {
    id: id(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: notificationKinds }).notNull(),
    // JSON: titles, names, months, dates; never content.
    params: text("params").notNull().default("{}"),
    // Where it leads, without the language prefix ("/books/…").
    href: text("href").notNull(),
    collapseKey: text("collapse_key"),
    dedupeKey: text("dedupe_key"),
    count: integer("count").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at")
      .notNull()
      .default(sql`(unixepoch())`),
    readAt: timestamp("read_at"),
  },
  (t) => [
    index("notifications_member_updated").on(t.memberId, t.updatedAt),
    uniqueIndex("notifications_dedupe").on(t.dedupeKey),
  ],
);

// A device that turned push on: where its browser's push service takes
// our messages, and the keys to encrypt them for it. Tied to the session
// it was turned on in: logging out (or being removed) on that device
// stops its pushes.
export const pushSubscriptions = sqliteTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  sessionHash: text("session_hash")
    .notNull()
    .references(() => sessions.tokenHash, { onDelete: "cascade" }),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: createdAt(),
});

// What a member wants to be told about, for the bell and push alike. No
// row: everything on.
export const notificationPrefs = sqliteTable("notification_prefs", {
  memberId: text("member_id")
    .primaryKey()
    .references(() => members.id, { onDelete: "cascade" }),
  news: integer("news", { mode: "boolean" }).notNull().default(true),
  replies: integer("replies", { mode: "boolean" }).notNull().default(true),
  votes: integer("votes", { mode: "boolean" }).notNull().default(true),
  books: integer("books", { mode: "boolean" }).notNull().default(true),
  meetups: integer("meetups", { mode: "boolean" }).notNull().default(true),
  reminders: integer("reminders", { mode: "boolean" }).notNull().default(true),
});

// Events that notify the whole club once (voting started, results out, a
// day's reminders done): claimed by inserting the key, so only one run of
// the notifier sends them.
export const notificationEvents = sqliteTable("notification_events", {
  key: text("key").primaryKey(),
  createdAt: createdAt(),
});

// A final reflection on a book (decided 2026-11-27): one per member, once
// they've finished it, editable or deletable any time (ideas ripen after
// the meetup). It's about the whole book, so only members who finished it
// (or chose to see it all) read them: the spoiler rule at the book's end.
export const reflections = sqliteTable(
  "reflections",
  {
    id: id(),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
    editedAt: timestamp("edited_at"),
  },
  (t) => [
    uniqueIndex("reflections_book_member").on(t.bookId, t.memberId),
    check("reflections_body_length", sql.raw(`length("body") <= ${limits.reflection}`)),
  ],
);
