import { RequireAdmin } from "@/features/admin/components/require-admin";
import { AdminShell } from "@/features/admin/components/admin-shell";
import { PRIVATE_PAGE } from "@/lib/seo/metadata";

export const metadata = PRIVATE_PAGE;

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RequireAdmin>
      <AdminShell>{children}</AdminShell>
    </RequireAdmin>
  );
}
