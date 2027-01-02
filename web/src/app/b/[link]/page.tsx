import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Receipt } from "@/features/billing/components/receipt";
import { isServerConfigured } from "@/lib/supabase/env";
import { billByLink } from "@/lib/whatsapp/guest-server";

export const metadata: Metadata = { title: "Your bill", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** The bill a guest opens from WhatsApp. */
export default async function GuestBillPage({ params }: { params: Promise<{ link: string }> }) {
  await connection();
  const bill = isServerConfigured() ? await billByLink((await params).link) : null;
  if (!bill) notFound();
  return (
    <main className="min-h-dvh bg-muted px-4 py-8">
      <h1 className="sr-only">Your bill from {bill.restaurantSnapshot.name}</h1>
      <div className="mx-auto max-w-sm rounded-xl bg-white p-3 shadow-sm">
        <Receipt bill={bill} />
      </div>
    </main>
  );
}
