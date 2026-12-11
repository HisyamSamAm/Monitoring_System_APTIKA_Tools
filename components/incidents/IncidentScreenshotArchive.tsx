"use client";

import { useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { getApiBaseUrl } from "@/lib/api-client";

function resolveScreenshotSrc(src?: string): string | undefined {
  if (!src) return undefined;
  if (src.startsWith("/api/")) {
    return `${getApiBaseUrl()}${src}`;
  }
  return src;
}

export function IncidentScreenshotArchive({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveScreenshotSrc(src);

  return (
    <section>
      <h4 className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink">
        <ImageIcon className="h-4 w-4 text-brand" aria-hidden="true" />
        Arsip tangkapan layar aplikasi
      </h4>
      <div className="overflow-hidden rounded-xl border border-border bg-canvas">
        {resolvedSrc && !failed ? (
          <div className="flex justify-center p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={resolvedSrc}
              alt="Arsip tangkapan layar aplikasi"
              className="max-h-64 max-w-full rounded-md border border-border bg-white object-contain"
              onError={() => setFailed(true)}
            />
          </div>
        ) : (
          <div className="flex min-h-32 flex-col items-center justify-center p-4 text-ink/60">
            <ImageIcon className="mb-2 h-8 w-8 opacity-50" aria-hidden="true" />
            <span className="text-xs font-medium">Arsip tangkapan layar belum tersedia</span>
          </div>
        )}
      </div>
    </section>
  );
}
