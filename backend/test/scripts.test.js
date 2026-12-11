const assert = require("node:assert/strict");
const test = require("node:test");
const bcrypt = require("bcryptjs");

const { bootstrapAdmin } = require("../scripts/bootstrap-admin");
const { reconcileProduction, isMalformedTargetUrl } = require("../scripts/reconcile-production");

test("bootstrapAdmin rejects missing or short passwords without touching DB", async () => {
  let called = false;
  const prisma = {
    role: { upsert: async () => { called = true; } },
    user: { upsert: async () => { called = true; } },
  };

  await assert.rejects(
    () => bootstrapAdmin({ prisma, env: { ADMIN_EMAIL: "admin@test.id", ADMIN_PASSWORD: "short" } }),
    /minimal 10 karakter/i
  );
  assert.equal(called, false);
});

test("bootstrapAdmin upserts 4 canonical roles and creates bcryptjs-hashed admin idempotently", async () => {
  const roles = new Map();
  let savedUser = null;
  const prisma = {
    role: {
      upsert: async ({ where, create }) => {
        const existing = roles.get(where.name);
        if (existing) return existing;
        const row = { id: roles.size + 1, ...create };
        roles.set(where.name, row);
        return row;
      },
    },
    user: {
      upsert: async ({ where, create, update }) => {
        savedUser = savedUser ? { ...savedUser, ...update } : { id: 1, ...where, ...create };
        return savedUser;
      },
    },
  };

  const res1 = await bootstrapAdmin({
    prisma,
    env: { ADMIN_EMAIL: "admin@jabarprov.go.id", ADMIN_NAME: "Super Admin", ADMIN_PASSWORD: "StrongPassword!2026" },
  });
  const res2 = await bootstrapAdmin({
    prisma,
    env: { ADMIN_EMAIL: "admin@jabarprov.go.id", ADMIN_NAME: "Super Admin", ADMIN_PASSWORD: "StrongPassword!2026" },
  });

  assert.equal(res1.rolesUpserted, 4);
  assert.equal(res2.rolesUpserted, 4);
  assert.deepEqual([...roles.keys()].sort(), ["ADMIN", "ADMIN_OPD", "OPERATOR", "PIMPINAN"]);
  assert.equal(await bcrypt.compare("StrongPassword!2026", savedUser.password), true);
  assert.equal(savedUser.roleId, roles.get("ADMIN").id);
});

test("isMalformedTargetUrl flags private IPs, concatenated URLs, and known typo domains", () => {
  assert.equal(isMalformedTargetUrl("http://10.200.26.24/"), true);
  assert.equal(isMalformedTargetUrl("https://play.google.com/storehttps://apps.apple.com/id"), true);
  assert.equal(isMalformedTargetUrl("https://maung-spmb.jabaprprov.go.id"), true);
  assert.equal(isMalformedTargetUrl("https://jabarprov.go.id/"), false);
});

test("reconcileProduction dryRun reports changes without mutating DB, and apply fixes stale records", async () => {
  const updates = [];
  let deletedSummaries = 0;
  const apps = [
    { id: 1, name: "Private App", url: "http://10.200.26.24/", isActive: true, status: "OFFLINE" },
    { id: 2, name: "Healthy App", url: "https://jabarprov.go.id/", isActive: true, status: "ONLINE" },
  ];
  const openIncidents = [
    { id: 10, applicationId: 2, status: "open", timeline: [], application: apps[1] },
    { id: 11, applicationId: 1, status: "open", timeline: [], application: apps[0] },
  ];

  const prisma = {
    application: {
      findMany: async () => apps,
      update: async (args) => updates.push({ model: "application", args }),
    },
    incident: {
      findMany: async () => openIncidents,
      update: async (args) => updates.push({ model: "incident", args }),
    },
    uptimeDailySummary: {
      deleteMany: async () => {
        deletedSummaries = 5;
        return { count: 5 };
      },
    },
  };

  const dry = await reconcileProduction({ prisma, dryRun: true, resetSummaries: true });
  assert.equal(dry.deactivatedUrls.length, 1);
  assert.equal(dry.resolvedStaleIncidents, 1);
  assert.equal(updates.length, 0);
  assert.equal(deletedSummaries, 0);

  const applied = await reconcileProduction({ prisma, dryRun: false, resetSummaries: true });
  assert.equal(applied.deactivatedUrls.length, 1);
  assert.equal(applied.resolvedStaleIncidents, 1);
  assert.equal(applied.summariesCleared, 5);
  assert.equal(updates.length, 2);
});
