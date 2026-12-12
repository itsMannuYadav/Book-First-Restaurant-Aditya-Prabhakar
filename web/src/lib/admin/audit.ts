import { getServiceClient } from "@/lib/supabase/server";
import { nowIso } from "@/lib/utils/string";
import type { AdminActor } from "@/lib/admin/auth";

/** JSON can't carry `undefined` values — drop them (recursively) before writing. */
function stripUndefined(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.filter((v) => v !== undefined).map(stripUndefined);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out;
  }
  return value;
}

export async function writeAdminAuditLog(input: {
  actor: AdminActor;
  action: string;
  targetType: string;
  targetId: string;
  meta?: Record<string, unknown>;
}) {
  // Audit is best-effort — never let a logging failure fail the admin action.
  try {
    const { error } = await getServiceClient().from("admin_audit_logs").insert({
      actor_uid: input.actor.uid,
      actor_email: input.actor.email,
      action: input.action,
      target_type: input.targetType,
      target_id: input.targetId,
      meta: stripUndefined(input.meta ?? {}),
      created_at: nowIso(),
    });
    if (error) throw error;
  } catch (err) {
    console.error("[admin audit] write failed", err);
  }
}
