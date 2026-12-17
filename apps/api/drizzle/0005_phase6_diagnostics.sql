CREATE TABLE "device_diagnostic_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"device_id" uuid NOT NULL,
	"category" text NOT NULL,
	"severity" text NOT NULL,
	"message" text NOT NULL,
	"trust_level" text DEFAULT 'unauthenticated' NOT NULL,
	"recorded_by_email" text,
	"metadata" jsonb,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "device_diag_events_category_chk" CHECK ("device_diagnostic_events"."category" IN ('boot', 'firmware_startup', 'network_status', 'ota_event', 'provisioning_error', 'runtime_warning', 'runtime_error', 'operator_note')),
	CONSTRAINT "device_diag_events_severity_chk" CHECK ("device_diagnostic_events"."severity" IN ('info', 'warning', 'error', 'critical'))
);
--> statement-breakpoint
CREATE TABLE "device_health_reports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"device_id" uuid NOT NULL,
	"trust_level" text DEFAULT 'unauthenticated' NOT NULL,
	"firmware_version" text,
	"uptime_seconds" integer,
	"free_heap_bytes" integer,
	"min_free_heap_bytes" integer,
	"rssi_dbm" integer,
	"ip_address" text,
	"reset_reason" text,
	"clock_skew_seconds" integer DEFAULT 0 NOT NULL,
	"raw_report_digest" text NOT NULL,
	"device_timestamp" timestamp with time zone,
	"reported_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "device_health_reports_reset_chk" CHECK ("device_health_reports"."reset_reason" IS NULL OR "device_health_reports"."reset_reason" IN ('power_on', 'software_reset', 'panic', 'wdt_reset', 'brownout', 'deepsleep', 'other'))
);
--> statement-breakpoint
ALTER TABLE "device_diagnostic_events" ADD CONSTRAINT "device_diagnostic_events_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_health_reports" ADD CONSTRAINT "device_health_reports_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "device_diag_events_device_occurred_idx" ON "device_diagnostic_events" USING btree ("device_id","occurred_at");--> statement-breakpoint
CREATE INDEX "device_diag_events_created_idx" ON "device_diagnostic_events" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "device_health_reports_device_uidx" ON "device_health_reports" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "device_health_reports_reported_idx" ON "device_health_reports" USING btree ("reported_at");