import type { SslHealthStatus } from "@/features/ssl/ssl-utils";

export type ServiceUiStatus = "online" | "warning" | "offline" | "maintenance";

export interface HistoryPoint {
  date: string;
  status: ServiceUiStatus;
  uptimePercent: number;
}

export interface ApplicationRecord {
  id: string | number;
  name: string;
  url: string;
  status?: string;
  department?: {
    id?: string | number;
    code: string;
    name: string;
  } | null;
  intervalSeconds?: number;
  slaTargetPercent?: number | null;
  expectedKeyword?: string | null;
  followRedirects?: boolean;
  isWafProtected?: boolean;
  lastCheckReason?: string | null;
  lastLatencyMs?: number | null;
  latency?: number | null;
  avgResponseMs?: number | null;
  uptimePercent?: number | null;
  uptimePercentage?: number | null;
  sslValidTo?: string | null;
  sslIssuer?: string | null;
  sslProtocol?: string | null;
  history30d?: HistoryPoint[];
  latestScreenshotUrl?: string | null;
}

export interface EditableApplication {
  id: string;
  name: string;
  url: string;
  opdCode: string;
  intervalSeconds?: number;
  slaTargetPercent?: number;
  expectedKeyword?: string | null;
  followRedirects?: boolean;
  status?: string;
}

export interface UptimeService {
  id: string;
  name: string;
  opdName: string;
  opdCode: string;
  url: string;
  status: ServiceUiStatus;
  intervalSeconds: number;
  slaTargetPercent: number;
  expectedKeyword?: string | null;
  followRedirects?: boolean;
  isWafProtected: boolean;
  lastCheckReason?: string;
  uptime30Days: number | null;
  currentLatencyMs: number | null;
  sslStatus: SslHealthStatus;
  sslExpiryDays: number | null;
  history30d: HistoryPoint[];
}
