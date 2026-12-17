CREATE TABLE "products" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"status" text DEFAULT 'active' NOT NULL,
	"matter_vendor_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_status_chk" CHECK ("products"."status" IN ('active', 'inactive')),
	CONSTRAINT "products_matter_vendor_id_chk" CHECK ("products"."matter_vendor_id" IS NULL OR ("products"."matter_vendor_id" >= 1 AND "products"."matter_vendor_id" <= 65535))
);
--> statement-breakpoint
CREATE TABLE "hardware_revisions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"product_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"chip" text,
	"flash_size" bigint,
	"partition_scheme" text,
	"esp_idf_version" text,
	"esp_matter_version" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hardware_revisions_flash_size_chk" CHECK ("hardware_revisions"."flash_size" IS NULL OR ("hardware_revisions"."flash_size" >= 1 AND "hardware_revisions"."flash_size" <= 1073741824))
);
--> statement-breakpoint
CREATE TABLE "manufacturing_profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"product_id" uuid NOT NULL,
	"hardware_revision_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"provisioning_provider" text,
	"firmware_reference" jsonb,
	"matter" jsonb,
	"tooling" jsonb,
	"commissioning" jsonb,
	"esp_matter" jsonb,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "manufacturing_batches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"notes" text,
	"product_id" uuid NOT NULL,
	"hardware_revision_id" uuid NOT NULL,
	"manufacturing_profile_id" uuid,
	"firmware_reference" jsonb,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mfg_batches_status_chk" CHECK ("manufacturing_batches"."status" IN ('draft', 'active', 'completed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "device_sequences" (
	"product_id" uuid PRIMARY KEY NOT NULL,
	"last_sequence" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "devices" (
	"id" uuid PRIMARY KEY NOT NULL,
	"public_device_id" text NOT NULL,
	"serial_number" text,
	"product_id" uuid NOT NULL,
	"hardware_revision_id" uuid NOT NULL,
	"manufacturing_profile_id" uuid,
	"manufacturing_batch_id" uuid,
	"status" text DEFAULT 'registered' NOT NULL,
	"provisioning_status" text DEFAULT 'not_started' NOT NULL,
	"commissioning_status" text DEFAULT 'not_started' NOT NULL,
	"mac_address" text,
	"efuse_id" text,
	"current_firmware" jsonb,
	"current_firmware_release_id" uuid,
	"manufacturing_credential_id" uuid,
	"matter_identity_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "devices_status_chk" CHECK ("devices"."status" IN ('registered', 'provisioning_ready', 'provisioned', 'verified', 'ready', 'retired')),
	CONSTRAINT "devices_provisioning_status_chk" CHECK ("devices"."provisioning_status" IN ('not_started', 'pending', 'completed', 'failed')),
	CONSTRAINT "devices_commissioning_status_chk" CHECK ("devices"."commissioning_status" IN ('not_started', 'available', 'pending', 'commissioning', 'commissioned', 'failed', 'outcome_unknown'))
);
--> statement-breakpoint
ALTER TABLE "hardware_revisions" ADD CONSTRAINT "hardware_revisions_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manufacturing_profiles" ADD CONSTRAINT "manufacturing_profiles_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manufacturing_profiles" ADD CONSTRAINT "manufacturing_profiles_hardware_revision_id_hardware_revisions_id_fk" FOREIGN KEY ("hardware_revision_id") REFERENCES "public"."hardware_revisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manufacturing_batches" ADD CONSTRAINT "manufacturing_batches_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manufacturing_batches" ADD CONSTRAINT "manufacturing_batches_hardware_revision_id_hardware_revisions_id_fk" FOREIGN KEY ("hardware_revision_id") REFERENCES "public"."hardware_revisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manufacturing_batches" ADD CONSTRAINT "manufacturing_batches_manufacturing_profile_id_manufacturing_profiles_id_fk" FOREIGN KEY ("manufacturing_profile_id") REFERENCES "public"."manufacturing_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_sequences" ADD CONSTRAINT "device_sequences_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_hardware_revision_id_hardware_revisions_id_fk" FOREIGN KEY ("hardware_revision_id") REFERENCES "public"."hardware_revisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_manufacturing_profile_id_manufacturing_profiles_id_fk" FOREIGN KEY ("manufacturing_profile_id") REFERENCES "public"."manufacturing_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_manufacturing_batch_id_manufacturing_batches_id_fk" FOREIGN KEY ("manufacturing_batch_id") REFERENCES "public"."manufacturing_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "products_code_uidx" ON "products" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "products_slug_uidx" ON "products" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "hardware_revisions_product_code_uidx" ON "hardware_revisions" USING btree ("product_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "mfg_profiles_product_rev_name_uidx" ON "manufacturing_profiles" USING btree ("product_id","hardware_revision_id","name");--> statement-breakpoint
CREATE INDEX "mfg_profiles_hw_rev_idx" ON "manufacturing_profiles" USING btree ("hardware_revision_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mfg_batches_code_uidx" ON "manufacturing_batches" USING btree ("code");--> statement-breakpoint
CREATE INDEX "mfg_batches_created_at_idx" ON "manufacturing_batches" USING btree ("created_at" desc);--> statement-breakpoint
CREATE INDEX "mfg_batches_product_created_idx" ON "manufacturing_batches" USING btree ("product_id","created_at" desc);--> statement-breakpoint
CREATE UNIQUE INDEX "devices_public_device_id_uidx" ON "devices" USING btree ("public_device_id");--> statement-breakpoint
CREATE UNIQUE INDEX "devices_serial_number_uidx" ON "devices" USING btree ("serial_number") WHERE "devices"."serial_number" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "devices_mac_address_uidx" ON "devices" USING btree ("mac_address") WHERE "devices"."mac_address" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "devices_efuse_id_uidx" ON "devices" USING btree ("efuse_id") WHERE "devices"."efuse_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "devices_product_id_idx" ON "devices" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "devices_batch_id_idx" ON "devices" USING btree ("manufacturing_batch_id");--> statement-breakpoint
CREATE INDEX "devices_status_idx" ON "devices" USING btree ("status");--> statement-breakpoint
CREATE INDEX "devices_current_fw_release_idx" ON "devices" USING btree ("current_firmware_release_id");