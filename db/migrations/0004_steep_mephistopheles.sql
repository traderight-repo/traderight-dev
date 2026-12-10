CREATE TABLE "report" (
	"id" text PRIMARY KEY NOT NULL,
	"reporter_id" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"target_user_id" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"resolved_at" timestamp,
	"resolved_by" text,
	CONSTRAINT "report_reporter_target_unique" UNIQUE("reporter_id","target_type","target_id")
);
--> statement-breakpoint
CREATE TABLE "review" (
	"id" text PRIMARY KEY NOT NULL,
	"offer_id" text NOT NULL,
	"reviewer_id" text NOT NULL,
	"reviewee_id" text NOT NULL,
	"reviewee_role" text NOT NULL,
	"stars" integer NOT NULL,
	"comment" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"hidden_at" timestamp,
	CONSTRAINT "review_offer_reviewer_unique" UNIQUE("offer_id","reviewer_id")
);
--> statement-breakpoint
DROP INDEX "offer_one_accepted";--> statement-breakpoint
ALTER TABLE "exchange_request" ADD COLUMN "completed_at" timestamp;--> statement-breakpoint
ALTER TABLE "exchange_request" ADD COLUMN "closed_at" timestamp;--> statement-breakpoint
ALTER TABLE "exchange_request" ADD COLUMN "hidden_at" timestamp;--> statement-breakpoint
ALTER TABLE "offer" ADD COLUMN "buyer_confirmed_at" timestamp;--> statement-breakpoint
ALTER TABLE "offer" ADD COLUMN "seller_confirmed_at" timestamp;--> statement-breakpoint
ALTER TABLE "offer" ADD COLUMN "completed_at" timestamp;--> statement-breakpoint
ALTER TABLE "offer" ADD COLUMN "cancelled_at" timestamp;--> statement-breakpoint
ALTER TABLE "offer" ADD COLUMN "cancelled_by" text;--> statement-breakpoint
ALTER TABLE "offer" ADD COLUMN "cancel_reason" text;--> statement-breakpoint
ALTER TABLE "offer" ADD COLUMN "hidden_at" timestamp;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review" ADD CONSTRAINT "review_offer_id_offer_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review" ADD CONSTRAINT "review_reviewer_id_user_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review" ADD CONSTRAINT "review_reviewee_id_user_id_fk" FOREIGN KEY ("reviewee_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "report_status_createdAt_idx" ON "report" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "review_reviewee_role_idx" ON "review" USING btree ("reviewee_id","reviewee_role");--> statement-breakpoint
CREATE UNIQUE INDEX "offer_one_accepted" ON "offer" USING btree ("request_id") WHERE status in ('accepted','completed');