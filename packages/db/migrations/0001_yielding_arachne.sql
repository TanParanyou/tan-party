CREATE TABLE `contest_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`guest_id` text,
	`name` text NOT NULL,
	`photo_id` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`guest_id`) REFERENCES `guests`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `contest_entries_photo_id_unique` ON `contest_entries` (`photo_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `contest_entries_event_guest_uq` ON `contest_entries` (`event_id`,`guest_id`);--> statement-breakpoint
CREATE TABLE `vote_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`name` text NOT NULL,
	`quota` integer NOT NULL,
	`blind` integer NOT NULL,
	`status` text NOT NULL,
	`reveal_step` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `vote_categories_event_idx` ON `vote_categories` (`event_id`);--> statement-breakpoint
CREATE TABLE `votes` (
	`category_id` text NOT NULL,
	`guest_id` text NOT NULL,
	`entry_id` text NOT NULL,
	PRIMARY KEY(`category_id`, `guest_id`, `entry_id`),
	FOREIGN KEY (`category_id`) REFERENCES `vote_categories`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`guest_id`) REFERENCES `guests`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`entry_id`) REFERENCES `contest_entries`(`id`) ON UPDATE no action ON DELETE no action
);
