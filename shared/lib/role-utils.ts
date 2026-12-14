export type UserRole = "super_admin" | "admin_opd" | "operator" | "executive";

export interface RoleCheckSubject {
  role: UserRole;
  opdCode?: string | null;
}

export function mapRoleKey(rawRole: unknown): UserRole {
  const s = String(rawRole || "").trim().toLowerCase();
  if (s === "admin" || s === "super_admin" || s.includes("super")) return "super_admin";
  if (s === "admin_opd" || s === "operator_opd" || s.includes("opd")) return "admin_opd";
  if (s === "pimpinan" || s === "executive" || s.includes("eksekutif") || s.includes("exec")) {
    return "executive";
  }
  if (s === "operator") return "operator";
  return "executive";
}

export function roleLabelFor(role: UserRole): string {
  switch (role) {
    case "super_admin":
      return "Super Admin APTIKA";
    case "admin_opd":
      return "Admin Perangkat Daerah";
    case "operator":
      return "Operator Monitoring";
    default:
      return "Eksekutif Viewer";
  }
}

export function canRoleEditIncidents(user: RoleCheckSubject | null, targetOpdCode?: string): boolean {
  if (!user) return false;
  if (user.role === "super_admin" || user.role === "operator") return true;
  if (user.role === "admin_opd") {
    if (!targetOpdCode || !user.opdCode) return false;
    return user.opdCode.toLowerCase() === targetOpdCode.toLowerCase();
  }
  return false;
}

export function canRoleManageApps(user: RoleCheckSubject | null, targetOpdCode?: string): boolean {
  if (!user) return false;
  if (user.role === "super_admin" || user.role === "operator") return true;
  if (user.role === "admin_opd") {
    if (!targetOpdCode) return Boolean(user.opdCode);
    return Boolean(user.opdCode && user.opdCode.toLowerCase() === targetOpdCode.toLowerCase());
  }
  return false;
}
