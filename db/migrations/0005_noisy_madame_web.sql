CREATE TABLE "feedback" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"path" text NOT NULL,
	"message" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"done_at" timestamp,
	"done_by" text,
	"admin_note" text
);
--> statement-breakpoint
CREATE TABLE "invite" (
	"code" text PRIMARY KEY NOT NULL,
	"email" text,
	"note" text,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL,
	"revoked_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "waitlist" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"suburb" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"invite_code" text,
	CONSTRAINT "waitlist_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "invite_code" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "terms_version" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "terms_accepted_at" timestamp;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "licence_expires_at" date;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "licence_expiry_warned_at" timestamp;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist" ADD CONSTRAINT "waitlist_invite_code_invite_code_fk" FOREIGN KEY ("invite_code") REFERENCES "public"."invite"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "feedback_doneAt_createdAt_idx" ON "feedback" USING btree ("done_at","created_at");--> statement-breakpoint
CREATE INDEX "feedback_userId_createdAt_idx" ON "feedback" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_invite_code_unique" UNIQUE("invite_code");