require("dotenv").config();
const defaultPrisma = require("../src/shared/db/prisma");

const PRIVATE_IP_RE = /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

function isMalformedTargetUrl(rawUrl) {
  const value = String(rawUrl || "").trim();
  if (!value) return true;
  if ((value.match(/https?:\/\//gi) || []).length > 1) return true;
  if (/jabaprprov\.go\.id/i.test(value)) return true;
  try {
    const u = new URL(value);
    if (!["http:", "https:"].includes(u.protocol)) return true;
    if (PRIVATE_IP_RE.test(u.hostname) || u.hostname === "localhost") return true;
    return false;
  } catch {
    return true;
  }
}

async function reconcileProduction({
  prisma = defaultPrisma,
  dryRun = true,
  resetSummaries = false,
} = {}) {
  const apps = await prisma.application.findMany({ where: { isActive: true } });
  const malformed = apps.filter((a) => isMalformedTargetUrl(a.url));

  const openIncidents = await prisma.incident.findMany({
    where: { status: { not: "resolved" } },
    include: { application: true },
  });
  const staleIncidents = openIncidents.filter(
    (inc) => String(inc.application?.status || "").toUpperCase() === "ONLINE"
  );

  let summariesCleared = 0;

  if (!dryRun) {
    for (const app of malformed) {
      await prisma.application.update({
        where: { id: app.id },
        data: {
          isActive: false,
          lastCheckReason: "Dinonaktifkan oleh rekonsiliasi: URL privat atau tidak valid",
        },
      });
    }

    const now = new Date();
    for (const inc of staleIncidents) {
      const timeline = Array.isArray(inc.timeline) ? [...inc.timeline] : [];
      timeline.push({
        time: now.toISOString(),
        note: "Ditutup otomatis oleh skrip rekonsiliasi: layanan sudah berstatus Aktif.",
      });
      await prisma.incident.update({
        where: { id: inc.id },
        data: { status: "resolved", resolvedAt: now, duration: "Pulih", timeline },
      });
    }

    if (resetSummaries) {
      const deleted = await prisma.uptimeDailySummary.deleteMany({});
      summariesCleared = deleted.count || 0;
    }
  }

  return {
    dryRun,
    deactivatedUrls: malformed.map((a) => `${a.name} (${a.url})`),
    resolvedStaleIncidents: staleIncidents.length,
    summariesCleared,
  };
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2));
  const dryRun = !args.has("--apply");
  const resetSummaries = args.has("--reset-summaries");

  reconcileProduction({ dryRun, resetSummaries })
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
      return defaultPrisma.$disconnect();
    })
    .catch(async (err) => {
      console.error("Rekonsiliasi gagal:", err.message);
      await defaultPrisma.$disconnect();
      process.exit(1);
    });
}

module.exports = { reconcileProduction, isMalformedTargetUrl };
