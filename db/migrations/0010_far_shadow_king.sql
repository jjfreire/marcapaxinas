ALTER TABLE `progress` ADD `joined_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `progress` ADD `finished_at` integer;--> statement-breakpoint
ALTER TABLE `ratings` ADD `later` integer DEFAULT false NOT NULL;--> statement-breakpoint
-- Existing readers start as joined in their book's month: their last
-- update if it was by the month's end, else the month's first day (UTC).
UPDATE `progress` SET `joined_at` = (
  SELECT CASE
    WHEN `progress`.`created_at` < unixepoch(`b`.`month` || '-01', '+1 month') THEN `progress`.`created_at`
    ELSE unixepoch(`b`.`month` || '-01')
  END
  FROM `books` `b` WHERE `b`.`id` = `progress`.`book_id`
);--> statement-breakpoint
-- Finished books: when they were last updated.
UPDATE `progress` SET `finished_at` = `created_at`
WHERE `position` >= (SELECT `b`.`length` FROM `books` `b` WHERE `b`.`id` = `progress`.`book_id`);--> statement-breakpoint
-- Ratings given after a book's reveal are later readers'.
UPDATE `ratings` SET `later` = 1
WHERE `created_at` > (SELECT `b`.`ratings_revealed_at` FROM `books` `b` WHERE `b`.`id` = `ratings`.`book_id`);
