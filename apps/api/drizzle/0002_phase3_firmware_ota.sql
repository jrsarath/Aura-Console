CREATE TABLE "downloads" (
	"id" uuid PRIMARY KEY NOT NULL,
	"device" text NOT NULL,
	"hardware_revision" text,
	"filename" text NOT NULL,
	"version" text,
	"client_ip" text,
	"user_agent" text,
	"headers" jsonb,
	"size" bigint,
	"duration_ms" integer,
	"status" text NOT NULL,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "downloads_status_chk" CHECK ("downloads"."status" IN ('success', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "signatures" (
	"id" uuid PRIMARY KEY NOT NULL,
	"firmware_id" text NOT NULL,
	"relative_path" text NOT NULL,
	"algorithm" text DEFAULT 'ecdsa-p256-sha256' NOT NULL,
	"key_fingerprint" text NOT NULL,
	"signature_b64" text NOT NULL,
	"artifact_sha256" text NOT NULL,
	"size" bigint NOT NULL,
	"signed_by_user_id" uuid,
	"signed_by_email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "firmware_artifacts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"filename" text NOT NULL,
	"storage_key" text NOT NULL,
	"sha256" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"device_target" text NOT NULL,
	"hardware_target" text,
	"build" jsonb,
	"source" text DEFAULT 'import' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "firmware_releases" (
	"id" uuid PRIMARY KEY NOT NULL,
	"product_id" uuid NOT NULL,
	"version" text NOT NULL,
	"name" text NOT NULL,
	"channel" text DEFAULT 'stable' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"artifact_id" uuid NOT NULL,
	"hardware_revision_ids" uuid[] NOT NULL,
	"release_notes" text,
	"released_at" timestamp with time zone,
	"retired_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "firmware_releases_channel_chk" CHECK ("firmware_releases"."channel" IN ('stable', 'beta', 'development')),
	CONSTRAINT "firmware_releases_status_chk" CHECK ("firmware_releases"."status" IN ('draft', 'testing', 'released', 'retired'))
);
--> statement-breakpoint
CREATE TABLE "ota_attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"deployment_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"firmware_release_id" uuid NOT NULL,
	"attempt_number" integer NOT NULL,
	"status" text DEFAULT 'started' NOT NULL,
	"terminal" boolean DEFAULT false NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"http_delivery" jsonb,
	"device_report" jsonb,
	"error" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ota_attempts_status_chk" CHECK ("ota_attempts"."status" IN ('started', 'delivered', 'reported_success', 'reported_failure', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "ota_deployments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"device_id" uuid NOT NULL,
	"firmware_release_id" uuid NOT NULL,
	"status" text DEFAULT 'requested' NOT NULL,
	"terminal" boolean DEFAULT false NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"requested_by_user_id" uuid,
	"requested_by_email" text,
	"awaiting_confirmation_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_by_email" text,
	"attempt_count" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ota_deployments_status_chk" CHECK ("ota_deployments"."status" IN ('requested', 'awaiting_confirmation', 'succeeded', 'failed', 'cancelled'))
);
--> statement-breakpoint
ALTER TABLE "firmware_releases" ADD CONSTRAINT "firmware_releases_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "firmware_releases" ADD CONSTRAINT "firmware_releases_artifact_id_firmware_artifacts_id_fk" FOREIGN KEY ("artifact_id") REFERENCES "public"."firmware_artifacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ota_attempts" ADD CONSTRAINT "ota_attempts_deployment_id_ota_deployments_id_fk" FOREIGN KEY ("deployment_id") REFERENCES "public"."ota_deployments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ota_attempts" ADD CONSTRAINT "ota_attempts_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ota_attempts" ADD CONSTRAINT "ota_attempts_firmware_release_id_firmware_releases_id_fk" FOREIGN KEY ("firmware_release_id") REFERENCES "public"."firmware_releases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ota_deployments" ADD CONSTRAINT "ota_deployments_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ota_deployments" ADD CONSTRAINT "ota_deployments_firmware_release_id_firmware_releases_id_fk" FOREIGN KEY ("firmware_release_id") REFERENCES "public"."firmware_releases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "downloads_device_idx" ON "downloads" USING btree ("device");--> statement-breakpoint
CREATE INDEX "downloads_created_at_idx" ON "downloads" USING btree ("created_at" desc);--> statement-breakpoint
CREATE INDEX "downloads_device_hw_created_idx" ON "downloads" USING btree ("device","hardware_revision","created_at" desc);--> statement-breakpoint
CREATE UNIQUE INDEX "signatures_firmware_key_uidx" ON "signatures" USING btree ("firmware_id","key_fingerprint");--> statement-breakpoint
CREATE INDEX "signatures_created_at_idx" ON "signatures" USING btree ("created_at" desc);--> statement-breakpoint
CREATE UNIQUE INDEX "firmware_artifacts_sha256_uidx" ON "firmware_artifacts" USING btree ("sha256");--> statement-breakpoint
CREATE UNIQUE INDEX "firmware_artifacts_storage_key_uidx" ON "firmware_artifacts" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "firmware_artifacts_created_at_idx" ON "firmware_artifacts" USING btree ("created_at" desc);--> statement-breakpoint
CREATE INDEX "firmware_artifacts_device_created_idx" ON "firmware_artifacts" USING btree ("device_target","created_at" desc);--> statement-breakpoint
CREATE UNIQUE INDEX "firmware_releases_prod_ver_chan_uidx" ON "firmware_releases" USING btree ("product_id","version","channel");--> statement-breakpoint
CREATE INDEX "firmware_releases_product_idx" ON "firmware_releases" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "firmware_releases_status_idx" ON "firmware_releases" USING btree ("status");--> statement-breakpoint
CREATE INDEX "firmware_releases_channel_idx" ON "firmware_releases" USING btree ("channel");--> statement-breakpoint
CREATE INDEX "firmware_releases_artifact_idx" ON "firmware_releases" USING btree ("artifact_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ota_attempts_live_device_uidx" ON "ota_attempts" USING btree ("device_id") WHERE "ota_attempts"."terminal" = false;--> statement-breakpoint
CREATE UNIQUE INDEX "ota_attempts_deployment_num_uidx" ON "ota_attempts" USING btree ("deployment_id","attempt_number");--> statement-breakpoint
CREATE UNIQUE INDEX "ota_deployments_live_device_uidx" ON "ota_deployments" USING btree ("device_id") WHERE "ota_deployments"."terminal" = false;--> statement-breakpoint
CREATE INDEX "ota_deployments_device_idx" ON "ota_deployments" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "ota_deployments_release_idx" ON "ota_deployments" USING btree ("firmware_release_id");--> statement-breakpoint
CREATE INDEX "ota_deployments_status_idx" ON "ota_deployments" USING btree ("status");--> statement-breakpoint
CREATE INDEX "ota_deployments_created_at_idx" ON "ota_deployments" USING btree ("created_at" desc);