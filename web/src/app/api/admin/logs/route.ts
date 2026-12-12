import { NextResponse } from "next/server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin/auth";

export const runtime = "nodejs";

type LogRow = {
  id: string;
  actor_uid: string;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string;
  meta: Record<string, unknown> | null;
  created_at: string;
};

export async function GET(request: Request) {
  try {
    await requireAdmin(request);

    const { searchParams } = new URL(request.url);
    const limitRaw = Number(searchParams.get("limit") ?? 200);
    const limit = Math.max(
      1,
      Math.min(Number.isFinite(limitRaw) ? Math.floor(limitRaw) : 200, 500),
    );
    const cursor = searchParams.get("cursor");

    const { getServiceClient } = await import("@/lib/supabase/server");
    const db = getServiceClient();

    let q = db
      .from("admin_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit + 1);
    if (cursor) q = q.lt("created_at", cursor);

    const { data, error } = await q;
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as LogRow[];
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);

    const logs: Array<Record<string, unknown>> = page.map((row) => ({
      id: row.id,
      actorUid: row.actor_uid,
      actorEmail: row.actor_email,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      meta: row.meta ?? {},
      createdAt: new Date(row.created_at).toISOString(),
    }));

    // Enrich user-targeted events with the owner's name and email so the
    // logs page shows something human-readable instead of a raw user id.
    const userIds = [
      ...new Set(
        logs
          .filter((l) => l.targetType === "user" && typeof l.targetId === "string")
          .map((l) => l.targetId as string)
          .filter((id) => /^[0-9a-f-]{36}$/i.test(id)),
      ),
    ];

    if (userIds.length > 0) {
      const { data: users } = await db
        .from("users")
        .select("uid, email, display_name")
        .in("uid", userIds);
      const userMap = new Map(
        (users ?? []).map((u) => [
          String(u.uid),
          { email: String(u.email ?? ""), displayName: String(u.display_name ?? "") },
        ]),
      );
      for (const log of logs) {
        const match =
          log.targetType === "user" ? userMap.get(String(log.targetId)) : undefined;
        if (match) {
          log.targetEmail = match.email;
          log.targetDisplayName = match.displayName;
        }
      }
    }

    // Rows are written with millisecond timestamps, so the ISO form is exact.
    const nextCursor = hasMore
      ? new Date(page[page.length - 1]!.created_at).toISOString()
      : null;

    return NextResponse.json({ logs, nextCursor, fetchedAt: new Date().toISOString() });
  } catch (err) {
    return adminErrorResponse(err);
  }
}
