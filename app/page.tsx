"use client";

import { useState, useMemo } from "react";
import dynamic from "next/dynamic";
import { Activity } from "lucide-react";
import { MonitoringDataProvider, useMonitoringData } from "@/lib/monitoring-store";

import { LoginModal } from "@/components/auth/LoginModal";
import { DashboardIncidentList } from "@/components/dashboard/IncidentTable";
import { MonitoringHeader } from "@/components/dashboard/MonitoringHeader";
import { MonitoringSidebar, type NavTabId } from "@/components/dashboard/MonitoringSidebar";
import { DashboardOpdSummary } from "@/components/dashboard/OpdSummaryGrid";
import { StatusCard } from "@/components/dashboard/StatusCard";
import { StatusDonutChart } from "@/components/dashboard/StatusDonutChart";
import { StatusTrendChart } from "@/components/dashboard/StatusTrendChart";
import { TopUptimeWidget } from "@/components/dashboard/UptimeList";

const TabFallback = () => (
  <div className="rounded-xl border border-border bg-white p-8 text-center text-xs text-ink/50">
    Memuat modul...
  </div>
);

const UptimeList = dynamic(() => import("@/components/dashboard/UptimeList").then((m) => m.UptimeList), { ssr: false, loading: TabFallback });
const OpdSummaryGrid = dynamic(() => import("@/components/dashboard/OpdSummaryGrid").then((m) => m.OpdSummaryGrid), { ssr: false, loading: TabFallback });
const SettingsView = dynamic(() => import("@/components/dashboard/SettingsView").then((m) => m.SettingsView), { ssr: false, loading: TabFallback });
const SslMonitorView = dynamic(() => import("@/components/dashboard/SslMonitorView").then((m) => m.SslMonitorView), { ssr: false, loading: TabFallback });
const IncidentManagementView = dynamic(() => import("@/components/incidents/IncidentManagementView").then((m) => m.IncidentManagementView), { ssr: false, loading: TabFallback });
const ResponseTimeView = dynamic(() => import("@/components/responsetime/ResponseTimeView").then((m) => m.ResponseTimeView), { ssr: false, loading: TabFallback });
const UptimeReportView = dynamic(() => import("@/components/reports/UptimeReportView").then((m) => m.UptimeReportView), { ssr: false, loading: TabFallback });
const DisruptionReportView = dynamic(() => import("@/components/reports/DisruptionReportView").then((m) => m.DisruptionReportView), { ssr: false, loading: TabFallback });
const ExportReportView = dynamic(() => import("@/components/reports/ExportReportView").then((m) => m.ExportReportView), { ssr: false, loading: TabFallback });
const NotificationsView = dynamic(() => import("@/components/notifications/NotificationsView").then((m) => m.NotificationsView), { ssr: false, loading: TabFallback });
const UserRoleView = dynamic(() => import("@/components/users/UserRoleView").then((m) => m.UserRoleView), { ssr: false, loading: TabFallback });
const IntegrationsView = dynamic(() => import("@/components/integrations/IntegrationsView").then((m) => m.IntegrationsView), { ssr: false, loading: TabFallback });
const AuditTrailView = dynamic(() => import("@/components/audit/AuditTrailView").then((m) => m.AuditTrailView), { ssr: false, loading: TabFallback });

import { useAuth } from "@/lib/auth-context";

function LiveAlertBadge({ onlineCount, totalCount }: { onlineCount: number; totalCount: number }) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink shadow-sm">
      <span className="h-2 w-2 rounded-full bg-status-online motion-safe:animate-ping" />
      {onlineCount} / {totalCount} Layanan Aktif
    </div>
  );
}

function DashboardGreeting({ name, onlineCount, totalCount }: { name?: string; onlineCount: number; totalCount: number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-ink">
          Selamat datang, {name || "Operator"} 👋
        </h1>
        <p className="mt-0.5 text-xs text-ink/55">
          Monitoring ketersediaan, performa server, dan status layanan digital Pemerintah Provinsi Jawa Barat secara realtime.
        </p>
      </div>
      <LiveAlertBadge onlineCount={onlineCount} totalCount={totalCount} />
    </div>
  );
}

interface PageHeaderProps {
  title: string;
  subtitle: string;
  icon?: React.ElementType;
  tag?: string;
}

function PageHeader({ title, subtitle, icon: Icon, tag }: PageHeaderProps) {
  return (
    <div className="space-y-0.5">
      {tag && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-brand">
          {Icon && <Icon className="h-3 w-3" />}
          {tag}
        </span>
      )}
      <h1 className="text-xl font-bold tracking-tight text-ink">{title}</h1>
      <p className="text-xs text-ink/55">{subtitle}</p>
    </div>
  );
}

function DashboardContent() {
  const { user } = useAuth();
  const { applications: applicationsData, unreadCount } = useMonitoringData();
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTabId>("dashboard");

  const appMetrics = useMemo(() => {
    const total = applicationsData.length;
    const online = applicationsData.filter((a: any) => !a.status || a.status === "ONLINE" || a.status === "NORMAL").length;
    const warning = applicationsData.filter((a: any) => a.status === "WARNING").length;
    const offline = applicationsData.filter((a: any) => a.status === "OFFLINE" || a.status === "CRITICAL").length;
    const maintenance = applicationsData.filter((a: any) => a.status === "MAINTENANCE").length;

    const onlinePct = total > 0 ? ((online / total) * 100).toFixed(2) : "0";
    const offlinePct = total > 0 ? ((offline / total) * 100).toFixed(2) : "0";

    return [
      { key: "total", label: "Total Aplikasi", value: String(total), subLabel: "Semua layanan terdaftar di Jabar", subtext: "Semua layanan terdaftar di Jabar", variant: "neutral" },
      { key: "online", label: "Aktif (Online)", value: String(online), subLabel: `${onlinePct}% beroperasi aktif`, subtext: `${onlinePct}% beroperasi aktif`, variant: "online" },
      { key: "warning", label: "Peringatan (Warning)", value: String(warning), subLabel: "Respons lambat / perlu perhatian", subtext: "Respons lambat / perlu perhatian", variant: "warning" },
      { key: "offline", label: "Non-Aktif (Offline)", value: String(offline), subLabel: `${offlinePct}% layanan non-aktif`, subtext: `${offlinePct}% layanan non-aktif`, variant: "offline" },
      { key: "maintenance", label: "Pemeliharaan", value: String(maintenance), subLabel: maintenance > 0 ? `${maintenance} layanan dalam pemeliharaan` : "Tidak ada layanan pemeliharaan", subtext: maintenance > 0 ? `${maintenance} layanan dalam pemeliharaan` : "Tidak ada layanan pemeliharaan", variant: "maintenance" },
    ];
  }, [applicationsData]);

  const onlineMetricVal = Number(appMetrics.find((m) => m.key === "online")?.value || 0);
  const totalMetricVal = Number(appMetrics.find((m) => m.key === "total")?.value || 0);

  const handleNav = (tab: NavTabId | string) => {
    setActiveTab(tab as NavTabId);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-dvh bg-canvas">
      <MonitoringSidebar
        isOpen={isSidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        unreadNotifCount={unreadCount}
      />

      <div className="lg:pl-64 flex flex-col min-h-dvh">
        <MonitoringHeader
          onOpenSidebar={() => setSidebarOpen(true)}
          onNavigateTab={handleNav}
        />

        <main className="flex-1 p-4 sm:p-5 space-y-4 md:space-y-6">
          {activeTab === "dashboard" && (
            <>
              <DashboardGreeting name={user?.name} onlineCount={onlineMetricVal} totalCount={totalMetricVal} />
              
              {/* PERBAIKAN 1: Pembungkus Kartu Metrik - Pastikan 5 kolom sejajar */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                {appMetrics.map((metric) => (
                  <StatusCard key={metric.key} metric={metric as any} />
                ))}
              </div>
              
              {/* PERBAIKAN 2: Pembungkus Grafik - Pastikan sejajar 2:1 */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                  <StatusTrendChart title="Grafik Status Aplikasi" appMetrics={appMetrics} />
                </div>
                <div className="lg:col-span-1">
                  <StatusDonutChart appMetrics={appMetrics} />
                </div>
              </div>

              {/* Pembungkus Daftar Status Non-Aktif & Uptime - Sejajar 2:1 */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                  <DashboardIncidentList
                    limit={5}
                    applications={applicationsData}
                    onViewAll={() => setActiveTab("incidents")}
                  />
                </div>
                <div className="lg:col-span-1">
                  <TopUptimeWidget limit={6} onViewAll={() => setActiveTab("uptime")} />
                </div>
              </div>
              
              <DashboardOpdSummary 
                applications={applicationsData}
                onViewAll={() => setActiveTab("opd")} 
              />
            </>
          )}

          {activeTab === "uptime" && (
            <div className="space-y-4">
              <PageHeader title="Daftar Aplikasi & Uptime" subtitle="Pemantauan ketersediaan 30-hari, ping response time, dan validitas SSL per layanan" icon={Activity} tag="Status Layanan" />
              <UptimeList />
            </div>
          )}

          {activeTab === "incidents" && (
            <div className="space-y-4">
              <PageHeader title="Status Aktif & Non-Aktif Layanan" subtitle="Pantau, kelola, dan perbarui status layanan Aktif dan Non-Aktif per Perangkat Daerah" tag="Status Layanan" />
              <IncidentManagementView />
            </div>
          )}

          {activeTab === "opd" && (
            <div className="space-y-4">
              <PageHeader title="Dashboard Perangkat Daerah (OPD)" subtitle="Pemantauan kinerja sistem per instansi Pemerintah Provinsi Jawa Barat" tag="Per OPD" />
              <OpdSummaryGrid applications={applicationsData} />
            </div>
          )}

          {activeTab === "ssl" && (
            <div className="space-y-4">
              <PageHeader title="Pemantauan Sertifikat SSL/TLS" subtitle="Audit keamanan dan peringatan dini masa berlaku sertifikat HTTPS seluruh domain" tag="Keamanan SSL" />
              <SslMonitorView />
            </div>
          )}

          {activeTab === "response_time" && (
            <div className="space-y-4">
              <PageHeader title="Waktu Respons Aplikasi (Response Time)" subtitle="Analisis latensi dan performa response time layanan digital per OPD secara periodik" tag="Analisis Latensi" />
              <ResponseTimeView />
            </div>
          )}

          {activeTab === "laporan_uptime" && (
            <div className="space-y-4">
              <PageHeader title="Laporan Uptime Layanan" subtitle="Rekap uptime real-time, rincian target SLA, selisih ketercapaian, dan kepatuhan layanan per Perangkat Daerah" tag="Laporan Uptime & SLA" />
              <UptimeReportView />
            </div>
          )}

          {activeTab === "laporan_gangguan" && (
            <div className="space-y-4">
              <PageHeader title="Laporan Status Non-Aktif" subtitle="Rekap historis status Non-Aktif, analisis penyebab, dan tingkat pemulihan layanan per periode" tag="Laporan Non-Aktif" />
              <DisruptionReportView />
            </div>
          )}

          {activeTab === "ekspor" && (
            <div className="space-y-4">
              <PageHeader title="Ekspor & Unduh Laporan" subtitle="Generate dan unduh laporan uptime SLA, status Non-Aktif, atau SSL dalam format PDF, Excel, atau CSV" tag="Ekspor Data" />
              <ExportReportView />
            </div>
          )}

          {activeTab === "notifikasi" && (
            <div className="space-y-4">
              <PageHeader title="Pusat Notifikasi" subtitle="Kelola notifikasi status Aktif & Non-Aktif serta peringatan sistem per OPD" tag="Notifikasi" />
              <NotificationsView />
            </div>
          )}

          {activeTab === "user_role" && (
            <div className="space-y-4">
              <PageHeader title="Manajemen Pengguna & Role" subtitle="Kelola akun pengguna, hak akses berbasis role (RBAC), dan lingkup akses per OPD" tag="Akses & Keamanan" />
              <UserRoleView />
            </div>
          )}

          {activeTab === "integrasi" && (
            <div className="space-y-4">
              <PageHeader title="Konfigurasi Integrasi Sistem" subtitle="Kelola koneksi WhatsApp Bot, uji SMTP Email, dan uji Webhook eksternal" tag="Integrasi" />
              <IntegrationsView />
            </div>
          )}

          {activeTab === "audit_trail" && (
            <div className="space-y-4">
              <PageHeader title="Audit Trail & Log Aktivitas" subtitle="Rekam jejak aktivitas pengguna, perubahan konfigurasi, dan aksi kritis sistem" tag="Keamanan & Audit" />
              <AuditTrailView />
            </div>
          )}

          {activeTab === "settings" && (
            <div className="space-y-4">
              <PageHeader title="Pengaturan Sistem & Retensi" subtitle="Konfigurasi auto-cleanup screenshot (14/30 hari), interval pengecekan default, dan target SLA" tag="Pengaturan" />
              <SettingsView />
            </div>
          )}
        </main>

        <footer className="border-t border-border px-5 py-3 text-center text-[11px] text-ink/35">
          © 2026 Dinas Komunikasi dan Informatika Provinsi Jawa Barat · Monitoring System APTIKA v2.0
        </footer>
      </div>
      <LoginModal />
    </div>
  );
}

export default function MonitoringPage() {
  return (
    <MonitoringDataProvider>
      <DashboardContent />
    </MonitoringDataProvider>
  );
}
