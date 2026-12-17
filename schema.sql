CREATE TABLE `activity` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`mode` text NOT NULL,
	`sku` text NOT NULL,
	`kind` text NOT NULL,
	`at` integer NOT NULL,
	`station` text NOT NULL,
	`device` text NOT NULL,
	`ref` text,
	`remaining` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `activity_id_unique` ON `activity` (`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `reversal_once` ON `activity` (`ref`);--> statement-breakpoint
CREATE INDEX `stock_head` ON `activity` (`mode`,`sku`,`seq`);--> statement-breakpoint
CREATE INDEX `updates` ON `activity` (`mode`,`seq`);--> statement-breakpoint
CREATE TABLE `attempts` (
	`bucket` text PRIMARY KEY NOT NULL,
	`failures` integer NOT NULL,
	`until` integer NOT NULL
);
