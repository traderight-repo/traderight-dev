CREATE TABLE "notification" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"href" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"read_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "offer" ADD COLUMN "buyer_last_read_at" timestamp;--> statement-breakpoint
ALTER TABLE "offer" ADD COLUMN "seller_last_read_at" timestamp;--> statement-breakpoint
ALTER TABLE "offer" ADD COLUMN "buyer_message_email_at" timestamp;--> statement-breakpoint
ALTER TABLE "offer" ADD COLUMN "seller_message_email_at" timestamp;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notification_userId_readAt_createdAt_idx" ON "notification" USING btree ("user_id","read_at","created_at");