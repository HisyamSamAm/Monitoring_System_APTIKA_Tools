const WIB_TIMEZONE = "Asia/Jakarta";
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const MONTH_NAMES_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const wibDateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: WIB_TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const wibTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: WIB_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function toValidDate(dateInput) {
  if (dateInput === null || dateInput === undefined || dateInput === "") return null;
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatWibDateTime(dateInput) {
  const d = toValidDate(dateInput);
  if (!d) return "-";
  return `${wibDateTimeFormatter.format(d)} WIB`;
}

function formatWibTime(dateInput) {
  const d = toValidDate(dateInput);
  if (!d) return "-";
  return `${wibTimeFormatter.format(d)} WIB`;
}

function getWibDateKey(dateInput) {
  const d = toValidDate(dateInput);
  if (!d) return null;
  return new Date(d.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

function getWibMonthKey(dateInput) {
  const d = toValidDate(dateInput);
  if (!d) return null;
  const wib = new Date(d.getTime() + WIB_OFFSET_MS);
  const year = wib.getUTCFullYear();
  const monthIdx = wib.getUTCMonth();
  return {
    key: `${year}-${String(monthIdx + 1).padStart(2, "0")}`,
    label: `${MONTH_NAMES_ID[monthIdx]} ${year}`,
  };
}

function getWibStartDate(daysBack, nowMs = Date.now()) {
  const wib = new Date(nowMs + WIB_OFFSET_MS);
  wib.setUTCHours(0, 0, 0, 0);
  wib.setUTCDate(wib.getUTCDate() - (daysBack - 1));
  return new Date(`${wib.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

function computeWibDateBucket(now = new Date()) {
  const key = getWibDateKey(now);
  if (!key) return null;
  return new Date(`${key}T00:00:00.000Z`);
}

function formatDurationMinutes(startedAt, endedAt = new Date()) {
  const start = toValidDate(startedAt);
  const end = toValidDate(endedAt);
  if (!start || !end) return "1 mnt";
  const mins = Math.max(1, Math.round((end.getTime() - start.getTime()) / 60_000));
  if (mins < 60) return `${mins} mnt`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h} jam ${m} mnt` : `${h} jam`;
}

module.exports = {
  WIB_TIMEZONE,
  WIB_OFFSET_MS,
  formatWibDateTime,
  formatWibTime,
  getWibDateKey,
  getWibMonthKey,
  getWibStartDate,
  computeWibDateBucket,
  formatDurationMinutes,
};
