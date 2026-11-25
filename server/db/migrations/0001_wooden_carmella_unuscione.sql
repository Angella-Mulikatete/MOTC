CREATE TYPE "public"."ln_payment_status" AS ENUM('PENDING', 'SUCCEEDED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."momo_direction" AS ENUM('collect', 'payout');--> statement-breakpoint
CREATE TYPE "public"."momo_status" AS ENUM('PENDING', 'SUCCESSFUL', 'FAILED');--> statement-breakpoint
CREATE TABLE "ln_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"bolt11" text NOT NULL,
	"payment_hash" text NOT NULL,
	"amount_sats" bigint NOT NULL,
	"fee_sats" bigint,
	"preimage" text,
	"status" "ln_payment_status" DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ln_payments_orderId_unique" UNIQUE("order_id"),
	CONSTRAINT "ln_payments_paymentHash_unique" UNIQUE("payment_hash")
);
--> statement-breakpoint
CREATE TABLE "momo_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"direction" "momo_direction" NOT NULL,
	"network" "network" NOT NULL,
	"provider_ref" text NOT NULL,
	"amount_ugx" bigint NOT NULL,
	"status" "momo_status" DEFAULT 'PENDING' NOT NULL,
	"provider_tx_id" text,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "momo_transactions_providerRef_unique" UNIQUE("provider_ref")
);
--> statement-breakpoint
ALTER TABLE "ln_payments" ADD CONSTRAINT "ln_payments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "momo_transactions" ADD CONSTRAINT "momo_transactions_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "momo_transactions_order_id_index" ON "momo_transactions" USING btree ("order_id");