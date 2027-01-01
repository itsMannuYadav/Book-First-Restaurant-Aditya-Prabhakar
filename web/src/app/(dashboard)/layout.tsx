import { RequireAuth } from "@/features/auth/components/require-auth";
import { DashboardShell } from "@/features/dashboard/components/dashboard-shell";
import { ModuleGuard } from "@/features/dashboard/components/module-guard";
import { OwnerLanguageProvider } from "@/features/dashboard/components/owner-language";
import { PRIVATE_PAGE } from "@/lib/seo/metadata";

export const metadata = PRIVATE_PAGE;

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <OwnerLanguageProvider>
      <RequireAuth>
        <DashboardShell>
          <ModuleGuard>{children}</ModuleGuard>
        </DashboardShell>
      </RequireAuth>
    </OwnerLanguageProvider>
  );
}
