import { DemoProvider } from "@/features/demo/demo-provider";
import { OwnerDemoShell } from "@/features/marketing/components/owner-demo-shell";

export default function OwnerDemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <DemoProvider>
      <OwnerDemoShell>{children}</OwnerDemoShell>
    </DemoProvider>
  );
}
