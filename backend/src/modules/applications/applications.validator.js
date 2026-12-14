const { DEFAULT_INTERVAL_SECONDS, DEFAULT_SLA_TARGET } = require("../../config/constants");

const ALLOWED_APP_STATUSES = new Set(["ONLINE", "WARNING", "OFFLINE", "MAINTENANCE"]);

function parseMonitoringConfig(body, options = {}) {
  const isCreate = typeof options === "boolean" ? options : Boolean(options.isCreate);
  const defaultIntervalSeconds =
    typeof options === "object" && Number.isInteger(options.defaultIntervalSeconds)
      ? options.defaultIntervalSeconds
      : DEFAULT_INTERVAL_SECONDS;
  const defaultSlaTarget =
    typeof options === "object" && Number.isFinite(Number(options.defaultSlaTarget))
      ? Number(Number(options.defaultSlaTarget).toFixed(2))
      : DEFAULT_SLA_TARGET;

  const result = {};

  if (body?.intervalSeconds !== undefined && body?.intervalSeconds !== null && body?.intervalSeconds !== "") {
    const val = Number(body.intervalSeconds);
    if (!Number.isInteger(val) || val < 30 || val > 86400) {
      return {
        error:
          "Interval pengecekan (intervalSeconds) harus berupa bilangan bulat antara 30 hingga 86400 detik.",
      };
    }
    result.intervalSeconds = val;
  } else if (isCreate) {
    result.intervalSeconds = defaultIntervalSeconds;
  }

  if (body?.slaTargetPercent !== undefined && body?.slaTargetPercent !== null && body?.slaTargetPercent !== "") {
    const sla = Number(body.slaTargetPercent);
    if (!Number.isFinite(sla) || sla < 90 || sla > 100) {
      return { error: "Target SLA (slaTargetPercent) harus berada di antara 90 dan 100." };
    }
    result.slaTargetPercent = Number(sla.toFixed(2));
  } else if (isCreate) {
    result.slaTargetPercent = defaultSlaTarget;
  }

  if (body?.expectedKeyword !== undefined) {
    const kw = String(body.expectedKeyword || "").trim();
    if (kw.length > 100) {
      return { error: "expectedKeyword maksimal 100 karakter." };
    }
    result.expectedKeyword = kw || null;
  }

  if (body?.followRedirects !== undefined) {
    result.followRedirects = Boolean(body.followRedirects);
  }

  if (body?.acceptedStatuses !== undefined) {
    if (!Array.isArray(body.acceptedStatuses)) {
      return { error: "acceptedStatuses harus berupa array kode HTTP (mis. ['401','403'])." };
    }
    const cleaned = body.acceptedStatuses.map((s) => String(s).trim()).filter(Boolean);
    if (cleaned.some((s) => !/^[1-5]\d{2}$/.test(s))) {
      return { error: "Setiap nilai acceptedStatuses harus berupa kode HTTP 3 digit (100-599)." };
    }
    result.acceptedStatuses = cleaned;
  }

  if (body?.status !== undefined) {
    const st = String(body.status).trim().toUpperCase();
    if (!ALLOWED_APP_STATUSES.has(st)) {
      return { error: "Nilai status aplikasi tidak valid." };
    }
    result.status = st;
  }

  return result;
}

module.exports = { ALLOWED_APP_STATUSES, parseMonitoringConfig };
