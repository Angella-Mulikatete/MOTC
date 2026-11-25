CREATE TYPE "public"."network" AS ENUM('mtn', 'airtel');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('QUOTED', 'AWAITING_PAYMENT', 'FUNDED', 'PAYING_OUT', 'COMPLETED', 'EXPIRED', 'FAILED', 'NEEDS_REVIEW', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."side" AS ENUM('buy', 'sell');--> statement-breakpoint
CREATE TYPE "public"."support_status" AS ENUM('new', 'resolved');--> statement-breakpoint
CREATE TABLE "ln_invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"bolt11" text NOT NULL,
	"payment_hash" text NOT NULL,
	"amount_sats" bigint NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ln_invoices_orderId_unique" UNIQUE("order_id"),
	CONSTRAINT "ln_invoices_paymentHash_unique" UNIQUE("payment_hash")
);
--> statement-breakpoint
CREATE TABLE "order_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"order_id" uuid NOT NULL,
	"from_status" "order_status" NOT NULL,
	"to_status" "order_status" NOT NULL,
	"actor" text DEFAULT 'system' NOT NULL,
	"reason" text,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"quote_id" uuid NOT NULL,
	"side" "side" NOT NULL,
	"status" "order_status" NOT NULL,
	"network" "network" NOT NULL,
	"msisdn_enc" text NOT NULL,
	"msisdn_hash" text NOT NULL,
	"lightning_address" text,
	"preimage" text,
	"idempotency_key" text,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_ref_unique" UNIQUE("ref"),
	CONSTRAINT "orders_quoteId_unique" UNIQUE("quote_id"),
	CONSTRAINT "orders_idempotencyKey_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"side" "side" NOT NULL,
	"amount_ugx" bigint NOT NULL,
	"amount_sats" bigint NOT NULL,
	"rate_ugx_per_btc" bigint NOT NULL,
	"fee_bps" integer NOT NULL,
	"fee_ugx" bigint NOT NULL,
	"you_pay" bigint NOT NULL,
	"you_receive" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "support_messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"order_ref" text,
	"message" text NOT NULL,
	"status" "support_status" DEFAULT 'new' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ln_invoices" ADD CONSTRAINT "ln_invoices_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_events_order_id_at_index" ON "order_events" USING btree ("order_id","at");--> statement-breakpoint
CREATE INDEX "orders_msisdn_hash_index" ON "orders" USING btree ("msisdn_hash");--> statement-breakpoint
CREATE INDEX "orders_status_index" ON "orders" USING btree ("status");