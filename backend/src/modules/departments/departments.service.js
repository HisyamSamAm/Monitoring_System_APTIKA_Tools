const prisma = require("../../shared/db/prisma");

async function listDepartments(db = prisma) {
  const rows = await db.department.findMany({
    select: {
      id: true,
      code: true,
      name: true,
      _count: { select: { applications: true } },
    },
    orderBy: { name: "asc" },
  });

  return rows.map((d) => ({
    id: d.id,
    code: d.code,
    name: d.name,
    appCount: d._count?.applications ?? 0,
  }));
}

module.exports = { listDepartments };
