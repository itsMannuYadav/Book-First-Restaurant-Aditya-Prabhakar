"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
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

const dark = "bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]";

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
              ? "border-[#14110e] bg-[#14110e]/[0.04]"
              : "border-[#14110e]/10 hover:border-[#14110e]/30",
          )}
        >
          <span className="block text-sm font-semibold text-[#14110e]">
            {t(STAFF_ROLES[role].label)}
          </span>
          <span className="block text-xs text-[#7a7164]">{t(STAFF_ROLES[role].description)}</span>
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
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState<StaffRole>("waiter");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await ownerFetch<{ staff: StaffMember[] }>("/api/owner/staff");
      setStaff(res.staff);
    } catch (err) {
      toast.error(tMessage(err instanceof Error ? err.message : null, "Couldn’t load staff"));
      setStaff([]);
    }
  }, []);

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
            body: JSON.stringify({ name, role, pin }),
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
        eyebrow={t("Team")}
        title={t("Staff logins")}
        description={t("Each person gets their own PIN, so nobody needs your password. Remove someone and they’re signed out straight away.")}
        action={
          <button
            type="button"
            onClick={() => open({ mode: "create" })}
            disabled={(staff?.length ?? 0) >= MAX_STAFF}
            className={cn(buttonVariants({ size: "lg" }), "gap-2", dark)}
          >
            <UserPlus className="size-4" />
            {t("Add staff")}
          </button>
        }
      />

      {restaurant ? (
        <section className="rounded-3xl border border-[#14110e]/8 bg-white/80 p-5 shadow-sm">
          <h2 className="font-semibold text-[#14110e]">{t("How staff sign in")}</h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-[#5c554a]">
            <li>
              {t("On the restaurant phone or tablet, open")}{" "}
              <span className="font-mono text-[#14110e]">{loginUrl}</span>
            </li>
            <li>
              {t("Enter the restaurant code")}{" "}
              <span className="rounded bg-[#14110e]/5 px-1.5 py-0.5 font-mono font-semibold text-[#14110e]">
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

      {staff === null ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : staff.length === 0 ? (
        <EmptyState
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
                "flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#14110e]/8 bg-white/80 px-4 py-4 shadow-sm",
                !member.active && "opacity-60",
              )}
            >
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-[#14110e] font-semibold text-[#e6c875]">
                  {member.name.slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <p className="font-medium text-[#14110e]">
                    {member.name}{" "}
                    <span className="ml-1 rounded-full bg-[#14110e]/5 px-2 py-0.5 text-xs text-[#5c554a]">
                      {t(STAFF_ROLES[member.role].label)}
                    </span>
                    {!member.active ? (
                      <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                        {t("Paused")}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-[#7a7164]">{lastSeen(member.lastLoginAt)}</p>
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
                  onClick={() => {
                    if (!window.confirm(t("Remove {name}? They’ll be signed out right away.", { name: member.name }))) return;
                    void run(
                      () => ownerFetch(`/api/owner/staff/${member.id}`, { method: "DELETE" }),
                      t("{name} removed", { name: member.name }),
                    );
                  }}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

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
                <p className="text-xs text-[#7a7164]">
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
