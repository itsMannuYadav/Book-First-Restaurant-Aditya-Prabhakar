import { DemoProvider } from "@/features/demo/demo-provider";
import { OwnerDemoShell } from "@/features/marketing/components/owner-demo-shell";
import { ROUTES } from "@/constants/routes";
import { pageMetadata } from "@/lib/seo/metadata";

/** The screens inside the sample share this, so Google lists the sample once. */
export const metadata = pageMetadata(ROUTES.ownerDemo);

export default function OwnerDemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <DemoProvider>
      <OwnerDemoShell>{children}</OwnerDemoShell>
    </DemoProvider>
  );
}
