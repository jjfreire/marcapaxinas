ALTER TABLE `votes` ADD `runoff_of` text REFERENCES votes(id);--> statement-breakpoint
CREATE INDEX `votes_runoff_of` ON `votes` (`runoff_of`);