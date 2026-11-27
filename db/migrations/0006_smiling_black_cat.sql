CREATE TABLE `stamps` (
	`vote_id` text NOT NULL,
	`member_id` text NOT NULL,
	`suggestion_id` text NOT NULL,
	`points` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`vote_id`, `member_id`, `points`),
	FOREIGN KEY (`vote_id`) REFERENCES `votes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`suggestion_id`) REFERENCES `suggestions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "stamps_points_range" CHECK("points" BETWEEN 1 AND 3)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stamps_vote_member_suggestion` ON `stamps` (`vote_id`,`member_id`,`suggestion_id`);--> statement-breakpoint
CREATE TABLE `suggestions` (
	`id` text PRIMARY KEY NOT NULL,
	`vote_id` text NOT NULL,
	`member_id` text NOT NULL,
	`title` text NOT NULL,
	`author` text NOT NULL,
	`anchor_unit` text NOT NULL,
	`length` integer,
	`reason` text,
	`anonymous` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`edited_at` integer,
	FOREIGN KEY (`vote_id`) REFERENCES `votes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "suggestions_reason_length" CHECK(length("reason") <= 500),
	CONSTRAINT "suggestions_length_positive" CHECK("length" IS NULL OR "length" >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `suggestions_vote_member` ON `suggestions` (`vote_id`,`member_id`);--> statement-breakpoint
CREATE TABLE `votes` (
	`id` text PRIMARY KEY NOT NULL,
	`month` text NOT NULL,
	`suggest_until` integer NOT NULL,
	`vote_until` integer NOT NULL,
	`created_by` text,
	`cancelled_at` integer,
	`book_id` text,
	`confirmed_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "votes_deadlines_in_order" CHECK("vote_until" >= "suggest_until")
);
--> statement-breakpoint
CREATE INDEX `votes_month` ON `votes` (`month`);--> statement-breakpoint
ALTER TABLE `club` ADD `time_zone` text DEFAULT 'Europe/Madrid' NOT NULL;