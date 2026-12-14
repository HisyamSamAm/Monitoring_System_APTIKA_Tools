const assert = require("node:assert/strict");
const test = require("node:test");

const { parseIntId } = require("../src/shared/utils/id");
const {
  formatWibDateTime,
  formatWibTime,
  getWibDateKey,
  getWibMonthKey,
  getWibStartDate,
  computeWibDateBucket,
  formatDurationMinutes,
} = require("../src/shared/utils/time");
const { sanitizeSegment } = require("../src/shared/utils/sanitize");
const { runInChunks } = require("../src/shared/utils/chunk");

test("parseIntId accepts strictly positive integer strings and rejects floats/junk", () => {
  assert.equal(parseIntId("42"), 42);
  assert.equal(parseIntId(7), 7);
  assert.equal(parseIntId("0"), null);
  assert.equal(parseIntId("-5"), null);
  assert.equal(parseIntId("12abc"), null);
  assert.equal(parseIntId("3.14"), null);
});

test("WIB time helpers stay on Asia/Jakarta across UTC midnight and month boundary", () => {
  // 2026-04-30T18:30:00Z === 2026-05-01 01:30 WIB
  const boundary = new Date("2026-04-30T18:30:00Z");
  assert.equal(getWibDateKey(boundary), "2026-05-01");
  assert.deepEqual(getWibMonthKey(boundary), { key: "2026-05", label: "Mei 2026" });
  const formatted = formatWibDateTime(boundary);
  assert.match(formatted, /01.*Mei.*2026.*01[.:]30.*WIB/i);
  assert.match(formatWibTime(boundary), /^01[.:]30 WIB$/);
  assert.equal(computeWibDateBucket(boundary).toISOString(), "2026-05-01T00:00:00.000Z");
  assert.equal(getWibStartDate(7, boundary.getTime()).toISOString(), "2026-04-25T00:00:00.000Z");
});

test("formatDurationMinutes formats minutes and hours cleanly", () => {
  const start = new Date("2026-05-01T00:00:00Z");
  assert.equal(formatDurationMinutes(start, new Date("2026-05-01T00:00:10Z")), "1 mnt");
  assert.equal(formatDurationMinutes(start, new Date("2026-05-01T01:25:00Z")), "1 jam 25 mnt");
  assert.equal(formatDurationMinutes(start, new Date("2026-05-01T02:00:00Z")), "2 jam");
});

test("sanitizeSegment strips unsafe chars and runInChunks respects batch size", async () => {
  assert.equal(sanitizeSegment("../Diskominfo Jabar!", "misc"), "diskominfo-jabar");
  assert.equal(sanitizeSegment("", "misc"), "misc");
  const order = [];
  await runInChunks([1, 2, 3, 4, 5], 2, async (n) => {
    order.push(n);
  });
  assert.deepEqual(order, [1, 2, 3, 4, 5]);
});
