CREATE TABLE `cues` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`position` integer NOT NULL,
	`title` text NOT NULL,
	`action` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `cues_event_idx` ON `cues` (`event_id`,`position`);--> statement-breakpoint
ALTER TABLE `draw_winners` ADD `claimed_at` integer;--> statement-breakpoint
ALTER TABLE `events` ADD `is_rehearsal` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `prizes` ADD `photo_id` text;