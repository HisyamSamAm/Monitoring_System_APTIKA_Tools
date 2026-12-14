import assert from "node:assert/strict";
import test from "node:test";

import { mapRoleKey, canRoleEditIncidents, canRoleManageApps } from "../shared/lib/role-utils.ts";
import { apiFetch, getAuthToken, setAuthSession, clearAuthSession } from "../shared/lib/api-client.ts";

test("mapRoleKey maps PIMPINAN to read-only executive and ADMIN_OPD/OPERATOR_OPD to admin_opd", () => {
  assert.equal(mapRoleKey("ADMIN"), "super_admin");
  assert.equal(mapRoleKey("ADMIN_OPD"), "admin_opd");
  assert.equal(mapRoleKey("OPERATOR_OPD"), "admin_opd");
  assert.equal(mapRoleKey("OPERATOR"), "operator");
  assert.equal(mapRoleKey("PIMPINAN"), "executive");
  assert.equal(mapRoleKey("unknown"), "executive");

  assert.equal(canRoleEditIncidents({ role: "executive" }), false);
  assert.equal(canRoleEditIncidents({ role: "admin_opd", opdCode: "disdik" }, "disdik"), true);
  assert.equal(canRoleEditIncidents({ role: "admin_opd", opdCode: "disdik" }, "diskominfo"), false);
  assert.equal(canRoleEditIncidents({ role: "operator" }, "diskominfo"), true);
  assert.equal(canRoleManageApps({ role: "executive" }), false);
  assert.equal(canRoleManageApps({ role: "super_admin" }), true);
});

test("apiFetch attaches sessionStorage Bearer token and clears session on 401", async () => {
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  setAuthSession("jwt-abc-123", { id: 1, name: "Admin" });
  assert.equal(getAuthToken(), "jwt-abc-123");

  let capturedAuth = null;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (_url, opts) => {
    capturedAuth = opts?.headers?.Authorization || opts?.headers?.authorization;
    return {
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      json: async () => ({ ok: true }),
    };
  };

  try {
    const res = await apiFetch("/api/applications");
    assert.equal(res.ok, true);
    assert.equal(capturedAuth, "Bearer jwt-abc-123");

    // 401 clears session
    globalThis.fetch = async () => ({
      ok: false,
      status: 401,
      headers: { get: () => "application/json" },
      json: async () => ({ message: "Token kedaluwarsa" }),
    });
    await assert.rejects(() => apiFetch("/api/applications"), /kedaluwarsa|401/i);
    assert.equal(getAuthToken(), null);
  } finally {
    clearAuthSession();
    globalThis.fetch = origFetch;
    delete globalThis.sessionStorage;
  }
});
