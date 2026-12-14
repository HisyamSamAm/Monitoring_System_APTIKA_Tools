const assert = require("node:assert/strict");
const test = require("node:test");

const { getSettings, updateSettings } = require("../src/modules/settings/settings.service");
const { recordAuditLog } = require("../src/modules/audit/audit.service");

test("getSettings falls back to constants when system_settings table is empty or fails", async () => {
  const emptyDb = { systemSetting: { findMany: async () => [] } };
  const defaults = await getSettings(emptyDb, {});
  assert.deepEqual(defaults, {
    screenshotRetentionDays: 14,
    logRetentionHours: 72,
    defaultIntervalSeconds: 300,
    defaultSlaTarget: 99.5,
  });

  const brokenDb = {
    systemSetting: {
      findMany: async () => {
        throw new Error("table unavailable");
      },
    },
  };
  const fallback = await getSettings(brokenDb, { SCREENSHOT_RETENTION_DAYS: "30" });
  assert.equal(fallback.screenshotRetentionDays, 30);
});

test("updateSettings validates bounds, persists rows, and writes audit log", async () => {
  const saved = new Map();
  const audits = [];
  const fakeDb = {
    systemSetting: {
      findMany: async () => [...saved.entries()].map(([key, value]) => ({ key, value })),
      upsert: async ({ where, create }) => {
        saved.set(where.key, create.value);
      },
    },
    auditLog: {
      create: async ({ data }) => {
        audits.push(data);
        return data;
      },
    },
  };

  await assert.rejects(
    () => updateSettings({ screenshotRetentionDays: 7 }, 1, fakeDb),
    (err) => err.status === 400
  );

  const updated = await updateSettings(
    { screenshotRetentionDays: 30, defaultIntervalSeconds: 120, defaultSlaTarget: 99.9 },
    1,
    fakeDb
  );
  assert.equal(updated.screenshotRetentionDays, 30);
  assert.equal(updated.defaultIntervalSeconds, 120);
  assert.equal(updated.defaultSlaTarget, 99.9);
  assert.equal(audits.length, 1);
  assert.equal(audits[0].action, "UPDATE_RETENTION_SETTINGS");
});

test("recordAuditLog never throws when DB create fails", async () => {
  const result = await recordAuditLog(
    {
      auditLog: {
        create: async () => {
          throw new Error("db error");
        },
      },
    },
    { userId: 1, action: "TEST_ACTION", target: "X" }
  );
  assert.equal(result, null);
});
