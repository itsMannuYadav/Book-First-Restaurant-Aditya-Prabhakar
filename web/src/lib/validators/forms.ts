import { z } from "zod";
import { MAX_VIDEO_URL, parseVideoUrl } from "@/lib/menu/video";
import { normalizeWhatsApp } from "@/lib/menu/whatsapp";
import { safeImageUrl } from "@/lib/menu/image-url";
import { MAX_REVIEW_URL, parseGoogleReviewUrl } from "@/lib/menu/google-review";
import { MAX_ADDONS, MAX_CHOICE_NAME, MAX_VARIANTS } from "@/lib/menu/choices";

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const signupSchema = z.object({
  restaurantName: z.string().min(2, "Restaurant name is required"),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const restaurantSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Restaurant name needs at least 2 characters"),
  slug: z
    .string()
    .trim()
    .min(2, "Menu URL is required")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Menu URL can only use lowercase letters, numbers, and hyphens (example: cafe-aroma)",
    ),
  tagline: z.string().optional(),
  description: z.string().optional(),
  logoUrl: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  /** Digits with country code; empty = no WhatsApp button. */
  whatsapp: z
    .string()
    .trim()
    .max(24, "That number looks too long")
    .transform((v, ctx) => {
      if (!v) return "";
      const digits = normalizeWhatsApp(v);
      if (!digits) {
        ctx.addIssue({
          code: "custom",
          message: "Enter a WhatsApp number with country code, like +91 98765 43210",
        });
        return z.NEVER;
      }
      return digits;
    })
    .optional(),
  /** Canonical Google review link; empty = no review prompt. */
  googleReviewUrl: z
    .string()
    .trim()
    .max(MAX_REVIEW_URL, "That link is too long")
    .transform((v, ctx) => {
      if (!v) return "";
      const url = parseGoogleReviewUrl(v);
      if (!url) {
        ctx.addIssue({
          code: "custom",
          message: "Paste the review link from your Google Business Profile",
        });
        return z.NEVER;
      }
      return url;
    })
    .optional(),
  timing: z.string().optional(),
  currency: z.string().min(1, "Currency is required (example: ₹)"),
  gstin: z
    .string()
    .trim()
    .max(20, "GSTIN looks too long")
    .optional(),
  fssai: z
    .string()
    .trim()
    .regex(/^(\d{14})?$/, "An FSSAI number has 14 digits")
    .optional(),
  /** UPI ID (VPA) like name@okhdfcbank — shown as a pay QR on bills. */
  upiId: z
    .string()
    .trim()
    .max(60, "UPI ID looks too long")
    .refine((v) => !v || /^[a-zA-Z0-9._-]{2,}@[a-zA-Z][a-zA-Z0-9.-]{1,}$/.test(v), {
      message: "Enter a UPI ID like yourname@okhdfcbank",
    })
    .optional(),
  taxRate: z.coerce
    .number()
    .min(0, "Tax rate can’t be negative")
    .max(50, "Tax rate must be 50% or less")
    .optional(),
  theme: z.enum(["dark", "rustic", "minimal", "savan"]),
  status: z.enum(["draft", "published", "archived"]),
  location: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .optional()
    .nullable(),
  orderGeoRadiusMeters: z.coerce
    .number()
    .min(30, "Radius must be at least 30m")
    .max(500, "Radius must be 500m or less"),
  requireGuestGps: z.boolean(),
  orderingEnabled: z.boolean(),
  tables: z.array(
    z.object({
      id: z.string().min(1),
      label: z.string().trim().min(1, "Table label is required").max(40),
      isActive: z.boolean(),
      area: z.string().trim().max(40).optional(),
      extra: z.number().min(0).max(100).optional(),
    }),
  ),
});

export const categorySchema = z.object({
  name: z.string().min(1, "Name is required"),
  icon: z.string().optional(),
  description: z.string().optional(),
  isVisible: z.boolean(),
});

const menuItemChoiceSchema = z.object({
  id: z.string().min(1).max(32),
  name: z
    .string()
    .trim()
    .min(1, "Every option needs a name")
    .max(MAX_CHOICE_NAME, `Option names must be ${MAX_CHOICE_NAME} characters or less`),
  price: z.coerce.number().min(0, "Option prices must be 0 or more"),
});

export const menuItemSchema = z.object({
  categoryId: z.string().min(1, "Category is required"),
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
  price: z.coerce.number().min(0, "Price must be 0 or more"),
  badge: z.string().optional(),
  tags: z.array(z.string()),
  isAvailable: z.boolean(),
  imageUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => !v || safeImageUrl(v) !== undefined, "That photo link won’t work. Upload the photo instead.")
    .optional(),
  variants: z
    .array(menuItemChoiceSchema)
    .max(MAX_VARIANTS, `Up to ${MAX_VARIANTS} portions per dish`)
    .refine((v) => v.length !== 1, "Add at least two portions, or remove the only one")
    .default([]),
  addons: z
    .array(menuItemChoiceSchema)
    .max(MAX_ADDONS, `Up to ${MAX_ADDONS} add-ons per dish`)
    .default([]),
  /** Stored in canonical form; empty string = no video. */
  videoUrl: z
    .string()
    .trim()
    .max(MAX_VIDEO_URL, "That link is too long")
    .transform((v, ctx) => {
      if (!v) return "";
      const video = parseVideoUrl(v);
      if (!video) {
        ctx.addIssue({
          code: "custom",
          message: "Paste a YouTube or Instagram Reel link",
        });
        return z.NEVER;
      }
      return video.url;
    })
    .optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type RestaurantInput = z.infer<typeof restaurantSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type MenuItemInput = z.infer<typeof menuItemSchema>;
