// One deployment = one club. Every member of the instance belongs to it.
//
// Spoiler rule (the core of the app): anything anchored to a milestone
// (notes, character takes, quotes) is only shown to a member whose
// progress on that book has reached that milestone's position.

import { sql } from "drizzle-orm";
import {
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = () =>
  integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`);

export const members = sqliteTable("members", {
  id: id(),
  name: text("name").notNull(),
  // Short visual identifier shown next to the name, e.g. an emoji.
  avatar: text("avatar"),
  isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
  // "gl" | "es" | "en"; null means "use the browser's language".
  locale: text("locale", { enum: ["gl", "es", "en"] }),
  createdAt: createdAt(),
});

// Login is by invite link, not email: no SMTP needed to self-host.
// We store only a hash of the session token.
export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp" }),
});

export const books = sqliteTable("books", {
  id: id(),
  title: text("title").notNull(),
  author: text("author").notNull(),
  // The month the club reads it, as "YYYY-MM".
  month: text("month").notNull(),
  pickedBy: text("picked_by").references(() => members.id, {
    onDelete: "set null",
  }),
  meetingAt: integer("meeting_at", { mode: "timestamp" }),
  meetingPlace: text("meeting_place"),
  // Blind ratings stay hidden until everyone has rated or this is set.
  ratingsRevealedAt: integer("ratings_revealed_at", { mode: "timestamp" }),
  createdAt: createdAt(),
});

// The checkpoints a book is split into ("Cap. 1–5", "50%", ...).
export const milestones = sqliteTable(
  "milestones",
  {
    id: id(),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    label: text("label").notNull(),
  },
  (t) => [uniqueIndex("milestones_book_position").on(t.bookId, t.position)],
);

// How far each member has read: the last milestone they reached.
export const progress = sqliteTable(
  "progress",
  {
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    milestoneId: text("milestone_id")
      .notNull()
      .references(() => milestones.id, { onDelete: "cascade" }),
    updatedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.bookId] })],
);

// Free-form thoughts while reading, anchored to where you were.
export const notes = sqliteTable("notes", {
  id: id(),
  bookId: text("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  milestoneId: text("milestone_id")
    .notNull()
    .references(() => milestones.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

export const characters = sqliteTable("characters", {
  id: id(),
  bookId: text("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  // Where the character appears: hidden from members who haven't got there.
  milestoneId: text("milestone_id")
    .notNull()
    .references(() => milestones.id, { onDelete: "cascade" }),
  createdBy: text("created_by").references(() => members.id, {
    onDelete: "set null",
  }),
  createdAt: createdAt(),
});

// A member's opinion of a character at a given point of the book.
// Several per member, so opinions can evolve as the book goes on.
export const characterTakes = sqliteTable("character_takes", {
  id: id(),
  characterId: text("character_id")
    .notNull()
    .references(() => characters.id, { onDelete: "cascade" }),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  milestoneId: text("milestone_id")
    .notNull()
    .references(() => milestones.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

export const quotes = sqliteTable("quotes", {
  id: id(),
  bookId: text("book_id")
    .notNull()
    .references(() => books.id, { onDelete: "cascade" }),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  milestoneId: text("milestone_id")
    .notNull()
    .references(() => milestones.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  page: integer("page"),
  createdAt: createdAt(),
});

export const ratings = sqliteTable(
  "ratings",
  {
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    score: integer("score").notNull(), // 1–10
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.bookId] })],
);
