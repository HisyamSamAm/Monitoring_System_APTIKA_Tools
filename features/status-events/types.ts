import type { CanonicalServiceEventStatus } from "./status-utils";

export type StatusEventSeverity = "critical" | "major" | "minor" | "info";
export type ApiEventStatus = "open" | "investigating" | "resolved" | "suppressed";

export interface StatusTimelineEntry {
  time: string;
  note: string;
}

export interface RawStatusEvent {
  id: string | number;
  applicationId?: string | number;
  appId?: string | number;
  ticketNumber?: string;
  title?: string;
  appName?: string;
  name?: string;
  opdName?: string;
  opdCode?: string;
  severity?: string;
  status?: string;
  createdAt?: string;
  startedAt?: string;
  duration?: string;
  cause?: string;
  description?: string;
  rootCause?: string;
  assignedTo?: string;
  impact?: string;
  timeline?: StatusTimelineEntry[];
  screenshotUrl?: string | null;
  application?: {
    id?: string | number;
    name?: string;
    url?: string;
    latestScreenshotUrl?: string | null;
    department?: {
      code?: string;
      name?: string;
    } | null;
  } | null;
}

export interface ServiceStatusEvent {
  id: string;
  applicationId?: string;
  ticketNumber: string;
  title: string;
  appName: string;
  appUrl?: string;
  opdName: string;
  opdCode: string;
  severity: StatusEventSeverity;
  apiStatus: ApiEventStatus;
  canonicalStatus: CanonicalServiceEventStatus;
  startedAt: string;
  duration: string;
  description: string;
  rootCause?: string;
  assignedTo: string;
  impact: string;
  timeline: StatusTimelineEntry[];
  screenshotUrl?: string | null;
}
