CREATE TABLE `savedPaymentMethods` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`provider` varchar(40) NOT NULL DEFAULT 'paypal',
	`vaultToken` text NOT NULL,
	`brand` varchar(40),
	`last4` varchar(4),
	`consentedAt` timestamp NOT NULL DEFAULT (now()),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `savedPaymentMethods_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `purchases` MODIFY COLUMN `paymentProvider` varchar(40) NOT NULL DEFAULT 'paypal';--> statement-breakpoint
ALTER TABLE `users` ADD `username` varchar(80);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_username_unique` UNIQUE(`username`);