CREATE TABLE `game_results` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`result` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `game_results_event_idx` ON `game_results` (`event_id`);--> statement-breakpoint
CREATE TABLE `quiz_questions` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`question` text NOT NULL,
	`options` text NOT NULL,
	`correct` integer NOT NULL,
	`seconds` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `quiz_questions_event_idx` ON `quiz_questions` (`event_id`);--> statement-breakpoint
CREATE TABLE `song_votes` (
	`song_id` text NOT NULL,
	`guest_id` text NOT NULL,
	PRIMARY KEY(`song_id`, `guest_id`),
	FOREIGN KEY (`song_id`) REFERENCES `songs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`guest_id`) REFERENCES `guests`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `songs` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`guest_id` text,
	`video_id` text NOT NULL,
	`title` text NOT NULL,
	`singer` text NOT NULL,
	`duet` integer NOT NULL,
	`status` text NOT NULL,
	`bump` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`guest_id`) REFERENCES `guests`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `songs_event_status_idx` ON `songs` (`event_id`,`status`);--> statement-breakpoint
CREATE TABLE `sounds` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sounds_event_idx` ON `sounds` (`event_id`);--> statement-breakpoint
CREATE TABLE `wall_posts` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`guest_id` text NOT NULL,
	`name` text NOT NULL,
	`text` text NOT NULL,
	`photo_id` text,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`guest_id`) REFERENCES `guests`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `wall_posts_photo_id_unique` ON `wall_posts` (`photo_id`);--> statement-breakpoint
CREATE INDEX `wall_posts_event_created_idx` ON `wall_posts` (`event_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `youtube_cache` (
	`query` text PRIMARY KEY NOT NULL,
	`results` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `events` ADD `wall_mode` text DEFAULT 'PRE_APPROVE' NOT NULL;--> statement-breakpoint
ALTER TABLE `events` ADD `logo_id` text;