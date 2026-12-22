import { NextResponse } from "next/server";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

/** Is the server connected to the database? Details stay in the server log. */
export async function GET() {
  let database: "skipped" | "ok" | "error" = "skipped";

  if (isServerConfigured()) {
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
      console.error("[health]", err);
    }
  }

  return NextResponse.json({
    ok: database === "ok",
    database,
  });
}
