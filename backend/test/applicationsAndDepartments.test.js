const assert = require("node:assert/strict");
const test = require("node:test");

const { listDepartments } = require("../src/modules/departments/departments.service");
const { listApplications, createApplication } = require("../src/modules/applications/applications.service");

test("listDepartments returns sorted lightweight OPD options with app counts", async () => {
  const fakeDb = {
    department: {
      findMany: async () => [
        { id: 2, code: "disdik", name: "Dinas Pendidikan", _count: { applications: 12 } },
        { id: 1, code: "diskominfo", name: "Dinas Komunikasi", _count: { applications: 20 } },
      ],
    },
  };
  const list = await listDepartments(fakeDb);
  assert.deepEqual(list, [
    { id: 2, code: "disdik", name: "Dinas Pendidikan", appCount: 12 },
    { id: 1, code: "diskominfo", name: "Dinas Komunikasi", appCount: 20 },
  ]);
});

test("listApplications pushes ?opd filter down to Prisma where clause", async () => {
  let capturedWhere = null;
  const fakeDb = {
    application: {
      findMany: async ({ where }) => {
        capturedWhere = where;
        return [{ id: 10, name: "Portal Jabar", department: { code: "diskominfo", name: "Diskominfo" } }];
      },
    },
    uptimeDailySummary: { findMany: async () => [] },
    screenshot: { findMany: async () => [] },
  };
  const apps = await listApplications({ opdCode: "DISKOMINFO" }, fakeDb);
  assert.equal(apps.length, 1);
  assert.deepEqual(capturedWhere, {
    department: { code: { equals: "diskominfo", mode: "insensitive" } },
  });
});

test("createApplication uses defaultIntervalSeconds and defaultSlaTarget from system_settings when omitted", async () => {
  let createdData = null;
  const fakeDb = {
    systemSetting: {
      findMany: async () => [
        { key: "default_interval_seconds", value: "120" },
        { key: "default_sla_target", value: "99.85" },
      ],
    },
    department: {
      findFirst: async () => ({ id: 5, code: "diskominfo", name: "Diskominfo" }),
    },
    application: {
      create: async ({ data }) => {
        createdData = data;
        return { id: 99, ...data };
      },
    },
    auditLog: { create: async () => null },
  };
  await createApplication(
    { name: "Tes App", url: "https://jabarprov.go.id", departmentCode: "diskominfo" },
    { id: 1, roleKey: "super_admin" },
    fakeDb
  );
  assert.equal(createdData.intervalSeconds, 120);
  assert.equal(createdData.slaTargetPercent, 99.85);
});
