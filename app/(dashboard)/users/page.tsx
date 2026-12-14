import { SuperAdminGuard } from "@/features/auth/SuperAdminGuard";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { UserRoleView } from "@/features/users/UserRoleView";

export default function UsersPage() {
  return (
    <SuperAdminGuard>
      <div className="space-y-4">
        <PageHeader
          title="Manajemen User & Role"
          subtitle="Kelola akun pengguna, lingkup Perangkat Daerah, dan hak akses berbasis peran"
          tag="Administrasi"
        />
        <UserRoleView />
      </div>
    </SuperAdminGuard>
  );
}
