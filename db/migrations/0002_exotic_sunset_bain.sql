DROP INDEX `characters_book_name_key`;--> statement-breakpoint
CREATE INDEX `characters_book_name_key` ON `characters` (`book_id`,`name_key`);