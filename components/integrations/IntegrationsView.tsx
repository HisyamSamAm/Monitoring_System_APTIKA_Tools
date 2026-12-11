"use client";

import { useState, useEffect } from "react";
import {
  CheckCircle2,
  XCircle,
  Loader2,
  Send,
  MessageSquare,
  Mail,
  Webhook,
  Users,
  RefreshCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  getWhatsAppConfig,
  getWhatsAppGroups,
  testWhatsAppIntegration,
  testSmtpIntegration,
  testWebhookIntegration,
  type WhatsAppConfigResponse,
  type WhatsAppGroupItem,
  type IntegrationTestResult,
} from "@/lib/data/integrations";

function ResultBanner({ result }: { result: IntegrationTestResult | null }) {
  if (!result) return null;
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold",
        result.success ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-700 border border-red-200"
      )}
    >
      {result.success ? (
        <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0" />
      ) : (
        <XCircle className="h-3.5 w-3.5 flex-shrink-0" />
      )}
      <span>{result.message}</span>
    </div>
  );
}

export function IntegrationsView() {
  // WhatsApp Bot State
  const [waConfig, setWaConfig] = useState<WhatsAppConfigResponse | null>(null);
  const [waLoading, setWaLoading] = useState(true);
  const [waTarget, setWaTarget] = useState("");
  const [waMessage, setWaMessage] = useState(
    "Tes koneksi notifikasi Monitoring System APTIKA melalui backend proxy."
  );
  const [waTesting, setWaTesting] = useState(false);
  const [waResult, setWaResult] = useState<IntegrationTestResult | null>(null);
  const [waGroups, setWaGroups] = useState<WhatsAppGroupItem[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(false);

  // SMTP Test-Only Utility State
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPass, setSmtpPass] = useState("");
  const [smtpTesting, setSmtpTesting] = useState(false);
  const [smtpResult, setSmtpResult] = useState<IntegrationTestResult | null>(null);

  // Webhook Test-Only Utility State
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookTesting, setWebhookTesting] = useState(false);
  const [webhookResult, setWebhookResult] = useState<IntegrationTestResult | null>(null);

  const loadWaConfig = async () => {
    setWaLoading(true);
    try {
      const cfg = await getWhatsAppConfig();
      setWaConfig(cfg);
    } catch (err: any) {
      setWaResult({ success: false, latencyMs: 0, message: err?.message || "Gagal memuat konfigurasi WhatsApp." });
    } finally {
      setWaLoading(false);
    }
  };

  useEffect(() => {
    loadWaConfig();
  }, []);

  const handleTestWa = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaTesting(true);
    setWaResult(null);
    try {
      const res = await testWhatsAppIntegration({
        target: waTarget.trim() || undefined,
        message: waMessage.trim() || undefined,
      });
      setWaResult(res);
    } catch (err: any) {
      setWaResult({ success: false, latencyMs: 0, message: err?.message || "Gagal mengirim tes WhatsApp." });
    } finally {
      setWaTesting(false);
    }
  };

  const handleLoadGroups = async () => {
    setGroupsLoading(true);
    try {
      const list = await getWhatsAppGroups();
      setWaGroups(list);
    } catch (err: any) {
      setWaResult({ success: false, latencyMs: 0, message: err?.message || "Bot WhatsApp belum terhubung." });
    } finally {
      setGroupsLoading(false);
    }
  };

  const handleTestSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSmtpTesting(true);
    setSmtpResult(null);
    try {
      const res = await testSmtpIntegration({
        host: smtpHost.trim(),
        port: Number.parseInt(smtpPort, 10),
        user: smtpUser.trim() || undefined,
        pass: smtpPass || undefined,
      });
      setSmtpResult(res);
    } catch (err: any) {
      setSmtpResult({ success: false, latencyMs: 0, message: err?.message || "Uji SMTP gagal." });
    } finally {
      setSmtpTesting(false);
    }
  };

  const handleTestWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setWebhookTesting(true);
    setWebhookResult(null);
    try {
      const res = await testWebhookIntegration(webhookUrl.trim());
      setWebhookResult(res);
    } catch (err: any) {
      setWebhookResult({ success: false, latencyMs: 0, message: err?.message || "Uji Webhook gagal." });
    } finally {
      setWebhookTesting(false);
    }
  };

  return (
    <div className="space-y-4 max-w-5xl">
      {/* 1. WhatsApp Bot Integration (Real Backend Proxy) */}
      <div className="rounded-xl border border-border bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2 text-emerald-700">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-ink">WhatsApp Bot Gateway (Baileys)</h3>
                <span
                  className={cn(
                    "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                    waConfig?.enabled
                      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                  )}
                >
                  {waLoading ? "Memuat..." : waConfig?.enabled ? "Aktif di Env Backend" : "Nonaktif (Target Kosong)"}
                </span>
              </div>
              <p className="text-xs text-ink/55 mt-0.5">
                Seluruh pengiriman diarahkan melalui backend proxy Super Admin (kunci API bot tidak pernah diekspos ke browser).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadWaConfig}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-xs font-semibold text-ink/70 hover:bg-border/60"
          >
            <RefreshCcw className="h-3.5 w-3.5" /> Muat Ulang
          </button>
        </div>

        {waConfig && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-border bg-canvas/50 p-3 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase text-ink/45 block">Bot Endpoint (Backend)</span>
              <span className="font-mono text-ink/80 break-all">{waConfig.botUrl}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-ink/45 block">Mode & API Key</span>
              <span className="font-mono text-ink/80">
                {waConfig.mode} · {waConfig.hasApiKey ? "API Key Terpasang" : "Tanpa API Key"}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-ink/45 block">Target Terdaftar (.env)</span>
              <span className="font-mono text-ink/80">
                {waConfig.targets.length > 0 ? `${waConfig.targets.length} tujuan` : "Belum dikonfigurasi"}
              </span>
            </div>
          </div>
        )}

        <form onSubmit={handleTestWa} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block text-[10px] font-bold uppercase text-ink/50 mb-1">
              Nomor / JID Grup Uji (Opsional)
            </label>
            <input
              type="text"
              value={waTarget}
              onChange={(e) => setWaTarget(e.target.value)}
              placeholder="Kosong = pakai WA_ALERT_TARGETS"
              className="w-full rounded-lg border border-border px-3 py-2 font-mono text-xs text-ink focus:border-brand focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-bold uppercase text-ink/50 mb-1">Pesan Uji</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                className="flex-1 rounded-lg border border-border px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none"
              />
              <button
                type="submit"
                disabled={waTesting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand/90 disabled:opacity-60"
              >
                {waTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Uji Kirim
              </button>
              <button
                type="button"
                onClick={handleLoadGroups}
                disabled={groupsLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 font-semibold text-ink/70 hover:bg-canvas disabled:opacity-60"
              >
                {groupsLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Users className="h-3.5 w-3.5" />}
                Grup Bot
              </button>
            </div>
          </div>
        </form>

        <ResultBanner result={waResult} />

        {waGroups.length > 0 && (
          <div className="rounded-lg border border-border bg-canvas/40 p-3 text-xs space-y-1.5">
            <p className="font-bold text-ink">Daftar Grup WhatsApp yang Diikuti Bot ({waGroups.length}):</p>
            <div className="divide-y divide-border/50">
              {waGroups.map((g) => (
                <div key={g.id} className="py-1.5 flex items-center justify-between gap-2">
                  <span className="font-medium text-ink">{g.subject}</span>
                  <span className="font-mono text-[11px] text-brand">{g.id}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2 & 3. Honest Test-Only Utilities: SMTP & Webhook (SSRF-Guarded) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* SMTP Test Utility */}
        <form onSubmit={handleTestSmtp} className="rounded-xl border border-border bg-white p-5 shadow-sm space-y-3 text-xs">
          <div className="flex items-start gap-2.5">
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-2 text-amber-700">
              <Mail className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink">Utilitas Uji Koneksi SMTP</h3>
              <p className="text-[11px] text-ink/50">
                Uji jangkauan server email eksternal secara langsung (kredensial tidak disimpan di database).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-[10px] font-bold uppercase text-ink/50 mb-1">SMTP Host</label>
              <input
                type="text"
                required
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                placeholder="smtp.jabarprov.go.id"
                className="w-full rounded-lg border border-border px-3 py-1.5 font-mono text-xs text-ink focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-ink/50 mb-1">Port</label>
              <select
                value={smtpPort}
                onChange={(e) => setSmtpPort(e.target.value)}
                className="w-full rounded-lg border border-border px-2 py-1.5 font-mono text-xs text-ink focus:border-brand focus:outline-none"
              >
                <option value="587">587</option>
                <option value="465">465</option>
                <option value="25">25</option>
                <option value="2525">2525</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold uppercase text-ink/50 mb-1">Username (Opsional)</label>
              <input
                type="text"
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                placeholder="noreply@jabarprov.go.id"
                className="w-full rounded-lg border border-border px-3 py-1.5 text-xs text-ink focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-ink/50 mb-1">Password (Opsional)</label>
              <input
                type="password"
                value={smtpPass}
                onChange={(e) => setSmtpPass(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-border px-3 py-1.5 text-xs text-ink focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          <ResultBanner result={smtpResult} />

          <button
            type="submit"
            disabled={smtpTesting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-canvas px-4 py-2 font-semibold text-ink hover:bg-border/60 disabled:opacity-60"
          >
            {smtpTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Uji Koneksi SMTP
          </button>
        </form>

        {/* Webhook Test Utility */}
        <form onSubmit={handleTestWebhook} className="rounded-xl border border-border bg-white p-5 shadow-sm space-y-3 text-xs">
          <div className="flex items-start gap-2.5">
            <div className="rounded-lg bg-blue-50 border border-blue-200 p-2 text-blue-700">
              <Webhook className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink">Utilitas Uji Webhook Eksternal</h3>
              <p className="text-[11px] text-ink/50">
                Kirim ping uji HTTP POST ke endpoint publik (dilindungi SSRF guard terhadap jaringan internal).
              </p>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-ink/50 mb-1">URL Endpoint Webhook</label>
            <input
              type="url"
              required
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://example.jabarprov.go.id/webhook/alert"
              className="w-full rounded-lg border border-border px-3 py-2 font-mono text-xs text-ink focus:border-brand focus:outline-none"
            />
          </div>

          <ResultBanner result={webhookResult} />

          <button
            type="submit"
            disabled={webhookTesting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-canvas px-4 py-2 font-semibold text-ink hover:bg-border/60 disabled:opacity-60"
          >
            {webhookTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Uji Ping Webhook
          </button>
        </form>
      </div>
    </div>
  );
}
