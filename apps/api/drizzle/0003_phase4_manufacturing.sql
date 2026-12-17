CREATE TABLE "agent_credentials" (
	"id" uuid PRIMARY KEY NOT NULL,
	"agent_id" text NOT NULL,
	"name" text NOT NULL,
	"token_hash" char(64) NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"expires_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone,
	"last_rotated_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"revoked_by_email" text,
	"created_by_email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_credentials_status_chk" CHECK ("agent_credentials"."status" IN ('active', 'revoked'))
);
--> statement-breakpoint
CREATE TABLE "matter_manufacturing_credentials" (
	"id" uuid PRIMARY KEY NOT NULL,
	"device_id" uuid NOT NULL,
	"provisioning_job_id" uuid NOT NULL,
	"provisioning_attempt_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"credential_profile" text NOT NULL,
	"status" text NOT NULL,
	"current" boolean DEFAULT true NOT NULL,
	"tool_version" text,
	"vendor_id" integer,
	"product_id" integer,
	"device_type" integer,
	"manufacturing_partition_label" text,
	"credential_reference" text,
	"commissioning_data_reference" text,
	"artifact_reference" text,
	"attestation" jsonb,
	"custody" text DEFAULT 'none' NOT NULL,
	"verification" jsonb NOT NULL,
	"hardware_verification" text NOT NULL,
	"toolchain" jsonb,
	"target" jsonb,
	"artifacts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pre_write_identity" jsonb,
	"post_write_identity" jsonb,
	"error" jsonb,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"superseded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "matter_mfg_credentials_profile_chk" CHECK ("matter_manufacturing_credentials"."credential_profile" IN ('mock', 'development', 'production')),
	CONSTRAINT "matter_mfg_credentials_status_chk" CHECK ("matter_manufacturing_credentials"."status" IN ('recorded', 'failed')),
	CONSTRAINT "matter_mfg_credentials_custody_chk" CHECK ("matter_manufacturing_credentials"."custody" IN ('agent-local', 'none')),
	CONSTRAINT "matter_mfg_credentials_hw_verif_chk" CHECK ("matter_manufacturing_credentials"."hardware_verification" IN ('mock_only', 'software_tested', 'hardware_tested', 'manufacturing_verified'))
);
--> statement-breakpoint
CREATE TABLE "provisioning_attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"provisioning_job_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"attempt_number" integer NOT NULL,
	"status" text DEFAULT 'started' NOT NULL,
	"terminal" boolean DEFAULT false NOT NULL,
	"agent_id" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"result" jsonb,
	"error" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provisioning_attempts_status_chk" CHECK ("provisioning_attempts"."status" IN ('started', 'succeeded', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "provisioning_jobs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"device_id" uuid NOT NULL,
	"manufacturing_profile_id" uuid NOT NULL,
	"manufacturing_batch_id" uuid,
	"firmware_release_id" uuid,
	"provider_id" text,
	"status" text DEFAULT 'requested' NOT NULL,
	"terminal" boolean DEFAULT false NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"requested_by_user_id" uuid,
	"requested_by_email" text,
	"claimed_at" timestamp with time zone,
	"claimed_by_agent_id" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_by_email" text,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"last_error" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provisioning_jobs_status_chk" CHECK ("provisioning_jobs"."status" IN ('requested', 'claimed', 'running', 'succeeded', 'failed', 'cancelled'))
);
--> statement-breakpoint
ALTER TABLE "matter_manufacturing_credentials" ADD CONSTRAINT "matter_manufacturing_credentials_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provisioning_attempts" ADD CONSTRAINT "provisioning_attempts_provisioning_job_id_provisioning_jobs_id_fk" FOREIGN KEY ("provisioning_job_id") REFERENCES "public"."provisioning_jobs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provisioning_attempts" ADD CONSTRAINT "provisioning_attempts_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provisioning_jobs" ADD CONSTRAINT "provisioning_jobs_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provisioning_jobs" ADD CONSTRAINT "provisioning_jobs_manufacturing_profile_id_manufacturing_profiles_id_fk" FOREIGN KEY ("manufacturing_profile_id") REFERENCES "public"."manufacturing_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provisioning_jobs" ADD CONSTRAINT "provisioning_jobs_manufacturing_batch_id_manufacturing_batches_id_fk" FOREIGN KEY ("manufacturing_batch_id") REFERENCES "public"."manufacturing_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provisioning_jobs" ADD CONSTRAINT "provisioning_jobs_firmware_release_id_firmware_releases_id_fk" FOREIGN KEY ("firmware_release_id") REFERENCES "public"."firmware_releases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_credentials_agent_id_uidx" ON "agent_credentials" USING btree ("agent_id");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_credentials_token_hash_uidx" ON "agent_credentials" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "agent_credentials_status_created_idx" ON "agent_credentials" USING btree ("status","created_at" desc);--> statement-breakpoint
CREATE INDEX "agent_credentials_expires_at_idx" ON "agent_credentials" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "matter_mfg_credentials_device_current_uidx" ON "matter_manufacturing_credentials" USING btree ("device_id") WHERE "matter_manufacturing_credentials"."current" = true;--> statement-breakpoint
CREATE INDEX "matter_mfg_credentials_device_idx" ON "matter_manufacturing_credentials" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "matter_mfg_credentials_job_idx" ON "matter_manufacturing_credentials" USING btree ("provisioning_job_id");--> statement-breakpoint
CREATE INDEX "matter_mfg_credentials_status_idx" ON "matter_manufacturing_credentials" USING btree ("status");--> statement-breakpoint
CREATE INDEX "matter_mfg_credentials_hw_verif_idx" ON "matter_manufacturing_credentials" USING btree ("hardware_verification");--> statement-breakpoint
CREATE UNIQUE INDEX "provisioning_attempts_device_active_uidx" ON "provisioning_attempts" USING btree ("device_id") WHERE "provisioning_attempts"."terminal" = false;--> statement-breakpoint
CREATE UNIQUE INDEX "provisioning_attempts_job_number_uidx" ON "provisioning_attempts" USING btree ("provisioning_job_id","attempt_number");--> statement-breakpoint
CREATE INDEX "provisioning_attempts_job_idx" ON "provisioning_attempts" USING btree ("provisioning_job_id");--> statement-breakpoint
CREATE UNIQUE INDEX "provisioning_jobs_device_active_uidx" ON "provisioning_jobs" USING btree ("device_id") WHERE "provisioning_jobs"."terminal" = false;--> statement-breakpoint
CREATE INDEX "provisioning_jobs_device_idx" ON "provisioning_jobs" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "provisioning_jobs_status_idx" ON "provisioning_jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "provisioning_jobs_agent_idx" ON "provisioning_jobs" USING btree ("claimed_by_agent_id");