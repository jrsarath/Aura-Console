CREATE TABLE "matter_identities" (
	"id" uuid PRIMARY KEY NOT NULL,
	"device_id" uuid NOT NULL,
	"status" text DEFAULT 'registered' NOT NULL,
	"identity_type" text DEFAULT 'device_attestation' NOT NULL,
	"current" boolean DEFAULT true NOT NULL,
	"supersedes_id" uuid,
	"provider" text,
	"credential_profile" text,
	"credential_kind" text DEFAULT 'none' NOT NULL,
	"credential_reference" text,
	"credential_version" integer DEFAULT 0 NOT NULL,
	"certificate_serial" text,
	"verification_status" text DEFAULT 'not_verified' NOT NULL,
	"registered_by" text DEFAULT 'operator' NOT NULL,
	"matter" jsonb NOT NULL,
	"hardware_binding" jsonb NOT NULL,
	"attestation" jsonb,
	"verification" jsonb,
	"last_error" jsonb,
	"issued_at" timestamp with time zone,
	"verified_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"superseded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "matter_identities_status_chk" CHECK ("matter_identities"."status" IN ('registered', 'failed', 'credential_issued', 'verified', 'superseded', 'revoked')),
	CONSTRAINT "matter_identities_type_chk" CHECK ("matter_identities"."identity_type" IN ('device_attestation')),
	CONSTRAINT "matter_identities_cred_kind_chk" CHECK ("matter_identities"."credential_kind" IN ('none', 'mock', 'development', 'production')),
	CONSTRAINT "matter_identities_verif_status_chk" CHECK ("matter_identities"."verification_status" IN ('not_verified', 'self_consistent', 'structural_only', 'chain_verified', 'failed')),
	CONSTRAINT "matter_identities_registered_by_chk" CHECK ("matter_identities"."registered_by" IN ('operator', 'provisioning')),
	CONSTRAINT "matter_identities_provider_chk" CHECK ("matter_identities"."provider" IS NULL OR "matter_identities"."provider" IN ('mock', 'development', 'production'))
);
--> statement-breakpoint
CREATE TABLE "matter_onboarding_assets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"device_id" uuid NOT NULL,
	"matter_identity_id" uuid,
	"asset_kind" text NOT NULL,
	"status" text NOT NULL,
	"is_test_fixture" boolean DEFAULT false NOT NULL,
	"payload" text,
	"formatted_manual_code" text,
	"decoded_metadata" jsonb,
	"block_reason" text,
	"validation" jsonb,
	"generated_at" timestamp with time zone,
	"validated_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"superseded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "matter_onboarding_kind_chk" CHECK ("matter_onboarding_assets"."asset_kind" IN ('qr_code', 'manual_code')),
	CONSTRAINT "matter_onboarding_status_chk" CHECK ("matter_onboarding_assets"."status" IN ('blocked', 'generated', 'validated', 'failed', 'superseded', 'revoked'))
);
--> statement-breakpoint
CREATE TABLE "label_print_jobs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"device_id" uuid NOT NULL,
	"template_record_id" uuid NOT NULL,
	"template_id" text NOT NULL,
	"template_version" integer NOT NULL,
	"batch_group_id" uuid,
	"is_test_fixture" boolean DEFAULT false NOT NULL,
	"watermark_applied" boolean DEFAULT false NOT NULL,
	"artifact_content" text NOT NULL,
	"artifact_sha256" text NOT NULL,
	"artifact_size_bytes" integer NOT NULL,
	"requested_by_email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "label_templates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"template_id" text NOT NULL,
	"version" integer NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"width_mm" real NOT NULL,
	"height_mm" real NOT NULL,
	"svg_content" text NOT NULL,
	"variables_used" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by_email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "label_templates_status_chk" CHECK ("label_templates"."status" IN ('draft', 'active', 'retired'))
);
--> statement-breakpoint
CREATE TABLE "commissioning_attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"attempt_number" integer NOT NULL,
	"status" text DEFAULT 'started' NOT NULL,
	"source_type" text DEFAULT 'operator_recorded' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"recorded_by_email" text,
	"notes" text,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "commissioning_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"device_id" uuid NOT NULL,
	"matter_identity_id" uuid NOT NULL,
	"controller_id" text NOT NULL,
	"status" text DEFAULT 'requested' NOT NULL,
	"terminal" boolean DEFAULT false NOT NULL,
	"source_type" text DEFAULT 'operator_recorded' NOT NULL,
	"fabric_id" uuid,
	"fabric_reference" text,
	"node_reference" text,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"requested_by_email" text,
	"reconciled_by_email" text,
	"reconciled_at" timestamp with time zone,
	"reconciliation_notes" text,
	"last_error" jsonb,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commissioning_sessions_status_chk" CHECK ("commissioning_sessions"."status" IN ('requested', 'in_progress', 'succeeded', 'failed', 'outcome_unknown', 'cancelled')),
	CONSTRAINT "commissioning_sessions_source_type_chk" CHECK ("commissioning_sessions"."source_type" IN ('operator_recorded', 'controller_verified'))
);
--> statement-breakpoint
CREATE TABLE "matter_fabrics" (
	"id" uuid PRIMARY KEY NOT NULL,
	"controller_id" text NOT NULL,
	"external_reference" text NOT NULL,
	"label" text,
	"first_observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "matter_identities" ADD CONSTRAINT "matter_identities_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matter_onboarding_assets" ADD CONSTRAINT "matter_onboarding_assets_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matter_onboarding_assets" ADD CONSTRAINT "matter_onboarding_assets_matter_identity_id_matter_identities_id_fk" FOREIGN KEY ("matter_identity_id") REFERENCES "public"."matter_identities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "label_print_jobs" ADD CONSTRAINT "label_print_jobs_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "label_print_jobs" ADD CONSTRAINT "label_print_jobs_template_record_id_label_templates_id_fk" FOREIGN KEY ("template_record_id") REFERENCES "public"."label_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commissioning_attempts" ADD CONSTRAINT "commissioning_attempts_session_id_commissioning_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."commissioning_sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commissioning_attempts" ADD CONSTRAINT "commissioning_attempts_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commissioning_sessions" ADD CONSTRAINT "commissioning_sessions_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commissioning_sessions" ADD CONSTRAINT "commissioning_sessions_matter_identity_id_matter_identities_id_fk" FOREIGN KEY ("matter_identity_id") REFERENCES "public"."matter_identities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commissioning_sessions" ADD CONSTRAINT "commissioning_sessions_fabric_id_matter_fabrics_id_fk" FOREIGN KEY ("fabric_id") REFERENCES "public"."matter_fabrics"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "matter_identities_device_current_uidx" ON "matter_identities" USING btree ("device_id") WHERE "matter_identities"."current" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "matter_identities_cert_serial_uidx" ON "matter_identities" USING btree ("certificate_serial") WHERE "matter_identities"."certificate_serial" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "matter_identities_device_idx" ON "matter_identities" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "matter_identities_status_idx" ON "matter_identities" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "matter_onboarding_active_uidx" ON "matter_onboarding_assets" USING btree ("device_id","asset_kind") WHERE "matter_onboarding_assets"."status" IN ('generated', 'validated');--> statement-breakpoint
CREATE INDEX "matter_onboarding_device_idx" ON "matter_onboarding_assets" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "matter_onboarding_identity_idx" ON "matter_onboarding_assets" USING btree ("matter_identity_id");--> statement-breakpoint
CREATE INDEX "label_print_jobs_device_idx" ON "label_print_jobs" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "label_print_jobs_batch_idx" ON "label_print_jobs" USING btree ("batch_group_id");--> statement-breakpoint
CREATE INDEX "label_print_jobs_created_idx" ON "label_print_jobs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "label_templates_id_version_uidx" ON "label_templates" USING btree ("template_id","version");--> statement-breakpoint
CREATE INDEX "label_templates_template_id_idx" ON "label_templates" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "label_templates_status_idx" ON "label_templates" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "commissioning_attempts_session_num_uidx" ON "commissioning_attempts" USING btree ("session_id","attempt_number");--> statement-breakpoint
CREATE INDEX "commissioning_attempts_session_idx" ON "commissioning_attempts" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "commissioning_sessions_device_live_uidx" ON "commissioning_sessions" USING btree ("device_id") WHERE "commissioning_sessions"."terminal" = false;--> statement-breakpoint
CREATE INDEX "commissioning_sessions_device_idx" ON "commissioning_sessions" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "commissioning_sessions_status_idx" ON "commissioning_sessions" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "matter_fabrics_controller_ref_uidx" ON "matter_fabrics" USING btree ("controller_id","external_reference");