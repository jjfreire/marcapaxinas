ALTER TABLE `books` ADD `created_by` text REFERENCES members(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `club` ADD `books_added_by` text DEFAULT 'everyone' NOT NULL;--> statement-breakpoint
ALTER TABLE `progress` ADD `left_at` integer;