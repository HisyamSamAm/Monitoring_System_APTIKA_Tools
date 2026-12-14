const assert = require("node:assert/strict");
const test = require("node:test");

const { listRoles, createUser } = require("../src/modules/users/users.service");

test("listRoles includes non-empty scopeDescription and permissions for every role", async () => {
  const fakeDb = {
    role: {
      findMany: async () => [
        { id: 1, name: "ADMIN", description: "Super Admin APTIKA", _count: { users: 2 } },
        { id: 2, name: "ADMIN_OPD", description: "Admin OPD", _count: { users: 5 } },
        { id: 3, name: "PIMPINAN", description: "Eksekutif", _count: { users: 1 } },
      ],
    },
  };
  const roles = await listRoles(fakeDb);
  assert.equal(roles.length, 3);
  for (const r of roles) {
    assert.equal(typeof r.scopeDescription, "string");
    assert.equal(r.scopeDescription.length > 0, true);
    assert.equal(Array.isArray(r.permissions), true);
  }
});

test("createUser rejects passwords shorter than 8 chars with status 400", async () => {
  await assert.rejects(
    () => createUser({ name: "Budi", email: "budi@jabarprov.go.id", password: "123", role: "operator" }, 1, {}),
    (err) => err.status === 400
  );
});
