export interface WhatsAppConfigResponse {
  success: boolean;
  enabled: boolean;
  botUrl: string;
  hasApiKey: boolean;
  mode: "summary" | "each";
  targets: string[];
  personalTargets: string[];
  groupTargets: string[];
}

export interface WhatsAppGroupItem {
  id: string;
  subject: string;
  participantsCount: number;
}

export interface IntegrationTestResult {
  success: boolean;
  latencyMs: number;
  message: string;
}
