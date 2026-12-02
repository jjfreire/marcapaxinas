ALTER TABLE `books` ADD `cloth` text DEFAULT 'papel' NOT NULL;--> statement-breakpoint
-- Existing books get the seven cloths dealt out in turn, in (month,
-- created_at) order, so neighbours on the shelf never share one.
UPDATE `books` SET `cloth` = (
  SELECT CASE (r.n - 1) % 7
    WHEN 0 THEN 'granate' WHEN 1 THEN 'botella' WHEN 2 THEN 'marino' WHEN 3 THEN 'tabaco'
    WHEN 4 THEN 'pizarra' WHEN 5 THEN 'ocre' ELSE 'papel' END
  FROM (SELECT `id`, row_number() OVER (ORDER BY `month`, `created_at`, `rowid`) AS n FROM `books`) AS r
  WHERE r.`id` = `books`.`id`
);
