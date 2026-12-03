export interface ScreenshotArchiveApplication {
  name?: string | null;
  department?: { code?: string | null } | null;
}

// Match the file names written by backend/workers/monitoringWorker.js.
function sanitizeSegment(value?: string | null) {
  return value?.toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function getScreenshotArchiveUrl(application?: ScreenshotArchiveApplication | null) {
  const department = sanitizeSegment(application?.department?.code);
  const name = sanitizeSegment(application?.name);

  return department && name ? `/screenshots/${department}/${name}.webp` : undefined;
}
