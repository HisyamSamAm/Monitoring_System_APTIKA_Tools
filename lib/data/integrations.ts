import { apiFetch } from "@/lib/api-client";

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

export function getWhatsAppConfig(): Promise<WhatsAppConfigResponse> {
  return apiFetch<WhatsAppConfigResponse>("/api/integrations/whatsapp/config");
}

export async function getWhatsAppGroups(): Promise<WhatsAppGroupItem[]> {
  const res = await apiFetch<{ success: boolean; data: WhatsAppGroupItem[] }>("/api/integrations/whatsapp/groups");
  return Array.isArray(res?.data) ? res.data : [];
}

export function testWhatsAppIntegration(payload: {
  target?: string;
  message?: string;
}): Promise<IntegrationTestResult> {
  return apiFetch<IntegrationTestResult>("/api/integrations/test-whatsapp", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function testSmtpIntegration(payload: {
  host: string;
  port: number;
  user?: string;
  pass?: string;
}): Promise<IntegrationTestResult> {
  return apiFetch<IntegrationTestResult>("/api/integrations/test-smtp", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function testWebhookIntegration(url: string): Promise<IntegrationTestResult> {
  return apiFetch<IntegrationTestResult>("/api/integrations/test-webhook", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}
