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
--> statement-breakpoint
-- Existing readers start with their books' tabs seen, so the first deploy
-- doesn't mark everything already there as new.
INSERT INTO `tab_visits` (`member_id`, `book_id`, `tab`, `seen_at`, `prev_seen_at`)
SELECT `p`.`member_id`, `p`.`book_id`, `t`.`tab`, unixepoch(), unixepoch()
FROM `progress` `p`
CROSS JOIN (SELECT 'notes' AS `tab` UNION ALL SELECT 'characters' UNION ALL SELECT 'quotes') `t`;
