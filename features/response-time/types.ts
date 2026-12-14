import type { DepartmentOption } from "@/shared/types/common";

export interface ResponseTimePoint {
  bucketKey?: string;
  label: string;
  avgMs: number | null;
  maxMs: number | null;
  p95Ms: number | null;
}

export interface ResponseTimeAppRow {
  id: number;
  name: string;
  url: string;
  opdCode: string;
  opdName: string;
  serviceStatus: string;
  avgMs: number | null;
  maxMs: number | null;
  p95Ms: number | null;
  currentLatencyMs: number | null;
  series: ResponseTimePoint[];
}

export interface ResponseTimeReportResponse {
  range: string;
  generatedAt: string;
  summary: {
    avgMs: number | null;
    maxMs: number | null;
    p95Ms: number | null;
    measuredApps: number;
  };
  departments: DepartmentOption[];
  timeline: ResponseTimePoint[];
  apps: ResponseTimeAppRow[];
}
