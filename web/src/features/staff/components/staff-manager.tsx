"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DiscountLimit } from "@/features/staff/components/discount-limit";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { ownerFetch } from "@/lib/owner/api-client";
import { ROUTES } from "@/constants/routes";
import {
  MAX_STAFF,
  STAFF_PIN_PATTERN,
  STAFF_ROLES,
  STAFF_ROLE_KEYS,
  type StaffRole,
} from "@/constants/staff";
import { cn } from "@/lib/utils";
import { t, tMessage } from "@/lib/i18n/owner";
import { useRetry } from "@/lib/hooks/use-retry";
import { LoadProblem } from "@/components/shared/load-problem";

type StaffMember = {
  id: string;
  name: string;
  role: StaffRole;
  active: boolean;
  lastLoginAt?: string;
  createdAt: string;
};

type Editor =
  | { mode: "create" }
  | { mode: "pin"; member: StaffMember }
  | { mode: "role"; member: StaffMember };

const dark = "bg-primary text-primary-foreground hover:bg-primary-strong";

function lastSeen(iso?: string): string {
  if (!iso) return t("Hasn’t signed in yet");
  return t("Last signed in {date}", {
    date: new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso)),
  });
}

function RolePicker({
  value,
  onChange,
}: {
  value: StaffRole;
  onChange: (role: StaffRole) => void;
}) {
  return (
    <div role="radiogroup" aria-label={t("Role")} className="grid gap-2">
      {STAFF_ROLE_KEYS.map((role) => (
        <button
          key={role}
          type="button"
          role="radio"
          aria-checked={value === role}
          onClick={() => onChange(role)}
          className={cn(
            "rounded-xl border px-3 py-2.5 text-left transition-colors",
            value === role
              ? "border-primary bg-foreground/[0.04]"
              : "border-border hover:border-foreground/30",
          )}
        >
          <span className="block text-sm font-semibold text-foreground">
            {t(STAFF_ROLES[role].label)}
          </span>
          <span className="block text-xs text-muted-foreground">{t(STAFF_ROLES[role].description)}</span>
        </button>
      ))}
    </div>
  );
}

function PinInput({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (pin: string) => void;
}) {
  return (
    <Input
      id={id}
      inputMode="numeric"
      autoComplete="off"
      maxLength={6}
      placeholder="••••"
      className="max-w-40 text-center font-mono text-lg tracking-[0.5em]"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
    />
  );
}

export function StaffManager() {
  const { restaurant } = useOwnerRestaurant();
  const restaurantId = restaurant?.id;
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [failed, setFailed] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [removing, setRemoving] = useState<StaffMember | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState<StaffRole>("waiter");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!restaurantId) return;
    try {
      const res = await ownerFetch<{ staff: StaffMember[] }>(`/api/owner/staff?restaurantId=${encodeURIComponent(restaurantId)}`);
      setStaff(res.staff);
      setFailed("");
    } catch (err) {
      setFailed(tMessage(err instanceof Error ? err.message : null, "Couldn’t load staff"));
    }
  }, [restaurantId]);
  useRetry(failed !== "", load);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
    void load();
  }, [load]);

  function open(next: Editor) {
    setEditor(next);
    setPin("");
    setName(next.mode === "create" ? "" : next.member.name);
    setRole(next.mode === "create" ? "waiter" : next.member.role);
  }

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      setEditor(null);
      await load();
    } catch (err) {
      toast.error(tMessage(err instanceof Error ? err.message : null, "Something went wrong"));
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if (!editor) return;
    if (editor.mode !== "role" && !STAFF_PIN_PATTERN.test(pin)) {
      toast.error(t("PIN must be 4 to 6 digits."));
      return;
    }
    if (editor.mode === "create") {
      void run(
        () =>
          ownerFetch("/api/owner/staff", {
            method: "POST",
            body: JSON.stringify({ name, role, pin, restaurantId }),
          }),
        t("{name} can sign in now", { name: name.trim() }),
      );
      return;
    }
    const body = editor.mode === "pin" ? { pin } : { role };
    void run(
      () =>
        ownerFetch(`/api/owner/staff/${editor.member.id}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        }),
      editor.mode === "pin" ? t("PIN changed") : t("Role changed"),
    );
  }

  const loginUrl =
    typeof window !== "undefined" ? `${window.location.origin}${ROUTES.staffLogin}` : ROUTES.staffLogin;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageHeader
        title={t("Staff logins")}
        description={t("Each person gets their own PIN, so nobody needs your password. Remove someone and they’re signed out straight away.")}
        action={
          <button
            type="button"
            onClick={() => open({ mode: "create" })}
            disabled={!restaurantId || (staff?.length ?? 0) >= MAX_STAFF}
            className={cn(buttonVariants({ size: "lg" }), "gap-2", dark)}
          >
            <UserPlus className="size-4" />
            {t("Add staff")}
          </button>
        }
      />

      {restaurant ? (
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h2 className="font-semibold text-foreground">{t("How staff sign in")}</h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>
              {t("On the restaurant phone or tablet, open")}{" "}
              <span className="font-mono text-foreground">{loginUrl}</span>
            </li>
            <li>
              {t("Enter the restaurant code")}{" "}
              <span className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono font-semibold text-foreground">
                {restaurant.slug}
              </span>{" "}
              {t("— the device remembers it.")}
            </li>
            <li>{t("Tap their name and type their PIN.")}</li>
          </ol>
          <button
            type="button"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4 gap-2")}
            onClick={() => {
              void navigator.clipboard
                .writeText(`${loginUrl}?code=${restaurant.slug}`)
                .then(() => toast.success(t("Link copied — send it on WhatsApp")));
            }}
          >
            <Copy className="size-4" />
            {t("Copy staff login link")}
          </button>
        </section>
      ) : null}

      {staff === null && failed ? (
        <LoadProblem onRetry={load} detail={failed} />
      ) : staff === null ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : staff.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title={t("No staff yet")}
          description={t("Add your waiters, cashier or manager. You choose what each one can see.")}
          action={
            <button type="button" onClick={() => open({ mode: "create" })} className={cn(buttonVariants({ size: "lg" }), dark)}>
              {t("Add staff")}
            </button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {staff.map((member) => (
            <li
              key={member.id}
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-4 shadow-sm",
                !member.active && "opacity-60",
              )}
            >
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-primary font-semibold text-primary-foreground">
                  {member.name.slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <p className="font-medium text-foreground">
                    {member.name}{" "}
                    <span className="ml-1 rounded-full bg-foreground/5 px-2 py-0.5 text-xs text-muted-foreground">
                      {t(STAFF_ROLES[member.role].label)}
                    </span>
                    {!member.active ? (
                      <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                        {t("Paused")}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">{lastSeen(member.lastLoginAt)}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")} onClick={() => open({ mode: "pin", member })}>
                  <KeyRound className="size-3.5" />
                  {t("New PIN")}
                </button>
                <button type="button" className={cn(buttonVariants({ variant: "outline", size: "sm" }))} onClick={() => open({ mode: "role", member })}>
                  {t("Change role")}
                </button>
                <button
                  type="button"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () =>
                        ownerFetch(`/api/owner/staff/${member.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ active: !member.active }),
                        }),
                      member.active ? t("{name} paused", { name: member.name }) : t("{name} can sign in again", { name: member.name }),
                    )
                  }
                >
                  {member.active ? t("Pause") : t("Resume")}
                </button>
                <button
                  type="button"
                  aria-label={t("Remove {name}", { name: member.name })}
                  className={cn(buttonVariants({ variant: "destructive", size: "sm" }))}
                  disabled={busy}
                  onClick={() => setRemoving(member)}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {restaurantId && staff?.length ? <DiscountLimit key={restaurantId} restaurantId={restaurantId} /> : null}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null);
        }}
        title={t("Remove {name}", { name: removing?.name ?? "" })}
        description={t("Remove {name}? They’ll be signed out right away.", { name: removing?.name ?? "" })}
        confirmLabel={t("Remove")}
        destructive
        onConfirm={() => {
          if (!removing) return;
          setRemoving(null);
          void run(
            () => ownerFetch(`/api/owner/staff/${removing.id}`, { method: "DELETE" }),
            t("{name} removed", { name: removing.name }),
          );
        }}
      />

      <Dialog open={editor !== null} onOpenChange={(next) => !next && setEditor(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editor?.mode === "create"
                ? t("Add staff")
                : editor?.mode === "pin"
                  ? t("New PIN for {name}", { name: editor.member.name })
                  : editor
                    ? t("Role for {name}", { name: editor.member.name })
                    : ""}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {editor?.mode === "create" ? (
              <div className="space-y-2">
                <Label htmlFor="staff-name">{t("Name")}</Label>
                <Input id="staff-name" placeholder="Ravi" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
              </div>
            ) : null}
            {editor?.mode !== "pin" ? (
              <div className="space-y-2">
                <Label>{t("What can they do?")}</Label>
                <RolePicker value={role} onChange={setRole} />
              </div>
            ) : null}
            {editor?.mode !== "role" ? (
              <div className="space-y-2">
                <Label htmlFor="staff-pin">{t("PIN (4–6 digits)")}</Label>
                <PinInput id="staff-pin" value={pin} onChange={setPin} />
                <p className="text-xs text-muted-foreground">
                  {t("Tell them the PIN in person. After 5 wrong tries the login locks for 15 minutes.")}
                </p>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <button type="button" disabled={busy} onClick={save} className={cn(buttonVariants(), dark)}>
              {busy ? t("Saving…") : t("Save")}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
