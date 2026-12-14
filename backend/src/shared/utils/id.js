function parseIntId(raw) {
  if (typeof raw === "number") {
    return Number.isSafeInteger(raw) && raw > 0 ? raw : null;
  }
  const str = String(raw ?? "").trim();
  if (!/^\d+$/.test(str)) return null;
  const parsed = Number.parseInt(str, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

module.exports = { parseIntId };
