"use client";

import { useEffect, useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { getApiBaseUrl } from "@/shared/lib/api-client";

export function resolveScreenshotSrc(src?: string | null): string | undefined {
  if (!src) return undefined;
  if (src.startsWith("/api/")) {
    return `${getApiBaseUrl()}${src}`;
  }
  return src;
}

interface ScreenshotPreviewProps {
  src?: string | null;
  alt?: string;
  title?: string;
  compact?: boolean;
}

export function ScreenshotPreview({
  src,
  alt = "Arsip tangkapan layar aplikasi",
  title = "Arsip tangkapan layar aplikasi",
  compact = false,
}: ScreenshotPreviewProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const resolvedSrc = resolveScreenshotSrc(src);

  if (compact) {
    return (
      <div className="overflow-hidden rounded-xl border border-subtle bg-surface-muted">
        {resolvedSrc && !failed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={resolvedSrc}
            alt={alt}
            className="h-44 w-full bg-surface object-cover object-top"
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="flex h-44 flex-col items-center justify-center p-4 text-ink-muted">
            <ImageIcon className="mb-2 h-6 w-6 opacity-50" aria-hidden="true" />
            <span className="text-[11px] font-medium">Tangkapan layar belum tersedia</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <section>
      <h4 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
        <ImageIcon className="h-4 w-4 text-brand" aria-hidden="true" />
        {title}
      </h4>
      <div className="overflow-hidden rounded-2xl border border-subtle bg-surface-muted">
        {resolvedSrc && !failed ? (
          <div className="flex justify-center p-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={resolvedSrc}
              alt={alt}
              className="max-h-64 max-w-full rounded-xl border border-subtle bg-surface object-contain"
              onError={() => setFailed(true)}
            />
          </div>
        ) : (
          <div className="flex min-h-32 flex-col items-center justify-center p-4 text-ink-muted">
            <ImageIcon className="mb-2 h-8 w-8 opacity-50" aria-hidden="true" />
            <span className="text-xs font-medium">Arsip tangkapan layar belum tersedia</span>
          </div>
        )}
      </div>
    </section>
  );
}
