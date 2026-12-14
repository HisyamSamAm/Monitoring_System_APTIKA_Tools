export type ServiceStatus = "ACTIVE" | "INACTIVE" | "WARNING" | "MAINTENANCE";

export type StatusKey = "total" | "online" | "warning" | "offline" | "maintenance";

export interface StatusMetric {
  key: StatusKey;
  label: string;
  value: string;
  subLabel: string;
  subtext?: string;
  variant: "neutral" | "online" | "warning" | "offline" | "maintenance";
}

export interface DepartmentOption {
  id?: number;
  code: string;
  name: string;
  appCount?: number;
}
