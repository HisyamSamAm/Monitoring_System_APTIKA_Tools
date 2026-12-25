"use client";

import * as Dialog from "@radix-ui/react-dialog";

import { StatusInspectorPanel } from "./StatusInspectorPanel";
import type { ApiEventStatus, ServiceStatusEvent, StatusEventSeverity } from "./types";

export const SEVERITY_CONFIG: Record<StatusEventSeverity, { label: string; badgeClass: string }> = {
  critical: {
    label: "Non-Aktif / Kritis",
    badgeClass:
      "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] dark:bg-[#2A1418] dark:text-[#FCA5A5] dark:border-[#7F1D1D]/50",
  },
  major: {
    label: "Peringatan / Lambat",
    badgeClass:
      "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A] dark:bg-[#291E0E] dark:text-[#FCD34D] dark:border-[#92400E]/50",
  },
  minor: {
    label: "Minor",
    badgeClass:
      "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] dark:bg-[#172554]/50 dark:text-[#93C5FD] dark:border-[#1E40AF]/50",
  },
  info: {
    label: "Informasi",
    badgeClass:
      "bg-surface-muted text-ink-secondary border-subtle",
  },
};

interface StatusDetailModalProps {
  eventItem: ServiceStatusEvent | null;
  onClose: () => void;
  onUpdateStatus: (id: string, newStatus: ApiEventStatus, note?: string) => void | Promise<void>;
  onRecheck?: () => void | Promise<void>;
}

export function StatusDetailModal({
  eventItem,
  onClose,
  onUpdateStatus,
  onRecheck,
}: StatusDetailModalProps) {
  return (
    <Dialog.Root
      open={Boolean(eventItem)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[90vh] w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-card border border-subtle bg-surface p-3 shadow-2xl focus:outline-none">
          <Dialog.Title className="sr-only">
            {eventItem ? `Detail Status ${eventItem.appName}` : "Detail Status Layanan"}
          </Dialog.Title>
          <Dialog.Description className="sr-only">
            Panel inspeksi tangkapan layar, kronologi pemeriksaan, dan pembaruan status layanan.
          </Dialog.Description>
          <div className="overflow-y-auto">
            {eventItem && (
              <StatusInspectorPanel
                eventItem={eventItem}
                onUpdateStatus={onUpdateStatus}
                onRecheck={onRecheck}
                onClose={onClose}
              />
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
