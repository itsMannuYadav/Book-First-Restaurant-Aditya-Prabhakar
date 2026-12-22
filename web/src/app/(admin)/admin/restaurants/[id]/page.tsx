"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { buttonVariants } from "@/components/ui/button";
import { adminFetch, AdminApiError } from "@/lib/admin/api-client";
import { ROUTES } from "@/constants/routes";
import { cn } from "@/lib/utils";
import type {
  Restaurant,
  RestaurantApprovalStatus,
  RestaurantStatus,
} from "@/types";
import type { MenuThemeId, MenuViewId } from "@/types";
import { OCCASIONS, type AutoThemes, type OccasionId } from "@/lib/menu/occasions";
import { AppSelect } from "@/components/ui/app-select";

type RestaurantRow = Restaurant & { ownerEmail?: string };

export default function AdminRestaurantDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [restaurant, setRestaurant] = useState<RestaurantRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    slug: "",
    tagline: "",
    description: "",
    address: "",
    phone: "",
    timing: "",
    currency: "₹",
    theme: "rustic" as MenuThemeId,
    status: "draft" as RestaurantStatus,
    approvalStatus: "pending" as RestaurantApprovalStatus,
    orderingEnabled: false,
    requireGuestGps: true,
    menuView: "full" as MenuViewId,
    autoThemes: "all" as AutoThemes,
    mutedOccasions: [] as OccasionId[],
  });

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetch<{ restaurant: RestaurantRow }>(
        `/api/admin/restaurants/${id}`,
      );
      setRestaurant(data.restaurant);
      setForm({
        name: data.restaurant.name,
        slug: data.restaurant.slug,
        tagline: data.restaurant.tagline ?? "",
        description: data.restaurant.description ?? "",
        address: data.restaurant.address ?? "",
        phone: data.restaurant.phone ?? "",
        timing: data.restaurant.timing ?? "",
        currency: data.restaurant.currency,
        theme: data.restaurant.theme,
        status: data.restaurant.status,
        approvalStatus: data.restaurant.approvalStatus,
        orderingEnabled: data.restaurant.orderingEnabled,
        requireGuestGps: data.restaurant.requireGuestGps,
        menuView: data.restaurant.menuView,
        autoThemes: data.restaurant.autoThemes,
        mutedOccasions: data.restaurant.mutedOccasions,
      });
    } catch (err) {
      toast.error(
        err instanceof AdminApiError ? err.message : "Failed to load restaurant",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount
    void refresh();
  }, [refresh]);

  async function onSave(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const data = await adminFetch<{ restaurant: RestaurantRow }>(
        `/api/admin/restaurants/${id}`,
        {
          method: "PATCH",
          // Only what changed, so an untouched field can't undo the owner's edit.
          body: JSON.stringify(
            Object.fromEntries(
              Object.entries(form).filter(
                ([key, value]) => JSON.stringify(value) !== JSON.stringify(restaurant?.[key as keyof RestaurantRow] ?? ""),
              ),
            ),
          ),
        },
      );
      setRestaurant(data.restaurant);
      toast.success("Restaurant updated");
    } catch (err) {
      toast.error(
        err instanceof AdminApiError ? err.message : "Save failed",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!restaurant) {
    return (
      <p className="text-sm text-destructive">Restaurant not found.</p>
    );
  }

  return (
    <div>
      <PageHeader
        title={restaurant.name}
        description={`Owner ${restaurant.ownerEmail ?? restaurant.ownerId}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href={ROUTES.adminRestaurantMenu(id)}
              className={cn(buttonVariants())}
            >
              Menu + CSV
            </Link>
            <Link
              href={ROUTES.publicMenu(restaurant.slug)}
              target="_blank"
              className={cn(buttonVariants({ variant: "outline" }))}
            >
              Open public menu
            </Link>
          </div>
        }
      />

      <form
        onSubmit={(e) => void onSave(e)}
        className="mt-6 grid gap-4 rounded-2xl border border-border bg-white p-5 sm:p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              value={form.name}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, name: e.target.value }))
              }
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="slug">Slug</Label>
            <Input
              id="slug"
              value={form.slug}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, slug: e.target.value }))
              }
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="tagline">Tagline</Label>
          <Input
            id="tagline"
            value={form.tagline}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, tagline: e.target.value }))
            }
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            value={form.description}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, description: e.target.value }))
            }
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="address">Address</Label>
            <Input
              id="address"
              value={form.address}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, address: e.target.value }))
              }
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">Phone</Label>
            <Input
              id="phone"
              value={form.phone}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, phone: e.target.value }))
              }
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="timing">Timing</Label>
            <Input
              id="timing"
              value={form.timing}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, timing: e.target.value }))
              }
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="currency">Currency</Label>
            <Input
              id="currency"
              value={form.currency}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, currency: e.target.value }))
              }
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="theme">Theme</Label>
            <AppSelect
              id="theme"
              value={form.theme}
              onValueChange={(next) =>
                setForm((prev) => ({ ...prev, theme: next as MenuThemeId }))
              }
              options={[
                { value: "dark", label: "Dark" },
                { value: "rustic", label: "Rustic" },
                { value: "minimal", label: "Minimal" },
                { value: "savan", label: "Savan" },
              ]}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="status">Status</Label>
            <AppSelect
              id="status"
              value={form.status}
              onValueChange={(next) =>
                setForm((prev) => ({ ...prev, status: next as RestaurantStatus }))
              }
              options={[
                { value: "draft", label: "Draft" },
                { value: "published", label: "Published" },
                { value: "archived", label: "Archived" },
              ]}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="approvalStatus">Approval</Label>
            <AppSelect
              id="approvalStatus"
              value={form.approvalStatus}
              onValueChange={(next) =>
                setForm((prev) => ({
                  ...prev,
                  approvalStatus: next as RestaurantApprovalStatus,
                }))
              }
              options={[
                { value: "pending", label: "Pending" },
                { value: "approved", label: "Approved" },
                { value: "rejected", label: "Rejected" },
              ]}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="menuView">Menu opens as</Label>
            <AppSelect
              id="menuView"
              value={form.menuView}
              onValueChange={(next) => setForm((prev) => ({ ...prev, menuView: next as MenuViewId }))}
              options={[
                { value: "full", label: "Full menu" },
                { value: "compact", label: "One page" },
              ]}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="autoThemes">Festival looks</Label>
            <AppSelect
              id="autoThemes"
              value={form.autoThemes}
              onValueChange={(next) => setForm((prev) => ({ ...prev, autoThemes: next as AutoThemes }))}
              options={[
                { value: "all", label: "Festivals and seasons" },
                { value: "festivals", label: "Only festivals" },
                { value: "off", label: "Off" },
              ]}
            />
          </div>
        </div>
        {form.autoThemes !== "off" ? (
          <details className="rounded-xl border border-border px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium">
              Festivals this menu dresses up for (
              {Object.keys(OCCASIONS).length - form.mutedOccasions.length} of {Object.keys(OCCASIONS).length})
            </summary>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {Object.values(OCCASIONS).map(({ id: festival, name }) => (
                <label key={festival} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!form.mutedOccasions.includes(festival)}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        mutedOccasions: e.target.checked
                          ? prev.mutedOccasions.filter((other) => other !== festival)
                          : [...prev.mutedOccasions, festival],
                      }))
                    }
                  />
                  {name}
                </label>
              ))}
            </div>
          </details>
        ) : null}

        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.orderingEnabled}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  orderingEnabled: e.target.checked,
                }))
              }
            />
            Ordering enabled
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.requireGuestGps}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  requireGuestGps: e.target.checked,
                }))
              }
            />
            Require guest GPS
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className={cn(buttonVariants({ size: "lg" }), "w-fit")}
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </form>
    </div>
  );
}
