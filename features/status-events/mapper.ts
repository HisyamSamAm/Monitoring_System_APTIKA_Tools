import { formatWibDateTime } from "@/shared/lib/date";
import { normalizeServiceEventStatus } from "./status-utils";
import type {
  ApiEventStatus,
  RawStatusEvent,
  ServiceStatusEvent,
  StatusEventSeverity,
} from "./types";

const VALID_SEVERITIES = new Set<StatusEventSeverity>(["critical", "major", "minor", "info"]);

export function mapRawStatusEvent(
  ev: RawStatusEvent,
  appLookup?: Map<string, any>
): ServiceStatusEvent {
  const rawAppId = ev.applicationId ?? ev.application?.id ?? ev.appId;
  const appId = rawAppId == null ? undefined : String(rawAppId);
  const matchedApp = (appId ? appLookup?.get(appId) : undefined) || ev.application;

  const safeAppName =
    matchedApp?.name || ev.appName || ev.name || `Aplikasi ID #${appId || ev.id}`;
  const safeOpdName =
    matchedApp?.department?.name || ev.opdName || "Pemerintah Provinsi Jawa Barat";
  const safeOpdCode = matchedApp?.department?.code || ev.opdCode || "JBR";
  const appUrl = matchedApp?.url || ev.application?.url || undefined;

  const formattedDate = formatWibDateTime(ev.createdAt || ev.startedAt || new Date().toISOString());

  const rawSev = String(ev.severity || "critical").toLowerCase() as StatusEventSeverity;
  const severity: StatusEventSeverity = VALID_SEVERITIES.has(rawSev) ? rawSev : "critical";

  const canonicalStatus = normalizeServiceEventStatus(ev.status);
  const apiStatus: ApiEventStatus =
    canonicalStatus === "active"
      ? "resolved"
      : canonicalStatus === "maintenance"
        ? "suppressed"
        : "open";

  return {
    id: String(ev.id),
    applicationId: appId,
    ticketNumber: ev.ticketNumber || `EVT-2026-${String(ev.id).padStart(4, "0")}`,
    title: ev.title || safeAppName,
    appName: safeAppName,
    appUrl,
    opdName: safeOpdName,
    opdCode: safeOpdCode,
    severity,
    apiStatus,
    canonicalStatus,
    startedAt: formattedDate,
    duration:
      ev.duration ||
      (canonicalStatus === "active"
        ? "Pulih"
        : canonicalStatus === "maintenance"
          ? "Pemeliharaan"
          : "Berlangsung"),
    description:
      ev.cause || ev.description || `Status Non-Aktif terdeteksi pada layanan ${safeAppName}.`,
    rootCause: ev.rootCause || undefined,
    assignedTo: ev.assignedTo || "-",
    impact: ev.impact || "Berpotensi mengganggu pelayanan publik.",
    timeline:
      Array.isArray(ev.timeline) && ev.timeline.length > 0
        ? ev.timeline
        : [{ time: formattedDate, note: "Status Non-Aktif dicatat oleh sistem monitoring." }],
    screenshotUrl: ev.screenshotUrl || matchedApp?.latestScreenshotUrl || null,
  };
}
