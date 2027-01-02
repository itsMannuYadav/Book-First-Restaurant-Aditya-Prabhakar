"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRight,
  CircleCheck,
  ClipboardList,
  ImagePlus,
  IndianRupee,
  MapPin,
  Phone,
  Plus,
  Sparkles,
  Star,
  Store,
  X,
} from "lucide-react";
import { nextSetupStep } from "@/features/dashboard/components/next-step";
import { ROUTES } from "@/constants/routes";
import { PageHeader } from "@/components/shared/page-header";
import { HoursPicker } from "@/components/shared/hours-picker";
import { FoldSection, FormSection } from "@/components/shared/form-section";
import { MenuPreview } from "@/components/shared/menu-preview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SwitchRow } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { TableAreas } from "@/features/restaurant/components/table-areas";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { canPublishRestaurant } from "@/lib/supabase/users";
import { listMenuItems } from "@/lib/supabase/menu-items";
import { toPreviewDishes } from "@/lib/menu/preview";
import { usePlatform } from "@/lib/platform/use-platform";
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
import { ABOUT_IDEAS, TAGLINE_IDEAS, aboutText, matchAboutIdea } from "@/constants/profile-ideas";
import { cn } from "@/lib/utils";
import {
  LOGO_UPLOADS_ENABLED,
  LOGO_UPLOADS_UNAVAILABLE_MESSAGE,
} from "@/constants/features";
import { DEFAULT_ORDER_GEO_RADIUS_METERS } from "@/constants/orders";
import type { MenuItemRecord, MenuThemeId, Restaurant } from "@/types";
import type { RestaurantStatus, RestaurantTable } from "@/types";
import { t, tMessage } from "@/lib/i18n/owner";
import { tRich } from "@/lib/i18n/owner-rich";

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
  fssai: string;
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

/** Most tables created in one go; more can be added one at a time. */
const MAX_TABLES_AT_ONCE = 60;

function FieldHint({ children }: { children: React.ReactNode }) {
  return <p className="text-xs leading-relaxed text-muted-foreground">{children}</p>;
}

function Field({
  id,
  label,
  optional,
  hint,
  error,
  wide,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  hint?: React.ReactNode;
  error?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0 space-y-2", wide && "sm:col-span-full")}>
      <Label htmlFor={id}>
        {label}
        {optional ? <span className="font-normal text-muted-foreground">{t("(optional)")}</span> : null}
      </Label>
      {children}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <FieldHint>{hint}</FieldHint>
      ) : null}
    </div>
  );
}

/** Ready-written text to tap instead of typing. */
function IdeaChips({
  ideas,
  value,
  onPick,
}: {
  ideas: Array<{ label: string; text: string }>;
  value: string;
  onPick: (text: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted-foreground">{t("Or tap an idea:")}</span>
      {ideas.map((idea) => (
        <button
          key={idea.label}
          type="button"
          aria-pressed={idea.text === value.trim()}
          onClick={() => onPick(idea.text)}
          className={cn(
            "rounded-full border px-3 py-1.5 text-left text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30 pointer-coarse:py-2.5",
            idea.text === value.trim()
              ? "border-brand bg-brand-tint text-brand-ink"
              : "border-border text-foreground hover:bg-muted",
          )}
        >
          {idea.label}
        </button>
      ))}
    </div>
  );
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
    fssai: restaurant.fssai || "",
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

/**
 * A profile nobody has filled in yet starts with ready-written text, so the
 * owner edits instead of facing empty boxes. Contact, address and payment
 * fields only ever show examples: a made-up value saved by mistake would send
 * guests or their money to a stranger.
 */
function isBlankProfile(form: FormState): boolean {
  return (
    form.status === "draft" && !form.tagline && !form.description && !form.phone && !form.address
  );
}

function withStarterText(form: FormState): FormState {
  return { ...form, tagline: TAGLINE_IDEAS[0], description: aboutText(ABOUT_IDEAS[0], form.name) };
}

export function RestaurantForm() {
  // Once saved, respect what the owner left empty.
  const [savedHere, setSavedHere] = useState(false);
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

  const initial = restaurantToForm(restaurant);
  const prefilled = !savedHere && isBlankProfile(initial);

  return (
    <RestaurantFormFields
      key={`${restaurant.id}:${restaurant.updatedAt}`}
      restaurantId={restaurant.id}
      save={async (input) => {
        await save(input);
        setSavedHere(true);
      }}
      saveLogo={saveLogo}
      initial={prefilled ? withStarterText(initial) : initial}
      prefilled={prefilled}
      publishAllowed={publishAllowed}
    />
  );
}

function RestaurantFormFields({
  restaurantId,
  save,
  saveLogo,
  initial,
  prefilled,
  publishAllowed,
}: {
  restaurantId: string;
  save: (input: RestaurantInput) => Promise<void>;
  saveLogo: (logoUrl: string) => Promise<void>;
  initial: FormState;
  /** The tagline and story are our words, not saved by the owner yet. */
  prefilled: boolean;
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

  const [editingLink, setEditingLink] = useState(false);
  const [tableCount, setTableCount] = useState("");
  const [items, setItems] = useState<MenuItemRecord[]>([]);
  const platform = usePlatform();
  const phoneAsWhatsApp = normalizeWhatsApp(form.phone);
  const reviewUrl = parseGoogleReviewUrl(form.googleReviewUrl);

  useEffect(() => {
    let cancelled = false;
    listMenuItems(restaurantId)
      .then((items) => {
        if (!cancelled) setItems(items);
      })
      .catch(() => {
        // Only the preview needs these.
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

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

  function addManyTables() {
    const count = Math.floor(Number(tableCount));
    if (!(count >= 1 && count <= MAX_TABLES_AT_ONCE)) {
      toast.error(t("Enter a number from 1 to {max}", { max: MAX_TABLES_AT_ONCE }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      tables: [
        ...prev.tables,
        ...Array.from({ length: count }, (_, i) => ({
          id: newTableId(),
          label: `${t("Table")} ${i + 1}`,
          isActive: true,
        })),
      ],
    }));
    setTableCount("");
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
      fssai: form.fssai.replace(/[\s-]/g, ""),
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
        fssai: parsed.data.fssai ?? "",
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

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };
  const hasError = (...keys: Array<keyof FormState>) => keys.some((key) => fieldErrors[key]);

  const statuses: Array<{ id: RestaurantStatus; label: string; hint: string }> = [
    { id: "draft", label: t("Draft"), hint: t("Only people with the link can see it.") },
    { id: "published", label: t("Live"), hint: t("Guests can scan the QR and see your menu.") },
    { id: "archived", label: t("Hidden"), hint: t("Nobody can open the menu.") },
  ];

  return (
    <form
      className="mx-auto grid max-w-5xl gap-x-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start"
      onSubmit={onSubmit}
    >
      <div className="min-w-0 space-y-5">
        <PageHeader
          title={t("Restaurant")}
          description={t("Name, phone and hours are enough to start. Add the rest whenever you like.")}
        />

        <fieldset className="rounded-2xl border border-border bg-card p-2">
          <legend className="sr-only">{t("Visibility")}</legend>
          <div className="grid grid-cols-3 gap-1">
            {statuses.map((status) => (
              <label
                key={status.id}
                className={cn(
                  "relative flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/30",
                  form.status === status.id
                    ? status.id === "published"
                      ? "bg-emerald-600 text-white"
                      : "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  status.id === "published" &&
                    !publishAllowed &&
                    "cursor-not-allowed opacity-50 hover:bg-transparent",
                )}
              >
                <input
                  type="radio"
                  name="status"
                  className="sr-only"
                  checked={form.status === status.id}
                  disabled={status.id === "published" && !publishAllowed}
                  onChange={() => set("status", status.id)}
                />
                {status.label}
              </label>
            ))}
          </div>
          <p className="px-3 pt-2 pb-1.5 text-xs text-muted-foreground">
            {statuses.find((status) => status.id === form.status)?.hint}{" "}
            {!publishAllowed ? t("You can go live as soon as we approve your account.") : null}
          </p>
        </fieldset>

        {prefilled ? (
          <p className="flex items-start gap-3 rounded-2xl bg-brand-tint px-4 py-3.5 text-sm leading-relaxed text-foreground">
            <Sparkles className="mt-0.5 size-4.5 shrink-0 text-brand-ink" aria-hidden />
            {t("We’ve filled in a few things to start you off. Change anything you like, then press Save.")}
          </p>
        ) : null}

        <FormSection icon={Store} title={t("The basics")} hint={t("What guests see at the top of your menu")}>
          <div className="flex items-center gap-4 sm:col-span-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              tabIndex={-1}
              aria-label={t("Restaurant logo")}
              disabled={!LOGO_UPLOADS_ENABLED}
              onChange={(e) => void onLogoSelected(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={uploadingLogo || pending}
              aria-label={form.logoUrl ? t("Change logo") : t("Upload logo")}
              onClick={() => {
                if (LOGO_UPLOADS_ENABLED) fileInputRef.current?.click();
                else notifyLogoUnavailable();
              }}
              className={cn(
                "grid size-20 shrink-0 place-items-center overflow-hidden rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/30",
                form.logoUrl
                  ? "border border-border"
                  : "border-2 border-dashed border-brand/50 bg-brand-tint text-primary hover:border-brand",
              )}
            >
              {form.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.logoUrl} alt="" className="size-full object-cover" />
              ) : (
                <ImagePlus className="size-6" aria-hidden />
              )}
            </button>
            <div>
              <p className="text-sm font-semibold text-foreground">
                {uploadingLogo
                  ? t("Uploading…")
                  : LOGO_UPLOADS_ENABLED
                    ? form.logoUrl
                      ? t("Tap your logo to change it")
                      : t("Add your logo")
                    : t("Logo upload coming soon")}
              </p>
              <FieldHint>{t("A square image works best, up to 2 MB.")}</FieldHint>
              {form.logoUrl && LOGO_UPLOADS_ENABLED ? (
                <button
                  type="button"
                  disabled={uploadingLogo || pending}
                  onClick={() => void removeLogo()}
                  className="mt-1 py-1 text-sm font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  {t("Remove")}
                </button>
              ) : null}
            </div>
          </div>

          <Field id="name" label={t("Restaurant name")} error={fieldErrors.name} wide>
            <Input
              id="name"
              placeholder={t("e.g. Mannu Restaurant")}
              value={form.name}
              aria-invalid={Boolean(fieldErrors.name)}
              onChange={(e) => {
                const name = e.target.value;
                // The link follows the name only until the menu is live: after
                // that, changing it would break printed QR codes.
                const followsName = initial.status !== "published" && form.slug === slugify(form.name);
                // Untouched ready-written text keeps using the current name.
                const about = matchAboutIdea(form.description, form.name);
                set("name", name);
                if (about) set("description", aboutText(about, name));
                if (followsName || !form.slug) set("slug", slugify(name));
              }}
            />
          </Field>

          <Field id="tagline" label={t("Tagline")} optional error={fieldErrors.tagline} wide>
            <Input
              id="tagline"
              placeholder={t("Fresh flavors · Warm hospitality · Made with care")}
              value={form.tagline}
              onChange={(e) => set("tagline", e.target.value)}
            />
            {/* Ideas never replace the owner's own words. */}
            {!form.tagline.trim() || (TAGLINE_IDEAS as readonly string[]).includes(form.tagline.trim()) ? (
              <IdeaChips
                ideas={TAGLINE_IDEAS.filter((text) => text !== form.tagline.trim()).map((text) => ({
                  label: text,
                  text,
                }))}
                value={form.tagline}
                onPick={(text) => set("tagline", text)}
              />
            ) : null}
          </Field>

          {editingLink || fieldErrors.slug ? (
            <Field
              id="slug"
              label={t("Menu link (URL)")}
              error={fieldErrors.slug}
              hint={t("Changing this breaks QR codes you have already printed.")}
              wide
            >
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-sm text-muted-foreground">/m/</span>
                <Input
                  id="slug"
                  value={form.slug}
                  autoCapitalize="none"
                  aria-invalid={Boolean(fieldErrors.slug)}
                  onChange={(e) => set("slug", slugify(e.target.value))}
                />
              </div>
            </Field>
          ) : (
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground sm:col-span-2">
              {t("Menu link (URL)")}: <span className="font-medium break-all text-foreground">/m/{form.slug}</span>
              <button
                type="button"
                onClick={() => setEditingLink(true)}
                className="py-1 font-medium text-brand-ink underline underline-offset-2"
              >
                {t("Change")}
              </button>
            </p>
          )}
        </FormSection>

        <FormSection icon={Phone} title={t("Contact & hours")} hint={t("So guests can call, message and find you")}>
          <Field id="phone" label={t("Phone")} error={fieldErrors.phone} hint={t("Printed on your bills.")}>
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={t("e.g. {example}", { example: "98765 43210" })}
              value={form.phone}
              aria-invalid={Boolean(fieldErrors.phone)}
              onChange={(e) => set("phone", e.target.value)}
            />
          </Field>

          <Field
            id="whatsapp"
            label={t("WhatsApp number")}
            optional
            error={fieldErrors.whatsapp}
            hint={t("Guests tap this to chat with you.")}
          >
            <Input
              id="whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder={t("e.g. {example}", { example: "98765 43210" })}
              value={form.whatsapp}
              aria-invalid={Boolean(fieldErrors.whatsapp)}
              onChange={(e) => set("whatsapp", e.target.value)}
            />
            {phoneAsWhatsApp && phoneAsWhatsApp !== normalizeWhatsApp(form.whatsapp) ? (
              <button
                type="button"
                onClick={() => set("whatsapp", formatWhatsApp(phoneAsWhatsApp))}
                className="py-1 text-sm font-medium text-brand-ink underline underline-offset-2"
              >
                {t("Same as phone")}
              </button>
            ) : normalizeWhatsApp(form.whatsapp) ? (
              <a
                href={whatsappLink(normalizeWhatsApp(form.whatsapp)!, "Test from my menu settings")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block py-1 text-sm text-brand-ink underline underline-offset-2"
              >
                {t("Test this number in WhatsApp")}
              </a>
            ) : null}
          </Field>

          <Field
            id="address"
            label={t("Address")}
            error={fieldErrors.address}
            hint={t("Add a landmark and PIN code so it’s easy to find.")}
            wide
          >
            <Input
              id="address"
              autoComplete="street-address"
              placeholder={t("e.g. {example}", { example: "45 MG Road, near City Mall, Pune 411001" })}
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
            />
          </Field>

          <HoursPicker value={form.timing} onChange={(timing) => set("timing", timing)} />
        </FormSection>

        <h2 className="pt-3 text-sm font-semibold text-muted-foreground">{t("When you have a minute")}</h2>

        <FoldSection
          icon={Star}
          title={t("Story & Google reviews")}
          hint={t("Tell guests about you and collect reviews")}
          defaultOpen
          forceOpen={hasError("description", "googleReviewUrl")}
        >
          <Field id="description" label={t("About your restaurant")} error={fieldErrors.description} wide>
            <Textarea
              id="description"
              placeholder={t("Welcome to our kitchen. Share your story, specialties, and must-try dishes.")}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              className="min-h-24"
            />
            {!form.description.trim() || matchAboutIdea(form.description, form.name) ? (
              <IdeaChips
                ideas={ABOUT_IDEAS.map((idea) => ({ label: t(idea.label), text: aboutText(idea, form.name) }))}
                value={form.description}
                onPick={(text) => set("description", text)}
              />
            ) : null}
          </Field>
          <Field
            id="googleReviewUrl"
            label={t("Google review link")}
            error={fieldErrors.googleReviewUrl}
            hint={tRich("In your Google Business Profile, tap <b>Ask for reviews</b> and copy the link. Guests see a gentle “Review us on Google” after their order is completed, in your menu footer, and as a QR on printed bills. Leave blank to hide it.")}
            wide
          >
            <Input
              id="googleReviewUrl"
              type="url"
              inputMode="url"
              autoComplete="off"
              placeholder="https://g.page/r/…/review"
              value={form.googleReviewUrl}
              aria-invalid={Boolean(fieldErrors.googleReviewUrl)}
              onChange={(e) => set("googleReviewUrl", e.target.value)}
            />
            {reviewUrl ? (
              <a
                href={reviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block py-1 text-sm text-brand-ink underline underline-offset-2"
              >
                {t("Check this link opens your review page")}
              </a>
            ) : null}
          </Field>
        </FoldSection>

        <FoldSection
          icon={IndianRupee}
          title={t("Payments & GST")}
          hint={t("UPI ID, GST and FSSAI numbers for your bills")}
          forceOpen={hasError("upiId", "gstin", "fssai", "taxRate", "currency")}
        >
          <Field
            id="upiId"
            label={t("UPI ID")}
            error={fieldErrors.upiId}
            hint={t("Guests scan a QR on the bill to pay the exact amount with GPay, PhonePe or Paytm.")}
            wide
          >
            <Input
              id="upiId"
              placeholder={t("e.g. {example}", { example: "yourshop@okhdfcbank" })}
              autoCapitalize="none"
              autoCorrect="off"
              value={form.upiId}
              aria-invalid={Boolean(fieldErrors.upiId)}
              onChange={(e) => set("upiId", e.target.value)}
            />
          </Field>
          <Field
            id="gstin"
            label={t("GSTIN")}
            error={fieldErrors.gstin}
            hint={t("Printed on invoices. Leave blank if not registered.")}
            wide
          >
            <Input
              id="gstin"
              placeholder={t("e.g. {example}", { example: "22AAAAA0000A1Z5" })}
              value={form.gstin}
              aria-invalid={Boolean(fieldErrors.gstin)}
              onChange={(e) => set("gstin", e.target.value.toUpperCase())}
            />
          </Field>
          <Field
            id="fssai"
            label={t("FSSAI number")}
            error={fieldErrors.fssai}
            hint={t("14 digits, on your food licence or registration. Printed on every bill.")}
            wide
          >
            <Input
              id="fssai"
              inputMode="numeric"
              autoComplete="off"
              value={form.fssai}
              aria-invalid={Boolean(fieldErrors.fssai)}
              onChange={(e) => set("fssai", e.target.value)}
            />
          </Field>
          <Field
            id="taxRate"
            label={t("GST rate (%)")}
            error={fieldErrors.taxRate}
            hint={t("Prefilled on new bills, shown as CGST + SGST halves.")}
          >
            <Input
              id="taxRate"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              placeholder="5"
              value={form.taxRate}
              aria-invalid={Boolean(fieldErrors.taxRate)}
              onChange={(e) => set("taxRate", e.target.value)}
            />
          </Field>
          <Field
            id="currency"
            label={t("Currency symbol")}
            error={fieldErrors.currency}
            hint={t("Used next to prices on the menu.")}
          >
            <Input
              id="currency"
              placeholder="₹"
              value={form.currency}
              aria-invalid={Boolean(fieldErrors.currency)}
              onChange={(e) => set("currency", e.target.value)}
            />
          </Field>
        </FoldSection>

        <FoldSection
          icon={ClipboardList}
          title={t("Dine-in ordering")}
          hint={t("Let guests order from their table")}
          forceOpen={hasError("tables", "location" as keyof FormState, "orderGeoRadiusMeters")}
        >
          <div className="space-y-3 sm:col-span-2">
            <h3 className="text-sm font-semibold">{t("Tables & seats")}</h3>
            {activeTableCount === 0 ? (
              <div className="rounded-xl bg-muted p-4">
                <Label htmlFor="table-count">{t("How many tables do you have?")}</Label>
                <div className="mt-2 flex max-w-xs gap-2">
                  <Input
                    id="table-count"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_TABLES_AT_ONCE}
                    placeholder="10"
                    value={tableCount}
                    onChange={(e) => setTableCount(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addManyTables();
                      }
                    }}
                  />
                  <Button type="button" className="h-11 shrink-0" onClick={addManyTables}>
                    {t("Create")}
                  </Button>
                </div>
              </div>
            ) : (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {form.tables
                  .filter((table) => table.isActive)
                  .map((table) => (
                    <li key={table.id} className="relative">
                      <Input
                        value={table.label}
                        aria-label={t("Table name")}
                        onChange={(e) => renameTable(table.id, e.target.value)}
                        className="pr-10"
                      />
                      <button
                        type="button"
                        aria-label={t("Deactivate {table}", { table: table.label })}
                        onClick={() => deactivateTable(table.id)}
                        className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-xl text-muted-foreground outline-none hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/30"
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    </li>
                  ))}
              </ul>
            )}
            <div className="flex gap-2">
              <Input
                placeholder={t("e.g. Table 7 or Patio A")}
                aria-label={t("Table name")}
                value={newTableLabel}
                onChange={(e) => setNewTableLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTable();
                  }
                }}
              />
              <Button type="button" variant="outline" className="h-11 shrink-0" onClick={addTable}>
                <Plus className="size-4" aria-hidden />
                {t("Add")}
              </Button>
            </div>
          </div>

          <TableAreas canAdd={hasModule("kitchen")} tables={form.tables} onChange={(tables) => setForm((prev) => ({ ...prev, tables }))} />

          <div className="space-y-4 border-t border-border pt-5 sm:col-span-2">
            <SwitchRow
              id="require-gps"
              title={t("Only guests at the restaurant can order")}
              hint={
                form.requireGuestGps
                  ? t("Checks that the guest’s phone is near you. Stops prank orders.")
                  : t("GPS check is off. Keep confirming orders carefully — prank tickets from outside the restaurant become easier.")
              }
              checked={form.requireGuestGps}
              onCheckedChange={(next) => set("requireGuestGps", next)}
            />
            {form.requireGuestGps ? (
              <div className="space-y-3 rounded-xl bg-muted p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    {hasPin ? (
                      <>
                        <CircleCheck className="size-5 text-emerald-700" aria-hidden />
                        {t("Location set")}
                      </>
                    ) : (
                      t("Set this while you’re at the restaurant")
                    )}
                  </p>
                  <Button type="button" variant="outline" onClick={useMyLocation} disabled={locating}>
                    <MapPin className="size-4" aria-hidden />
                    {locating ? t("Reading location…") : t("Use my current location")}
                  </Button>
                </div>
                <details className="text-sm">
                  <summary className="cursor-pointer py-1 text-muted-foreground">
                    {t("Adjust distance or type the location")}
                  </summary>
                  <div className="mt-3 grid gap-4 sm:grid-cols-3">
                    <Field id="radius" label={t("Order radius (meters)")} error={fieldErrors.orderGeoRadiusMeters}>
                      <Input
                        id="radius"
                        type="number"
                        min={30}
                        max={500}
                        value={form.orderGeoRadiusMeters}
                        onChange={(e) => set("orderGeoRadiusMeters", e.target.value)}
                      />
                    </Field>
                    <Field id="lat" label={t("Latitude")}>
                      <Input
                        id="lat"
                        inputMode="decimal"
                        placeholder="28.613900"
                        value={form.lat}
                        onChange={(e) => set("lat", e.target.value)}
                      />
                    </Field>
                    <Field id="lng" label={t("Longitude")}>
                      <Input
                        id="lng"
                        inputMode="decimal"
                        placeholder="77.209000"
                        value={form.lng}
                        onChange={(e) => set("lng", e.target.value)}
                      />
                    </Field>
                  </div>
                </details>
              </div>
            ) : null}
          </div>

          <SwitchRow
            id="ordering-enabled"
            className="border-t border-border pt-5 sm:col-span-2"
            title={t("Enable dine-in ordering")}
            hint={
              !hasModule("orders")
                ? t("Your plan doesn't include the ordering module. Ask an admin to enable it.")
                : canEnableOrdering
                  ? form.requireGuestGps
                    ? t("Guests on your published menu can place table tickets when they are nearby.")
                    : t("Guests can place table tickets without a location check.")
                  : form.requireGuestGps
                    ? t("Add a venue pin and at least one active table first.")
                    : t("Add at least one active table first.")
            }
            checked={form.orderingEnabled && canEnableOrdering}
            disabled={!canEnableOrdering}
            onCheckedChange={(next) => set("orderingEnabled", next)}
          />
        </FoldSection>

        {/* Save stays in reach while scrolling, above the phone tab bar. The
            bar is solid so the fields passing under it don't show through. */}
        <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex gap-2 rounded-2xl border border-border bg-card p-2 shadow-[0_8px_24px_-8px_rgba(28,25,23,0.22)] sm:justify-end lg:bottom-4">
          <Button
            type="submit"
            size="lg"
            variant={nextStep ? "outline" : "default"}
            disabled={pending}
            className="max-sm:flex-1"
          >
            {pending ? t("Saving…") : t("Save")}
          </Button>
          {nextStep ? (
            <Button
              type="submit"
              size="lg"
              disabled={pending}
              data-next={nextStep.href}
              aria-label={t("Save and go to {page}", { page: t(nextStep.label) })}
              className="max-sm:flex-1"
            >
              {t("Save & next")}
              <ArrowRight className="size-4" aria-hidden />
            </Button>
          ) : null}
        </div>
      </div>

      <aside className="sticky top-8 hidden lg:block">
        <p className="mb-3 text-center text-sm font-medium text-muted-foreground">{t("What guests see")}</p>
        <MenuPreview
          theme={form.theme}
          name={form.name.trim() || t("Restaurant name")}
          tagline={form.tagline}
          logoUrl={form.logoUrl}
          currency={form.currency}
          dishes={toPreviewDishes(items, platform)}
        />
      </aside>
    </form>
  );
}
