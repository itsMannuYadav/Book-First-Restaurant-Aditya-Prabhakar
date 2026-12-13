import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { StaffLoginForm } from "@/features/staff/components/staff-login-form";

export const metadata: Metadata = {
  title: "Staff sign in",
  robots: { index: false },
};

export default function StaffLoginPage() {
  return (
    <AuthShell>
      <Suspense fallback={null}>
        <StaffLoginForm />
      </Suspense>
    </AuthShell>
  );
}
