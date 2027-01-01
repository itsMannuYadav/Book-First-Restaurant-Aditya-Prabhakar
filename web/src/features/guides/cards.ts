import { ROUTES } from "@/constants/routes";

export const GUIDE_CARDS: Array<{ path: string; title: string; body: string; lang: "en" | "hi" }> = [
  { path: ROUTES.toolGst, lang: "en", title: "Restaurant GST calculator and bill format", body: "Add dishes, get CGST, SGST and the total, and print a sample bill." },
  { path: ROUTES.guideKot, lang: "en", title: "KOT in a restaurant, with a free KOT maker", body: "What a kitchen order ticket is, what to write on it, and one you can print." },
  { path: ROUTES.guideQrMenu, lang: "en", title: "How to make a QR code menu", body: "Three ways to do it, what each costs, and a free QR code maker." },
  { path: ROUTES.guideQrMenuHindi, lang: "hi", title: "मेन्यू कार्ड का QR कोड कैसे बनाएं", body: "यही गाइड हिंदी में, फ्री QR कोड मेकर के साथ।" },
];
