ALTER TABLE `books` ADD `ratings_reveal_cause` text;--> statement-breakpoint
-- Books revealed before the cause was stored: as if by an admin, so they
-- stay revealed (no deadline undoes them) and an admin may hide them.
UPDATE `books` SET `ratings_reveal_cause` = 'admin' WHERE `ratings_revealed_at` IS NOT NULL;
