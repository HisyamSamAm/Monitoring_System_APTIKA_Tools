const WIB_DATETIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const WIB_CLOCK_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function toValidDate(input: string | Date | null | undefined): Date | null {
  if (!input) return null;
  const d = input instanceof Date ? input : new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatWibDateTime(input: string | Date | null | undefined): string {
  const d = toValidDate(input);
  if (!d) return "-";
  return `${WIB_DATETIME_FORMATTER.format(d)} WIB`;
}

export function formatWibClock(date: Date | null | undefined): string {
  const d = toValidDate(date);
  if (!d) return "-";
  return `${WIB_CLOCK_FORMATTER.format(d)} WIB`;
}
