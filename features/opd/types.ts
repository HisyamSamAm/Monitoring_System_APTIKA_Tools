export interface OpdSummary {
  code: string;
  name: string;
  totalApps: number;
  onlineApps: number;
  warningApps: number;
  offlineApps: number;
  avgLatencyMs: number | null;
  avgUptime: number | null;
  healthStatus: "healthy" | "warning" | "critical";
  appsList: string[];
}
