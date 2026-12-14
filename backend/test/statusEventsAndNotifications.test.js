const assert = require("node:assert/strict");
const test = require("node:test");

const { listNotifications } = require("../src/modules/notifications/notifications.service");
const { formatStatusEventResponse } = require("../src/modules/status-events/statusEvents.service");

test("listNotifications formats timestamps strictly in Asia/Jakarta WIB and points targetUrl to /status", async () => {
  const fakeDb = {
    notification: {
      findMany: async () => [
        {
          id: 1,
          message: "Peringatan: Aplikasi Portal terdeteksi DOWN.",
          isRead: false,
          createdAt: new Date("2026-05-01T00:05:00Z"), // 07:05 WIB
          incident: { severity: "CRITICAL", application: { name: "Portal", department: { code: "diskominfo" } } },
        },
      ],
    },
  };
  const rows = await listNotifications(fakeDb);
  assert.equal(rows.length, 1);
  assert.match(rows[0].timestamp, /07[.:]05.*WIB/);
  assert.equal(rows[0].targetUrl, "/status");
});

test("formatStatusEventResponse normalizes legacy status values into canonical serviceStatus", () => {
  assert.equal(formatStatusEventResponse({ id: 1, status: "active" }).serviceStatus, "INACTIVE");
  assert.equal(formatStatusEventResponse({ id: 2, status: "resolved" }).serviceStatus, "ACTIVE");
  assert.equal(formatStatusEventResponse({ id: 3, status: "Selesai" }).serviceStatus, "ACTIVE");
});
