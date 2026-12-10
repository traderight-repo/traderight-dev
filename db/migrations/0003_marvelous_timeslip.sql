CREATE TABLE "exchange_request" (
	"id" text PRIMARY KEY NOT NULL,
	"buyer_id" text NOT NULL,
	"category" text NOT NULL,
	"part_number" text,
	"description" text NOT NULL,
	"photo_url" text,
	"region" text NOT NULL,
	"suburb" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"accepted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "message" (
	"id" text PRIMARY KEY NOT NULL,
	"offer_id" text NOT NULL,
	"sender_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "offer" (
	"id" text PRIMARY KEY NOT NULL,
	"request_id" text NOT NULL,
	"seller_id" text NOT NULL,
	"price_cents" integer NOT NULL,
	"details" text NOT NULL,
	"pickup_suburb" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"decided_at" timestamp,
	CONSTRAINT "offer_request_seller_unique" UNIQUE("request_id","seller_id")
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "home_suburb" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "home_lat" double precision;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "home_lng" double precision;--> statement-breakpoint
ALTER TABLE "exchange_request" ADD CONSTRAINT "exchange_request_buyer_id_user_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_offer_id_offer_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_sender_id_user_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offer" ADD CONSTRAINT "offer_request_id_exchange_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."exchange_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offer" ADD CONSTRAINT "offer_seller_id_user_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "exchange_request_status_createdAt_idx" ON "exchange_request" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "message_offerId_createdAt_idx" ON "message" USING btree ("offer_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "offer_one_accepted" ON "offer" USING btree ("request_id") WHERE status = 'accepted';