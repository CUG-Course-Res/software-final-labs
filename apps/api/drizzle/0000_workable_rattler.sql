CREATE TABLE "devices" (
	"product_no" text PRIMARY KEY NOT NULL,
	"product_name" text,
	"manufacturer" text,
	"model" text,
	"origin" text,
	"production_date" date,
	"inspection_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"result" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "test_details" (
	"product_no" text NOT NULL,
	"item_code" text NOT NULL,
	"grade" text NOT NULL,
	"target_point" double precision NOT NULL,
	"lower_bound" double precision NOT NULL,
	"upper_bound" double precision NOT NULL,
	"measured_value" double precision NOT NULL,
	"result" text NOT NULL,
	CONSTRAINT "test_details_product_no_item_code_pk" PRIMARY KEY("product_no","item_code")
);
--> statement-breakpoint
ALTER TABLE "test_details" ADD CONSTRAINT "test_details_product_no_devices_product_no_fk" FOREIGN KEY ("product_no") REFERENCES "public"."devices"("product_no") ON DELETE cascade ON UPDATE no action;