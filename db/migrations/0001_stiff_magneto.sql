CREATE TABLE "licence_submission" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"storage_key" text,
	"submitted_at" timestamp DEFAULT now() NOT NULL,
	"reviewed_at" timestamp,
	"outcome" text,
	"purged_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "licence_submission" ADD CONSTRAINT "licence_submission_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "licence_submission_userId_idx" ON "licence_submission" USING btree ("user_id");