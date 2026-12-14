import type { DepartmentOption } from "@/shared/types/common";
import type { SlaStatusKey } from "./sla-utils";

export interface UptimeReportItem {
  id: number;
  appName: string;
  url: string;
  opdCode: string;
  opdName: string;
  serviceStatus: "ACTIVE" | "WARNING" | "INACTIVE" | "MAINTENANCE";
  isWafProtected: boolean;
  uptimePercent: number | null;
  successfulChecks: number;
  totalChecks: number;
  slaTargetPercent: number;
  slaDeltaPercent: number | null;
  slaStatus: SlaStatusKey;
  inactiveEventCount: number;
  lastCheckedAt: string | null;
}

export interface UptimeReportResponse {
  periodDays: number;
  generatedAt: string;
  summary: {
    avgUptimePercent: number | null;
    compliantCount: number;
    atRiskCount: number;
    breachedCount: number;
    unmeasuredCount: number;
    totalMonitored: number;
    lowestUptime: {
      appId: number;
      appName: string;
      opdCode: string;
      opdName: string;
      uptimePercent: number;
      successfulChecks: number;
      totalChecks: number;
    } | null;
  };
  slaPolicy: {
    defaultTargetPercent: number;
    atRiskMarginPercent: number;
    formula: string;
  };
  departments: DepartmentOption[];
  items: UptimeReportItem[];
}

export interface DisruptionEventRow {
  id: string;
  ticketNumber: string;
  appName: string;
  opdCode: string;
  opdName: string;
  serviceStatus: "ACTIVE" | "INACTIVE";
  severity: string;
  cause: string;
  duration: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface DisruptionReportResponse {
  months: number;
  generatedAt: string;
  summary: {
    totalEvents: number;
    currentlyInactive: number;
    recoveredCount: number;
    recoveryRatePercent: number;
  };
  monthlyTrend: Array<{
    key: string;
    month: string;
    total: number;
    nonAktif: number;
    pulih: number;
  }>;
  topCauses: Array<{ cause: string; count: number }>;
  events: DisruptionEventRow[];
}

export interface ExportRecord {
  id: string;
  fileName: string;
  reportType: string;
  reportTypeLabel: string;
  periodDays: number;
  opdCode: string;
  opdLabel: string;
  createdAt: string;
  rowCount: number;
  format: string;
  headers: string[];
  rows: string[][];
}
