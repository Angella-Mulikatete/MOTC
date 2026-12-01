CREATE TABLE "limits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" text NOT NULL,
	"side" "side" NOT NULL,
	"min_ugx" bigint,
	"max_ugx" bigint,
	"daily_max_ugx" bigint,
	"monthly_max_ugx" bigint,
	"hourly_payout_max_ugx" bigint,
	"msisdn_masked" text,
	"reason" text NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "limits_scope_side_unique" UNIQUE("scope","side")
);
