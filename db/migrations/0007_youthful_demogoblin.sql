ALTER TABLE "exchange_request" ADD COLUMN "quantity" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "exchange_request" ADD CONSTRAINT "exchange_request_quantity_range" CHECK ("exchange_request"."quantity" between 1 and 999);