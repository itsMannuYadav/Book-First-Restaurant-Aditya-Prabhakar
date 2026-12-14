"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, ImagePlus, MapPin, Plus, Trash2 } from "lucide-react";
import { nextSetupStep } from "@/features/dashboard/components/next-step";
import { ROUTES } from "@/constants/routes";
import { PageHeader } from "@/components/shared/page-header";
import { HoursPicker } from "@/components/shared/hours-picker";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { canPublishRestaurant } from "@/lib/supabase/users";
import { getErrorMessage } from "@/lib/supabase/errors";
import {
  deleteRestaurantLogo,
  uploadRestaurantLogo,
  validateRestaurantImage,
} from "@/lib/supabase/storage";
import { restaurantSchema } from "@/lib/validators/forms";
import { formatWhatsApp, normalizeWhatsApp, whatsappLink } from "@/lib/menu/whatsapp";
import { parseGoogleReviewUrl } from "@/lib/menu/google-review";
import type { RestaurantInput } from "@/lib/validators/forms";
import { slugify } from "@/lib/utils/string";
import { formatHours, DEFAULT_HOURS } from "@/lib/utils/hours";
import { DEFAULT_TAX_RATE } from "@/constants/billing";
import { cn } from "@/lib/utils";
import {
  LOGO_UPLOADS_ENABLED,
  LOGO_UPLOADS_UNAVAILABLE_MESSAGE,
} from "@/constants/features";
import { MENU_THEMES } from "@/constants/menu-themes";
import { DEFAULT_ORDER_GEO_RADIUS_METERS } from "@/constants/orders";
import type { MenuThemeId, Restaurant } from "@/types";
import type { RestaurantStatus, RestaurantTable } from "@/types";
import { t, tMessage } from "@/lib/i18n/owner";
import { tRich } from "@/lib/i18n/owner-rich";
import { AppSelect } from "@/components/ui/app-select";

type FormState = {
  name: string;
  slug: string;
  tagline: string;
  description: string;
  logoUrl: string;
  address: string;
  phone: string;
  whatsapp: string;
  googleReviewUrl: string;
  timing: string;
  currency: string;
  gstin: string;
  upiId: string;
  taxRate: string;
  theme: MenuThemeId;
  status: RestaurantStatus;
  lat: string;
  lng: string;
  orderGeoRadiusMeters: string;
  requireGuestGps: boolean;
  orderingEnabled: boolean;
  tables: RestaurantTable[];
};

type FieldErrors = Partial<Record<keyof FormState, string>>;

function FieldHint({ children }: { children: React.ReactNode }) {
  return <p className="text-xs leading-relaxed text-[#8a8173]">{children}</p>;
}

function newTableId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `tbl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function restaurantToForm(restaurant: Restaurant): FormState {
  return {
    name: restaurant.name,
    slug: slugify(restaurant.slug) || restaurant.slug.toLowerCase(),
    // Real values only; examples live in each field's placeholder.
    tagline: restaurant.tagline || "",
    description: restaurant.description || "",
    logoUrl: restaurant.logoUrl || "",
    address: restaurant.address || "",
    phone: restaurant.phone || "",
    // Never prefilled: a wrong number would send guests' chats to a stranger.
    whatsapp: restaurant.whatsapp ? formatWhatsApp(restaurant.whatsapp) : "",
    googleReviewUrl: restaurant.googleReviewUrl || "",
    timing: restaurant.timing || formatHours(DEFAULT_HOURS),
    currency: restaurant.currency || "₹",
    gstin: restaurant.gstin || "",
    upiId: restaurant.upiId || "",
    taxRate: String(restaurant.taxRate ?? DEFAULT_TAX_RATE),
    theme: restaurant.theme,
    status: restaurant.status,
    lat: restaurant.location ? String(restaurant.location.lat) : "",
    lng: restaurant.location ? String(restaurant.location.lng) : "",
    orderGeoRadiusMeters: String(
      restaurant.orderGeoRadiusMeters || DEFAULT_ORDER_GEO_RADIUS_METERS,
    ),
    requireGuestGps: restaurant.requireGuestGps !== false,
    orderingEnabled: restaurant.orderingEnabled,
    tables: restaurant.tables ?? [],
  };
}

export function RestaurantForm() {
  const { restaurant, loading, error, save, saveLogo } = useOwnerRestaurant();
  const { profile } = useAuth();

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
        {error}
      </div>
    );
  }

  if (!restaurant) return null;

  const publishAllowed = canPublishRestaurant({
    accountStatus: profile?.accountStatus ?? "active",
    approvalStatus: restaurant.approvalStatus,
  });

  return (
    <RestaurantFormFields
      key={`${restaurant.id}:${restaurant.updatedAt}`}
      restaurantId={restaurant.id}
      save={save}
      saveLogo={saveLogo}
      initial={restaurantToForm(restaurant)}
      publishAllowed={publishAllowed}
    />
  );
}

function RestaurantFormFields({
  restaurantId,
  save,
  saveLogo,
  initial,
  publishAllowed,
}: {
  restaurantId: string;
  save: (input: RestaurantInput) => Promise<void>;
  saveLogo: (logoUrl: string) => Promise<void>;
  initial: FormState;
  publishAllowed: boolean;
}) {
  const { hasModule } = useAuth();
  const router = useRouter();
  // Owners without the menu module have no Categories page to go to next.
  const nextStep = hasModule("menu") ? nextSetupStep(ROUTES.restaurant) : undefined;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [locating, setLocating] = useState(false);
  const [newTableLabel, setNewTableLabel] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [form, setForm] = useState<FormState>(initial);

  const activeTableCount = useMemo(
    () => form.tables.filter((t) => t.isActive).length,
    [form.tables],
  );

  const hasPin = Boolean(form.lat.trim() && form.lng.trim());
  const canEnableOrdering =
    hasModule("orders") &&
    activeTableCount > 0 &&
    (!form.requireGuestGps || hasPin);

  function useMyLocation() {
    if (!navigator.geolocation) {
      toast.error(t("Geolocation isn’t supported in this browser."));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        }));
        setLocating(false);
        toast.success(t("Venue pin set from your current location"));
      },
      (err) => {
        setLocating(false);
        toast.error(
          err.code === err.PERMISSION_DENIED
            ? t("Location permission denied. Enter coordinates manually.")
            : t("Couldn’t read your location. Enter coordinates manually."),
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  function addTable() {
    const label = newTableLabel.trim();
    if (!label) {
      toast.error(t("Enter a table or seat label first"));
      return;
    }
    if (form.tables.some((t) => t.label.toLowerCase() === label.toLowerCase() && t.isActive)) {
      toast.error(t("That table label already exists"));
      return;
    }
    setForm((prev) => ({
      ...prev,
      tables: [...prev.tables, { id: newTableId(), label, isActive: true }],
    }));
    setNewTableLabel("");
  }

  function deactivateTable(id: string) {
    setForm((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === id ? { ...t, isActive: false } : t,
      ),
    }));
  }

  function renameTable(id: string, label: string) {
    setForm((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => (t.id === id ? { ...t, label } : t)),
    }));
  }

  function notifyLogoUnavailable() {
    toast.message(t("Logo upload coming soon"), {
      description: t(LOGO_UPLOADS_UNAVAILABLE_MESSAGE),
      duration: 6000,
    });
  }

  async function onLogoSelected(file: File | undefined) {
    if (!file) return;
    if (!LOGO_UPLOADS_ENABLED) {
      notifyLogoUnavailable();
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const validationError = validateRestaurantImage(file);
    if (validationError) {
      toast.error(t(validationError));
      return;
    }

    setUploadingLogo(true);
    try {
      const logoUrl = await uploadRestaurantLogo(restaurantId, file);
      await saveLogo(logoUrl);
      setForm((prev) => ({ ...prev, logoUrl }));
      toast.success(t("Logo updated — it will show on your public menu"));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function removeLogo() {
    if (!LOGO_UPLOADS_ENABLED) {
      notifyLogoUnavailable();
      return;
    }

    setUploadingLogo(true);
    try {
      await deleteRestaurantLogo(restaurantId);
      await saveLogo("");
      setForm((prev) => ({ ...prev, logoUrl: "" }));
      toast.success(t("Logo removed"));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploadingLogo(false);
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    // "Save & next" carries where to go once the save succeeds.
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const goTo = submitter?.dataset.next;

    const latNum = form.lat.trim() ? Number(form.lat) : NaN;
    const lngNum = form.lng.trim() ? Number(form.lng) : NaN;
    const hasCoords = form.lat.trim() !== "" && form.lng.trim() !== "";

    const location =
      hasCoords && Number.isFinite(latNum) && Number.isFinite(lngNum)
        ? { lat: latNum, lng: lngNum }
        : null;

    const normalized = {
      name: form.name.trim(),
      slug: slugify(form.slug),
      tagline: form.tagline.trim(),
      description: form.description.trim(),
      logoUrl: form.logoUrl.trim(),
      address: form.address.trim(),
      phone: form.phone.trim(),
      whatsapp: form.whatsapp.trim(),
      googleReviewUrl: form.googleReviewUrl.trim(),
      timing: form.timing.trim(),
      currency: form.currency.trim() || "₹",
      gstin: form.gstin.trim().toUpperCase(),
      upiId: form.upiId.trim(),
      taxRate: Number(form.taxRate) || DEFAULT_TAX_RATE,
      theme: form.theme,
      status: publishAllowed ? form.status : form.status === "published" ? "draft" : form.status,
      location,
      orderGeoRadiusMeters: Number(form.orderGeoRadiusMeters) || DEFAULT_ORDER_GEO_RADIUS_METERS,
      requireGuestGps: form.requireGuestGps,
      orderingEnabled:
        form.orderingEnabled &&
        hasModule("orders") &&
        activeTableCount > 0 &&
        (!form.requireGuestGps || Boolean(location)),
      tables: form.tables.map((t) => ({
        ...t,
        label: t.label.trim(),
      })),
    };

    const parsed = restaurantSchema.safeParse(normalized);
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !(key in nextErrors)) {
          nextErrors[key as keyof FormState] = t(issue.message);
        }
      }
      setFieldErrors(nextErrors);
      setForm((prev) => ({ ...prev, slug: normalized.slug }));
      toast.error(
        tMessage(parsed.error.issues[0]?.message, "Please fix the highlighted fields"),
      );
      return;
    }

    setPending(true);
    try {
      await save({
        ...parsed.data,
        location: parsed.data.location ?? null,
      });
      setForm((prev) => ({
        ...prev,
        ...parsed.data,
        gstin: parsed.data.gstin ?? "",
        upiId: parsed.data.upiId ?? "",
        whatsapp: parsed.data.whatsapp ? formatWhatsApp(parsed.data.whatsapp) : "",
        googleReviewUrl: parsed.data.googleReviewUrl ?? "",
        taxRate: String(parsed.data.taxRate ?? DEFAULT_TAX_RATE),
        lat: parsed.data.location ? String(parsed.data.location.lat) : "",
        lng: parsed.data.location ? String(parsed.data.location.lng) : "",
        orderGeoRadiusMeters: String(parsed.data.orderGeoRadiusMeters),
        requireGuestGps: parsed.data.requireGuestGps,
        orderingEnabled: parsed.data.orderingEnabled,
        tables: parsed.data.tables,
      }));
      toast.success(t("Restaurant profile saved"));
      if (goTo) router.push(goTo);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="mx-auto max-w-2xl space-y-6" onSubmit={onSubmit}>
      <PageHeader
        eyebrow={t("Profile")}
        title={t("Restaurant")}
        description={t("We've prefilled example details — edit anything to match your restaurant.")}
      />

      {!publishAllowed ? (
        <div
          role="status"
          className="rounded-2xl border border-amber-500/40 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <p className="font-semibold">{t("Publishing is locked until approval")}</p>
          <p className="mt-1 text-amber-950/85">
            {tRich("Please wait for the DineFirst team to approve your account. You can save changes as <b>Draft</b> anytime — the Published option stays disabled until you’re approved.")}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#14110e]/8 bg-[#14110e]/[0.03] px-4 py-3 text-sm text-[#5c554a]">
          {tRich("Tip: keep Visibility on <b>Draft</b> while you edit. Switch to <b>Published</b> when you’re ready for guests to scan the QR.")}
        </div>
      )}

      <div className="grid gap-5 rounded-3xl border border-[#14110e]/8 bg-white/80 p-5 shadow-sm sm:grid-cols-2 sm:p-6">
        <div className="space-y-3 sm:col-span-2">
          <Label>{t("Restaurant logo")}</Label>
          {!LOGO_UPLOADS_ENABLED ? (
            <div
              role="status"
              className="rounded-2xl border border-amber-500/25 bg-amber-50 px-4 py-3 text-sm text-amber-950"
            >
              <p className="font-semibold">{t("Logo upload coming soon")}</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-950/80">
                {t("Image storage isn’t enabled on this project yet. Guests will see your restaurant’s letter mark for now — uploading a custom logo will unlock once setup is finished.")}
              </p>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-4">
            {form.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.logoUrl}
                alt={t("Restaurant logo preview")}
                className="size-20 rounded-full border border-[#14110e]/10 object-cover shadow-sm"
              />
            ) : (
              <div
                className="flex size-20 items-center justify-center rounded-full border border-dashed border-[#14110e]/20 bg-[#faf7f1] text-lg font-semibold text-[#8a8173]"
                aria-hidden
              >
                {(form.name.trim().slice(0, 1) || "?").toUpperCase()}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                disabled={!LOGO_UPLOADS_ENABLED}
                onChange={(e) => void onLogoSelected(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={uploadingLogo || pending}
                onClick={() => {
                  if (!LOGO_UPLOADS_ENABLED) {
                    notifyLogoUnavailable();
                    return;
                  }
                  fileInputRef.current?.click();
                }}
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "gap-2 border-[#14110e]/10",
                  !LOGO_UPLOADS_ENABLED && "opacity-70",
                )}
              >
                <ImagePlus className="size-4" />
                {uploadingLogo
                  ? t("Uploading…")
                  : !LOGO_UPLOADS_ENABLED
                    ? t("Upload logo (soon)")
                    : form.logoUrl
                      ? t("Change logo")
                      : t("Upload logo")}
              </button>
              {form.logoUrl && LOGO_UPLOADS_ENABLED ? (
                <button
                  type="button"
                  disabled={uploadingLogo || pending}
                  onClick={() => void removeLogo()}
                  className={cn(
                    buttonVariants({ variant: "ghost" }),
                    "gap-2 text-[#8a8173]",
                  )}
                >
                  <Trash2 className="size-4" />
                  {t("Remove")}
                </button>
              ) : null}
            </div>
          </div>
          <FieldHint>
            {LOGO_UPLOADS_ENABLED
              ? t("Square works best. Shown as the circle mark on your public menu. JPG, PNG, WebP, or GIF — up to 2 MB.")
              : t("When this is ready, a square logo works best on your public menu.")}
          </FieldHint>
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="name">{t("Restaurant name")}</Label>
          <Input
            id="name"
            placeholder={t("e.g. Mannu Restaurant")}
            value={form.name}
            aria-invalid={Boolean(fieldErrors.name)}
            onChange={(e) => {
              const name = e.target.value;
              setForm((prev) => ({
                ...prev,
                name,
                slug:
                  prev.slug === slugify(prev.name) || !prev.slug
                    ? slugify(name)
                    : prev.slug,
              }));
              setFieldErrors((prev) => ({ ...prev, name: undefined }));
            }}
          />
          <FieldHint>{t("Shown as the big title on your public menu.")}</FieldHint>
          {fieldErrors.name ? (
            <p className="text-xs text-destructive">{fieldErrors.name}</p>
          ) : null}
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="slug">{t("Menu link (URL)")}</Label>
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-sm text-[#8a8173]">/m/</span>
            <Input
              id="slug"
              placeholder={t("mannu-restaurants")}
              value={form.slug}
              aria-invalid={Boolean(fieldErrors.slug)}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, slug: slugify(e.target.value) }));
                setFieldErrors((prev) => ({ ...prev, slug: undefined }));
              }}
              onBlur={() =>
                setForm((prev) => ({ ...prev, slug: slugify(prev.slug) }))
              }
            />
          </div>
          <FieldHint>
            {t("Lowercase letters, numbers, and hyphens only. Example:")}{" "}
            <span className="font-medium text-[#14110e]">mannu-restaurants</span>
          </FieldHint>
          <p className="text-xs text-[#5c554a]">
            {t("Guests open")}{" "}
            <span className="font-medium">
              /m/{form.slug || "mannu-restaurants"}
            </span>
          </p>
          {fieldErrors.slug ? (
            <p className="text-xs text-destructive">{fieldErrors.slug}</p>
          ) : null}
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="tagline">{t("Tagline")}</Label>
          <Input
            id="tagline"
            placeholder={t("Fresh flavors · Warm hospitality · Made with care")}
            value={form.tagline}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, tagline: e.target.value }))
            }
          />
          <FieldHint>{t("One short line under your restaurant name.")}</FieldHint>
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="description">{t("About your restaurant")}</Label>
          <Textarea
            id="description"
            placeholder={t("Welcome to our kitchen. Share your story, specialties, and must-try dishes.")}
            value={form.description}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, description: e.target.value }))
            }
            className="min-h-24"
          />
          <FieldHint>{t("Optional. A few lines about your story and the dishes guests should try.")}</FieldHint>
        </div>

        <HoursPicker
          value={form.timing}
          onChange={(timing) => setForm((prev) => ({ ...prev, timing }))}
        />

        <div className="space-y-2">
          <Label htmlFor="phone">{t("Phone")}</Label>
          <Input
            id="phone"
            placeholder="+91 98765 43210"
            value={form.phone}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, phone: e.target.value }))
            }
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="whatsapp">
            {t("WhatsApp number")}{" "}
            <span className="font-normal text-muted-foreground">{t("(optional)")}</span>
          </Label>
          <div className="flex gap-2">
            <Input
              id="whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="+91 98765 43210"
              value={form.whatsapp}
              aria-invalid={Boolean(fieldErrors.whatsapp)}
              aria-describedby="whatsapp-hint"
              onChange={(e) => {
                setForm((prev) => ({ ...prev, whatsapp: e.target.value }));
                setFieldErrors((prev) => ({ ...prev, whatsapp: undefined }));
              }}
            />
            {form.phone.trim() &&
            normalizeWhatsApp(form.phone) &&
            normalizeWhatsApp(form.phone) !== normalizeWhatsApp(form.whatsapp) ? (
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    whatsapp: formatWhatsApp(normalizeWhatsApp(prev.phone)!),
                  }))
                }
                className="shrink-0 rounded-lg border border-input px-3 text-sm whitespace-nowrap hover:bg-muted"
              >
                {t("Use phone")}
              </button>
            ) : null}
          </div>
          <div id="whatsapp-hint">
            <FieldHint>
              {t("Guests get a WhatsApp button on your menu to message you directly. Leave blank to hide it.")}
            </FieldHint>
          </div>
          {fieldErrors.whatsapp ? (
            <p className="text-xs text-destructive">{fieldErrors.whatsapp}</p>
          ) : null}
          {normalizeWhatsApp(form.whatsapp) ? (
            <a
              href={whatsappLink(normalizeWhatsApp(form.whatsapp)!, "Test from my DineFirst menu settings")}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-[#9a7631] underline underline-offset-2"
            >
              {t("Test this number in WhatsApp")}
            </a>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="googleReviewUrl">
            {t("Google review link")}{" "}
            <span className="font-normal text-muted-foreground">{t("(optional)")}</span>
          </Label>
          <Input
            id="googleReviewUrl"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://g.page/r/…/review"
            value={form.googleReviewUrl}
            aria-invalid={Boolean(fieldErrors.googleReviewUrl)}
            aria-describedby="googleReviewUrl-hint"
            onChange={(e) => {
              setForm((prev) => ({ ...prev, googleReviewUrl: e.target.value }));
              setFieldErrors((prev) => ({ ...prev, googleReviewUrl: undefined }));
            }}
          />
          <div id="googleReviewUrl-hint">
            <FieldHint>
              {tRich("In your Google Business Profile, tap <b>Ask for reviews</b> and copy the link. Guests see a gentle “Review us on Google” after their order is completed, in your menu footer, and as a QR on printed bills. Leave blank to hide it.")}
            </FieldHint>
          </div>
          {fieldErrors.googleReviewUrl ? (
            <p className="text-xs text-destructive">{fieldErrors.googleReviewUrl}</p>
          ) : null}
          {parseGoogleReviewUrl(form.googleReviewUrl) ? (
            <a
              href={parseGoogleReviewUrl(form.googleReviewUrl)!}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-[#9a7631] underline underline-offset-2"
            >
              {t("Check this link opens your review page")}
            </a>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="currency">{t("Currency symbol")}</Label>
          <Input
            id="currency"
            placeholder="₹"
            value={form.currency}
            aria-invalid={Boolean(fieldErrors.currency)}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, currency: e.target.value }))
            }
          />
          <FieldHint>{t("Used next to prices on the menu.")}</FieldHint>
        </div>

        <div className="space-y-2">
          <Label htmlFor="taxRate">{t("GST rate (%)")}</Label>
          <Input
            id="taxRate"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            placeholder="5"
            value={form.taxRate}
            aria-invalid={Boolean(fieldErrors.taxRate)}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, taxRate: e.target.value }))
            }
          />
          <FieldHint>{t("Prefilled on new bills, shown as CGST + SGST halves.")}</FieldHint>
        </div>

        <div className="space-y-2">
          <Label htmlFor="gstin">{t("GSTIN")}</Label>
          <Input
            id="gstin"
            placeholder={t("22AAAAA0000A1Z5")}
            value={form.gstin}
            aria-invalid={Boolean(fieldErrors.gstin)}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, gstin: e.target.value }))
            }
          />
          <FieldHint>{t("Printed on invoices. Leave blank if not registered.")}</FieldHint>
        </div>

        <div className="space-y-2">
          <Label htmlFor="upiId">{t("UPI ID")}</Label>
          <Input
            id="upiId"
            placeholder="yourshop@okhdfcbank"
            autoCapitalize="none"
            autoCorrect="off"
            value={form.upiId}
            aria-invalid={Boolean(fieldErrors.upiId)}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, upiId: e.target.value }))
            }
          />
          <FieldHint>{t("Guests scan a QR on the bill to pay the exact amount with GPay, PhonePe or Paytm.")}</FieldHint>
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="address">{t("Address")}</Label>
          <Input
            id="address"
            placeholder={t("45 MG Road, Your City")}
            value={form.address}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, address: e.target.value }))
            }
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="theme">{t("Menu theme")}</Label>
          <AppSelect
            id="theme"
            value={form.theme}
            onValueChange={(next) =>
              setForm((prev) => ({ ...prev, theme: next as MenuThemeId }))
            }
            options={MENU_THEMES.map((theme) => ({
              value: theme.id,
              label: t(theme.label),
            }))}
          />
          <FieldHint>{t("You can change this anytime under Themes.")}</FieldHint>
        </div>

        <div className="space-y-2">
          <Label htmlFor="status">{t("Visibility")}</Label>
          <AppSelect
            id="status"
            value={form.status}
            onValueChange={(next) =>
              setForm((prev) => ({ ...prev, status: next as RestaurantStatus }))
            }
            options={[
              { value: "draft", label: t("Draft — only people with the link") },
              {
                value: "published",
                disabled: !publishAllowed,
                label: `${t("Published — ready for QR guests")}${!publishAllowed ? ` (${t("awaiting approval")})` : ""}`,
              },
              { value: "archived", label: t("Archived — hidden") },
            ]}
          />
          <FieldHint>
            {publishAllowed
              ? t("Use Draft while building. Publish when the menu looks ready.")
              : t("Please wait for team approval. Published is unavailable until then — keep working in Draft.")}
          </FieldHint>
        </div>
      </div>

      <div className="grid gap-5 rounded-3xl border border-[#14110e]/8 bg-white/80 p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-lg font-semibold text-[#14110e]">
            {t("Dine-in ordering")}
          </h2>
          <p className="mt-1 text-sm text-[#7a7164]">
            {t("Guests can place table tickets only when they are near your venue. Set a pin, add tables, then turn ordering on.")}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="lat">{t("Latitude")}</Label>
            <Input
              id="lat"
              inputMode="decimal"
              placeholder="28.613900"
              value={form.lat}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, lat: e.target.value }))
              }
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="lng">{t("Longitude")}</Label>
            <Input
              id="lng"
              inputMode="decimal"
              placeholder="77.209000"
              value={form.lng}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, lng: e.target.value }))
              }
            />
          </div>
        </div>

        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className={cn(
            buttonVariants({ variant: "outline" }),
            "w-full justify-center gap-2 border-[#14110e]/10 sm:w-auto",
          )}
        >
          <MapPin className="size-4" />
          {locating ? t("Reading location…") : t("Use my current location")}
        </button>
        <FieldHint>
          {t("Stand inside your restaurant and tap this so the pin matches your venue. Guests farther than the radius below cannot order.")}
        </FieldHint>

        <div className="space-y-2 max-w-xs">
          <Label htmlFor="radius">{t("Order radius (meters)")}</Label>
          <Input
            id="radius"
            type="number"
            min={30}
            max={500}
            value={form.orderGeoRadiusMeters}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                orderGeoRadiusMeters: e.target.value,
              }))
            }
          />
          <FieldHint>{t("Default 120m. Increase slightly for large venues.")}</FieldHint>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#14110e]/10 bg-[#faf7f1] px-4 py-3">
          <input
            type="checkbox"
            className="mt-1"
            checked={form.requireGuestGps}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                requireGuestGps: e.target.checked,
              }))
            }
          />
          <span>
            <span className="block text-sm font-semibold text-[#14110e]">
              {t("Require guest GPS (recommended)")}
            </span>
            <span className="mt-0.5 block text-xs text-[#7a7164]">
              {t("Guests must be near your venue pin to order. Turn this off only if indoor GPS is unreliable — anyone with the menu link can then place tickets from elsewhere (you can still decline them).")}
            </span>
          </span>
        </label>

        {!form.requireGuestGps ? (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            {t("GPS check is off. Keep confirming orders carefully — prank tickets from outside the restaurant become easier.")}
          </div>
        ) : null}

        <div className="space-y-3 border-t border-[#14110e]/8 pt-4">
          <Label>{t("Tables & seats")}</Label>
          <div className="flex gap-2">
            <Input
              placeholder={t("e.g. Table 7 or Patio A")}
              value={newTableLabel}
              onChange={(e) => setNewTableLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTable();
                }
              }}
            />
            <button
              type="button"
              onClick={addTable}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "shrink-0 gap-1 border-[#14110e]/10",
              )}
            >
              <Plus className="size-4" />
              {t("Add")}
            </button>
          </div>
          <FieldHint>
            {t("Guests must pick from this list. Deactivate instead of deleting so past orders keep their labels.")}
          </FieldHint>

          {form.tables.filter((t) => t.isActive).length === 0 ? (
            <p className="text-sm text-[#8a8173]">{t("No active tables yet.")}</p>
          ) : (
            <ul className="space-y-2">
              {form.tables
                .filter((t) => t.isActive)
                .map((table) => (
                  <li
                    key={table.id}
                    className="flex items-center gap-2 rounded-xl border border-[#14110e]/8 bg-[#faf7f1] px-3 py-2"
                  >
                    <Input
                      value={table.label}
                      onChange={(e) => renameTable(table.id, e.target.value)}
                      className="h-8 border-0 bg-transparent shadow-none focus-visible:ring-0"
                    />
                    <button
                      type="button"
                      aria-label={t("Deactivate {table}", { table: table.label })}
                      onClick={() => deactivateTable(table.id)}
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "icon" }),
                        "size-8 shrink-0 text-[#8a8173]",
                      )}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>

        <label
          className={cn(
            "flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3",
            canEnableOrdering
              ? "border-[#14110e]/10 bg-[#faf7f1]"
              : "border-dashed border-[#14110e]/15 bg-transparent opacity-80",
          )}
        >
          <input
            type="checkbox"
            className="mt-1"
            checked={form.orderingEnabled && canEnableOrdering}
            disabled={!canEnableOrdering}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                orderingEnabled: e.target.checked,
              }))
            }
          />
          <span>
            <span className="block text-sm font-semibold text-[#14110e]">
              {t("Enable dine-in ordering")}
            </span>
            <span className="mt-0.5 block text-xs text-[#7a7164]">
              {!hasModule("orders")
                ? t("Your plan doesn't include the ordering module. Ask an admin to enable it.")
                : canEnableOrdering
                  ? form.requireGuestGps
                    ? t("Guests on your published menu can place table tickets when they are nearby.")
                    : t("Guests can place table tickets without a location check.")
                  : form.requireGuestGps
                    ? t("Add a venue pin and at least one active table first.")
                    : t("Add at least one active table first.")}
            </span>
          </span>
        </label>
      </div>

      {/* The form is long: keep Save in reach while scrolling (bottom-right,
          clear of the order-sound bell on the left). */}
      <div className="pointer-events-none sticky bottom-4 z-30 flex justify-end gap-2">
        <button
          type="submit"
          disabled={pending}
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "pointer-events-auto border-[#14110e]/15 bg-white px-4 shadow-[0_10px_30px_rgba(20,17,14,0.15)] pointer-coarse:h-11",
          )}
        >
          {pending ? t("Saving…") : t("Save")}
        </button>
        {nextStep ? (
          <button
            type="submit"
            disabled={pending}
            data-next={nextStep.href}
            aria-label={t("Save and go to {page}", { page: t(nextStep.label) })}
            className={cn(
              buttonVariants({ size: "lg" }),
              "pointer-events-auto gap-1.5 bg-[#14110e] px-4 text-[#f4efe6] shadow-[0_10px_30px_rgba(20,17,14,0.25)] hover:bg-[#2a241c] pointer-coarse:h-11",
            )}
          >
            <span className="sm:hidden">{t("Save & next")}</span>
            <span className="hidden sm:inline">
              {t("Save & go to {page}", { page: t(nextStep.label) })}
            </span>
            <ArrowRight className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>
    </form>
  );
}
