-- Refactor foundation: user flags, application validator/SLA/realtime fields, decoupled screenshots, latency rollup, SystemSetting, canonical roles, and 7 index groups

-- 1. Users
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "last_login_at" TIMESTAMP(3);

-- 2. Applications
ALTER TABLE "applications"
  ADD COLUMN IF NOT EXISTS "accepted_statuses" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "follow_redirects" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "sla_target_percent" DECIMAL(5,2) NOT NULL DEFAULT 99.50,
  ADD COLUMN IF NOT EXISTS "last_checked_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "last_latency_ms" INTEGER,
  ADD COLUMN IF NOT EXISTS "last_status_code" INTEGER,
  ADD COLUMN IF NOT EXISTS "last_check_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "is_waf_protected" BOOLEAN NOT NULL DEFAULT false;

-- 3. Incidents default status alignment
ALTER TABLE "incidents"
  ALTER COLUMN "status" SET DEFAULT 'open';

-- 4. UptimeDailySummary latency rollup fields
ALTER TABLE "uptime_daily_summaries"
  ADD COLUMN IF NOT EXISTS "max_response_ms" INTEGER,
  ADD COLUMN IF NOT EXISTS "p95_response_ms" INTEGER;

-- 5. Screenshots: decouple from MonitoringLog cascade so 14/30-day cleanup runs independently
ALTER TABLE "screenshots"
  ADD COLUMN IF NOT EXISTS "application_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "storage_provider" VARCHAR(20) NOT NULL DEFAULT 'local';

UPDATE "screenshots" AS s
SET "application_id" = l."application_id"
FROM "monitoring_logs" AS l
WHERE s."monitoring_log_id" = l."id"
  AND s."application_id" IS NULL;

DELETE FROM "screenshots" WHERE "application_id" IS NULL;

ALTER TABLE "screenshots"
  ALTER COLUMN "application_id" SET NOT NULL,
  ALTER COLUMN "monitoring_log_id" DROP NOT NULL;

ALTER TABLE "screenshots" DROP CONSTRAINT IF EXISTS "screenshots_monitoring_log_id_fkey";
ALTER TABLE "screenshots"
  ADD CONSTRAINT "screenshots_monitoring_log_id_fkey"
    FOREIGN KEY ("monitoring_log_id") REFERENCES "monitoring_logs"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "screenshots" DROP CONSTRAINT IF EXISTS "screenshots_application_id_fkey";
ALTER TABLE "screenshots"
  ADD CONSTRAINT "screenshots_application_id_fkey"
    FOREIGN KEY ("application_id") REFERENCES "applications"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- 6. SystemSetting key-value table
CREATE TABLE IF NOT EXISTS "system_settings" (
  "key" VARCHAR(100) NOT NULL,
  "value" TEXT NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "system_settings_pkey" PRIMARY KEY ("key")
);

INSERT INTO "system_settings" ("key", "value", "updated_at") VALUES
  ('screenshot_retention_days', '14', CURRENT_TIMESTAMP),
  ('log_retention_hours', '72', CURRENT_TIMESTAMP),
  ('default_interval_seconds', '300', CURRENT_TIMESTAMP),
  ('default_sla_target', '99.50', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- 7. Canonical 4 RBAC roles (sync sequence first in case seed inserted explicit IDs 1..3)
SELECT setval(
  pg_get_serial_sequence('roles', 'id'),
  COALESCE((SELECT MAX("id") FROM "roles"), 1),
  (SELECT COUNT(*) > 0 FROM "roles")
);

SELECT setval(
  pg_get_serial_sequence('monitoring_nodes', 'id'),
  COALESCE((SELECT MAX("id") FROM "monitoring_nodes"), 1),
  (SELECT COUNT(*) > 0 FROM "monitoring_nodes")
);

UPDATE "roles"
SET "name" = 'ADMIN_OPD',
    "description" = 'Admin Perangkat Daerah (mutasi terbatas pada OPD sendiri)'
WHERE "name" = 'OPERATOR_OPD'
  AND NOT EXISTS (SELECT 1 FROM "roles" WHERE "name" = 'ADMIN_OPD');

INSERT INTO "roles" ("name", "description") VALUES
  ('ADMIN', 'Super Admin APTIKA'),
  ('ADMIN_OPD', 'Admin Perangkat Daerah'),
  ('OPERATOR', 'Operator Monitoring'),
  ('PIMPINAN', 'Eksekutif Viewer (Read-Only)')
ON CONFLICT ("name") DO NOTHING;

-- 8. Performance indexes (7 groups)
CREATE INDEX IF NOT EXISTS "applications_is_active_last_checked_at_idx" ON "applications"("is_active", "last_checked_at");
CREATE INDEX IF NOT EXISTS "applications_department_id_idx" ON "applications"("department_id");
CREATE INDEX IF NOT EXISTS "monitoring_logs_checked_at_idx" ON "monitoring_logs"("checked_at");
CREATE INDEX IF NOT EXISTS "monitoring_logs_application_id_checked_at_idx" ON "monitoring_logs"("application_id", "checked_at" DESC);
CREATE INDEX IF NOT EXISTS "screenshots_created_at_idx" ON "screenshots"("created_at");
CREATE INDEX IF NOT EXISTS "screenshots_application_id_created_at_idx" ON "screenshots"("application_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "screenshots_monitoring_log_id_idx" ON "screenshots"("monitoring_log_id");
CREATE INDEX IF NOT EXISTS "incidents_application_id_status_idx" ON "incidents"("application_id", "status");
CREATE INDEX IF NOT EXISTS "incidents_created_at_idx" ON "incidents"("created_at" DESC);
CREATE INDEX IF NOT EXISTS "notifications_is_read_created_at_idx" ON "notifications"("is_read", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "notifications_incident_id_idx" ON "notifications"("incident_id");
CREATE INDEX IF NOT EXISTS "audit_logs_created_at_idx" ON "audit_logs"("created_at" DESC);
