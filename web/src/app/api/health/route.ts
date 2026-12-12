import { NextResponse } from "next/server";
import { serverEnvDiagnostics } from "@/lib/supabase/env";

export const runtime = "nodejs";

/** Lightweight diagnostics for Vercel: env presence + one database round trip. */
export async function GET() {
  const env = serverEnvDiagnostics();
  let database: "skipped" | "ok" | "error" = "skipped";
  let databaseError: string | null = null;

  if (env.serverConfigured) {
    try {
      const { getServiceClient } = await import("@/lib/supabase/server");
      const { error } = await getServiceClient()
        .from("restaurants")
        .select("id", { head: true, count: "exact" })
        .limit(1);
      if (error) throw new Error(error.message);
      database = "ok";
    } catch (err) {
      database = "error";
      databaseError = err instanceof Error ? err.message : String(err);
    }
  }

  return NextResponse.json({
    ok: database === "ok",
    env,
    database,
    databaseError,
  });
}
