function sanitizeSegment(value, fallback = "item", maxLen = 60) {
  if (!value) return fallback;
  const cleaned = String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return (cleaned || fallback).slice(0, maxLen);
}

module.exports = { sanitizeSegment };
