CREATE TABLE `tab_visits` (
	`member_id` text NOT NULL,
	`book_id` text NOT NULL,
	`tab` text NOT NULL,
	`seen_at` integer NOT NULL,
	`prev_seen_at` integer,
	PRIMARY KEY(`member_id`, `book_id`, `tab`),
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON UPDATE no action ON DELETE cascade
);
