CREATE TABLE `rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`rev` integer NOT NULL,
	`state` text NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `expiry_idx` ON `rooms` (`expires`);