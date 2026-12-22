import { Skeleton } from "@/components/ui/skeleton";
import type { AdminPlatform } from "@/lib/admin/platform-server";

/** Loading, error and "run the SQL first" states shared by the platform pages. */
export function PlatformGate({
  data,
  error,
  children,
}: {
  data: AdminPlatform | null;
  error: string;
  children: (data: AdminPlatform) => React.ReactNode;
}) {
  if (error) {
    return (
      <p role="alert" className="mt-6 rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
        {error}
      </p>
    );
  }
  if (!data) {
    return (
      <div className="mt-6 space-y-3">
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }
  return (
    <>
      {!data.ready ? (
        <p role="status" className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          You can look, but changes can’t be saved yet. Run <code>20261223000000_platform_settings.sql</code> in the Supabase SQL
          editor, then reload.
        </p>
      ) : null}
      {children(data)}
    </>
  );
}
