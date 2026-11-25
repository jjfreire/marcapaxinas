PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`book_id` text NOT NULL,
	`member_id` text NOT NULL,
	`parent_id` text,
	`position` integer NOT NULL,
	`page` integer,
	`body` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`edited_at` integer,
	`deleted_at` integer,
	FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`parent_id`) REFERENCES `notes`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "notes_body_iff_not_deleted" CHECK(("deleted_at" IS NULL) = ("body" IS NOT NULL)),
	CONSTRAINT "notes_body_length" CHECK(length("body") <= 2000),
	CONSTRAINT "notes_position_nonnegative" CHECK("position" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_notes`("id", "book_id", "member_id", "parent_id", "position", "page", "body", "created_at", "edited_at", "deleted_at") SELECT "id", "book_id", "member_id", "parent_id", "position", "page", "body", "created_at", "edited_at", "deleted_at" FROM `notes`;--> statement-breakpoint
DROP TABLE `notes`;--> statement-breakpoint
ALTER TABLE `__new_notes` RENAME TO `notes`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `notes_book_position` ON `notes` (`book_id`,`position`);--> statement-breakpoint
CREATE INDEX `notes_parent` ON `notes` (`parent_id`);--> statement-breakpoint
CREATE TABLE `__new_characters` (
	`id` text PRIMARY KEY NOT NULL,
	`book_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`position` integer NOT NULL,
	`created_by` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "characters_name_length" CHECK(length("name") <= 80),
	CONSTRAINT "characters_position_nonnegative" CHECK("position" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_characters`("id", "book_id", "name", "name_key", "position", "created_by", "created_at") SELECT "id", "book_id", "name", lower(trim("name")), "position", "created_by", "created_at" FROM `characters`;--> statement-breakpoint
DROP TABLE `characters`;--> statement-breakpoint
ALTER TABLE `__new_characters` RENAME TO `characters`;--> statement-breakpoint
CREATE UNIQUE INDEX `characters_book_name_key` ON `characters` (`book_id`,`name_key`);--> statement-breakpoint
CREATE TABLE `__new_character_takes` (
	`id` text PRIMARY KEY NOT NULL,
	`character_id` text NOT NULL,
	`member_id` text NOT NULL,
	`position` integer NOT NULL,
	`body` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`edited_at` integer,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "character_takes_body_length" CHECK(length("body") <= 1000)
);
--> statement-breakpoint
INSERT INTO `__new_character_takes`("id", "character_id", "member_id", "position", "body", "created_at", "edited_at") SELECT "id", "character_id", "member_id", "position", "body", "created_at", "edited_at" FROM `character_takes`;--> statement-breakpoint
DROP TABLE `character_takes`;--> statement-breakpoint
ALTER TABLE `__new_character_takes` RENAME TO `character_takes`;--> statement-breakpoint
CREATE INDEX `character_takes_character_position` ON `character_takes` (`character_id`,`position`);--> statement-breakpoint
CREATE TABLE `__new_quotes` (
	`id` text PRIMARY KEY NOT NULL,
	`book_id` text NOT NULL,
	`member_id` text NOT NULL,
	`position` integer NOT NULL,
	`page` integer,
	`text` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`edited_at` integer,
	FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "quotes_text_length" CHECK(length("text") <= 600)
);
--> statement-breakpoint
INSERT INTO `__new_quotes`("id", "book_id", "member_id", "position", "page", "text", "created_at", "edited_at") SELECT "id", "book_id", "member_id", "position", "page", "text", "created_at", "edited_at" FROM `quotes`;--> statement-breakpoint
DROP TABLE `quotes`;--> statement-breakpoint
ALTER TABLE `__new_quotes` RENAME TO `quotes`;--> statement-breakpoint
CREATE INDEX `quotes_book_position` ON `quotes` (`book_id`,`position`);