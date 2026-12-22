"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Percent, UserRound } from "lucide-react";
import { ReasonField } from "@/features/pos/components/reason-field";
import { PageHeader } from "@/components/shared/page-header";
import { FoldSection } from "@/components/shared/form-section";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { DEFAULT_TAX_RATE } from "@/constants/billing";
import { cn } from "@/lib/utils";
import { useAuth } from "@/features/auth/hooks/use-auth";
import {
  createDraftBill,
  updateDraftBill,
  deleteDraftBill,
} from "@/lib/supabase/bills";
import { ownerFetch, OwnerApiError } from "@/lib/owner/api-client";
import { getErrorMessage } from "@/lib/supabase/errors";
import { listMenuItems } from "@/lib/supabase/menu-items";
import { subscribeOwnerOrders } from "@/lib/supabase/orders";
import { computeTotals, normalizeLineItems } from "@/features/billing/lib/bill-calcs";
import { formatMoney } from "@/features/billing/lib/format";
import {
  LineItemsField,
  newLine,
  type EditorLine,
} from "@/features/billing/components/line-items-field";
import { DishPicker } from "@/features/billing/components/dish-picker";
import type {
  Bill,
  BillDiscountType,
  BillDraftInput,
  MenuItemRecord,
  OwnerOrderView,
  Restaurant,
} from "@/types";
import { t } from "@/lib/i18n/owner";
import { AppSelect } from "@/components/ui/app-select";

function linesFromBill(bill: Bill): EditorLine[] {
  return bill.lineItems.map((item) =>
    newLine({
      name: item.name,
      quantity: String(item.quantity),
      unitPrice: String(item.unitPrice),
    }),
  );
}

export function BillEditor({
  restaurant,
  bill,
}: {
  restaurant: Restaurant;
  bill?: Bill;
}) {
  const router = useRouter();
  const { hasModule } = useAuth();
  const editing = Boolean(bill);

  const [customerName, setCustomerName] = useState(bill?.customerName ?? "");
  const [customerPhone, setCustomerPhone] = useState(bill?.customerPhone ?? "");
  const [customerGstin, setCustomerGstin] = useState(bill?.customerGstin ?? "");
  const [lines, setLines] = useState<EditorLine[]>(
    // With a menu, lines come from tapping dishes; without one, start typing.
    bill ? linesFromBill(bill) : hasModule("menu") ? [] : [newLine()],
  );
  const [discountType, setDiscountType] = useState<BillDiscountType>(
    bill?.discount.type ?? "amount",
  );
  const [discountValue, setDiscountValue] = useState(
    bill ? String(bill.discount.value || "") : "",
  );
  const [reason, setReason] = useState("");
  const [taxRate, setTaxRate] = useState(
    String(// Without a GSTIN a restaurant may not charge GST.
      bill?.tax.rate ?? (restaurant.gstin ? (restaurant.taxRate ?? DEFAULT_TAX_RATE) : 0)),
  );
  const [notes, setNotes] = useState(bill?.notes ?? "");
  const [orderId, setOrderId] = useState<string | null>(bill?.orderId ?? null);
  const [saving, setSaving] = useState(false);

  const [orders, setOrders] = useState<OwnerOrderView[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemRecord[]>([]);

  useEffect(() => {
    if (!hasModule("orders") || !restaurant.id) return;
    const unsub = subscribeOwnerOrders(
      restaurant.id,
      (next) => setOrders(next),
      () => setOrders([]),
    );
    return () => unsub();
  }, [hasModule, restaurant.id]);

  useEffect(() => {
    if (!hasModule("menu") || !restaurant.id) return;
    let cancelled = false;
    void listMenuItems(restaurant.id)
      .then((items) => {
        if (!cancelled) setMenuItems(items.filter((i) => i.isAvailable !== false));
      })
      .catch(() => {
        if (!cancelled) setMenuItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [hasModule, restaurant.id]);

  const draft: BillDraftInput = useMemo(
    () => ({
      orderId,
      customerName,
      customerPhone,
      customerGstin,
      lineItems: lines.map((l) => ({
        name: l.name,
        quantity: Number(l.quantity) || 0,
        unitPrice: Number(l.unitPrice) || 0,
      })),
      discount: { type: discountType, value: Number(discountValue) || 0 },
      taxRate: Number(taxRate) || 0,
      notes,
    }),
    [
      orderId,
      customerName,
      customerPhone,
      customerGstin,
      lines,
      discountType,
      discountValue,
      taxRate,
      notes,
    ],
  );

  const currency = restaurant.currency || "₹";
  const totals = useMemo(
    () =>
      computeTotals(
        normalizeLineItems(draft.lineItems),
        draft.discount,
        draft.taxRate,
        currency,
      ),
    [draft, currency],
  );

  const validLineCount = normalizeLineItems(draft.lineItems).length;

  function applyOrder(id: string) {
    const order = orders.find((o) => o.id === id);
    if (!order) return;
    setOrderId(order.id);
    setLines(
      order.items.map((item) =>
        newLine({
          name: item.detail ? `${item.name} (${item.detail})` : item.name,
          quantity: String(item.quantity),
          unitPrice: String(item.price),
        }),
      ),
    );
    if (!customerName) setCustomerName(order.tableLabel);
    toast.success(t("Loaded {code}", { code: order.shortCode }));
  }

  /** Tapping a dish adds it, or one more of it if it's already on the bill. */
  function addDish(dish: { name: string; price: number }) {
    setLines((prev) => {
      const same = prev.find((l) => l.name === dish.name && Number(l.unitPrice) === dish.price);
      if (same) {
        return prev.map((l) =>
          l === same ? { ...l, quantity: String((Number(l.quantity) || 0) + 1) } : l,
        );
      }
      return [
        ...prev.filter((l) => l.name.trim() || l.unitPrice.trim()),
        newLine({ name: dish.name, quantity: "1", unitPrice: String(dish.price) }),
      ];
    });
  }

  async function persist(): Promise<string> {
    if (editing && bill) {
      await updateDraftBill(bill.id, restaurant, draft);
      return bill.id;
    }
    return createDraftBill(restaurant, draft, restaurant.ownerId);
  }

  async function handleSaveDraft() {
    if (validLineCount === 0) {
      toast.error(t("Add at least one line item with a quantity."));
      return;
    }
    setSaving(true);
    try {
      const id = await persist();
      toast.success(t("Draft saved"));
      router.push(ROUTES.bill(id));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleFinalize() {
    if (validLineCount === 0) {
      toast.error(t("Add at least one line item with a quantity."));
      return;
    }
    if (draft.discount.value > 0 && !reason.trim()) {
      toast.error(t("Say why you are giving this discount."));
      return;
    }
    setSaving(true);
    try {
      const id = await persist();
      await ownerFetch(`/api/billing/bills/${id}/finalize`, { method: "POST", body: JSON.stringify({ discountReason: reason.trim() }) });
      toast.success(t("Bill finalized"));
      router.push(ROUTES.bill(id));
    } catch (err) {
      toast.error(
        err instanceof OwnerApiError ? t(err.message) : t(getErrorMessage(err)),
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDiscard() {
    if (!editing || !bill) {
      router.push(ROUTES.billing);
      return;
    }
    setSaving(true);
    try {
      await deleteDraftBill(bill.id);
      toast.success(t("Draft deleted"));
      router.push(ROUTES.billing);
    } catch (err) {
      toast.error(getErrorMessage(err));
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={editing ? t("Edit draft bill") : t("New bill")}
        description={t("Tap dishes to add them, check the total, then finalize.")}
      />

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          {menuItems.length > 0 ? (
            <section aria-label={t("Menu Items")} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
              <DishPicker items={menuItems} lines={lines} currency={currency} onPick={addDish} />
            </section>
          ) : null}

          <section className="rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-semibold text-foreground">{t("On this bill")}</h2>
              <div className="flex flex-wrap gap-2">
                {hasModule("orders") && orders.length > 0 ? (
                  <AppSelect
                    size="sm"
                    value=""
                    onValueChange={applyOrder}
                    placeholder={t("Load from order…")}
                    options={orders.map((o) => ({
                      value: o.id,
                      label: `${o.shortCode} · ${o.tableLabel}`,
                    }))}
                    className="w-auto min-w-40 text-muted-foreground"
                    popupClassName="min-w-56"
                  />
                ) : null}
              </div>
            </div>
            {orderId ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {t("Linked to an order.")}{" "}
                <button
                  type="button"
                  className="underline underline-offset-2"
                  onClick={() => setOrderId(null)}
                >
                  {t("Unlink")}
                </button>
              </p>
            ) : null}
            <div className="mt-4">
              {lines.length === 0 ? (
                <p className="mb-4 text-sm text-muted-foreground">{t("Nothing yet. Tap a dish above to add it.")}</p>
              ) : null}
              <LineItemsField
                currency={currency}
                value={lines}
                onChange={setLines}
              />
            </div>
          </section>

          <FoldSection
            icon={UserRound}
            title={t("Customer")}
            hint={t("Optional. Name, phone or GSTIN on the bill")}
            defaultOpen
          >
            <div className="space-y-2">
              <Label htmlFor="c-name">{t("Name")}</Label>
              <Input
                id="c-name"
                placeholder={t("Walk-in")}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-phone">{t("Phone")}</Label>
              <Input
                id="c-phone"
                type="tel"
                inputMode="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="c-gstin">{t("Customer GSTIN (optional)")}</Label>
              <Input id="c-gstin" value={customerGstin} onChange={(e) => setCustomerGstin(e.target.value)} />
            </div>
          </FoldSection>

          <FoldSection
            icon={Percent}
            title={t("Discount, GST & notes")}
            hint={t("GST {rate}% is already added", { rate: totals.tax.rate })}
            defaultOpen={Boolean(bill?.discount.value || bill?.notes)}
          >
            <div className="space-y-2">
              <Label htmlFor="d-value">{t("Discount")}</Label>
              <div className="flex gap-2">
                <Input
                  id="d-value"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  placeholder="0"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                />
                <AppSelect
                  id="d-type"
                  aria-label={t("Discount type")}
                  value={discountType}
                  onValueChange={(next) => setDiscountType(next as BillDiscountType)}
                  options={[
                    { value: "amount", label: currency },
                    { value: "percent", label: "%" },
                  ]}
                  className="w-20 shrink-0"
                />
              </div>
            </div>
            {draft.discount.value > 0 ? (
              <div className="sm:col-span-2">
                <ReasonField kind="discount" value={reason} onChange={setReason} />
              </div>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="t-rate">{t("GST rate (%)")}</Label>
              <Input
                id="t-rate"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="notes">{t("Notes (optional)")}</Label>
              <Textarea id="notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </FoldSection>
        </div>

        <aside className="lg:sticky lg:top-8 lg:self-start">
          <div className="rounded-2xl border border-border bg-foreground p-5 text-primary-foreground">
            <h2 className="text-sm font-semibold text-white/70">{t("Summary")}</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-white/70">{t("Subtotal")}</dt>
                <dd className="tabular-nums">
                  {formatMoney(currency, totals.subtotal)}
                </dd>
              </div>
              {totals.discount.amount > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-white/70">{t("Discount")}</dt>
                  <dd className="tabular-nums">
                    −{formatMoney(currency, totals.discount.amount)}
                  </dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-white/70">
                  CGST @ {(totals.tax.rate / 2).toFixed(2)}%
                </dt>
                <dd className="tabular-nums">
                  {formatMoney(currency, totals.tax.cgstAmount)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-white/70">
                  SGST @ {(totals.tax.rate / 2).toFixed(2)}%
                </dt>
                <dd className="tabular-nums">
                  {formatMoney(currency, totals.tax.sgstAmount)}
                </dd>
              </div>
              {totals.roundOff !== 0 ? (
                <div className="flex justify-between">
                  <dt className="text-white/70">{t("Round off")}</dt>
                  <dd className="tabular-nums">{totals.roundOff > 0 ? "+" : "−"}{formatMoney(currency, Math.abs(totals.roundOff))}</dd>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-white/15 pt-2 text-base font-semibold">
                <dt>{t("Total")}</dt>
                <dd className="tabular-nums">
                  {formatMoney(currency, totals.total)}
                </dd>
              </div>
            </dl>

            <div className="mt-5 space-y-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinalize()}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "w-full bg-brand text-foreground hover:bg-brand/85 max-lg:hidden",
                )}
              >
                {t("Save & finalize")}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveDraft()}
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "w-full border-white/20 bg-transparent text-primary-foreground hover:bg-white/10",
                )}
              >
                {t("Save draft")}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDiscard()}
                className="w-full py-2 text-xs text-white/70 underline underline-offset-2 pointer-coarse:py-3 pointer-coarse:text-sm"
              >
                {editing ? t("Delete draft") : t("Cancel")}
              </button>
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            <Link href={ROUTES.billing} className="inline-block underline underline-offset-2 pointer-coarse:px-3 pointer-coarse:py-2.5 pointer-coarse:text-sm">
              {t("Back to bills")}
            </Link>
          </p>
        </aside>
      </div>

      {/* Phones: the total and the main button stay in reach while tapping dishes. */}
      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-4 rounded-2xl bg-foreground py-2.5 pr-2.5 pl-5 text-background shadow-lg lg:hidden">
        <p>
          <span className="block text-xs text-white/70">{t("Total")}</span>
          <span className="text-lg leading-tight font-bold tabular-nums">{formatMoney(currency, totals.total)}</span>
        </p>
        <button
          type="button"
          disabled={saving || validLineCount === 0}
          onClick={() => void handleFinalize()}
          className={cn(buttonVariants({ size: "lg" }), "bg-brand text-foreground hover:bg-brand/85")}
        >
          {t("Save & finalize")}
        </button>
      </div>
    </div>
  );
}
