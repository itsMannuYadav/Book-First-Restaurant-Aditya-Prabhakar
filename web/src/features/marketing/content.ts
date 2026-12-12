import {
  BellRing,
  FileText,
  Languages,
  Leaf,
  MessageCircle,
  Palette,
  PlayCircle,
  QrCode,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";

/**
 * Landing page copy, kept as data so marketing can edit it without touching
 * layout code. Claims here must stay true to what the product does today.
 */

export const HERO_TRUST_POINTS = [
  "No app for guests",
  "Works on every phone",
  "Update prices in seconds",
] as const;

export const FEATURES: Array<{
  icon: LucideIcon;
  title: string;
  body: string;
}> = [
  {
    icon: Palette,
    title: "A menu that looks like your brand",
    body: "Pick from designer themes — dark luxury, rustic, minimal and more. Your logo, your cover photo, your dishes.",
  },
  {
    icon: RefreshCw,
    title: "Change prices without reprinting",
    body: "Edit a price, mark a dish sold out, or add today’s special. Guests see it the moment you save.",
  },
  {
    icon: Leaf,
    title: "Veg & non-veg filters built in",
    body: "Guests tap once to see only what they eat. Spice, chef’s pick and bestseller badges help them decide faster.",
  },
  {
    icon: Languages,
    title: "Your menu in 10 Indian languages",
    body: "Hindi, Marathi, Tamil, Bengali and more. Guests switch language in one tap; you review every translation, or auto-fill it in seconds.",
  },
  {
    icon: PlayCircle,
    title: "Let guests watch the dish",
    body: "Paste a YouTube or Instagram link and a short food video plays right on the menu — no app, no upload.",
  },
  {
    icon: MessageCircle,
    title: "WhatsApp chats & Google reviews",
    body: "One tap opens a WhatsApp chat with your table number filled in. After the meal, guests get a gentle invite to review you on Google.",
  },
  {
    icon: BellRing,
    title: "Table orders, straight to you",
    body: "Guests order from their table. Tickets land on your Orders board to confirm, decline or complete.",
  },
  {
    icon: FileText,
    title: "GST bills and invoices",
    body: "Raise bills with tax calculated for you, print them, or share a clean PDF invoice.",
  },
  {
    icon: QrCode,
    title: "Print-ready QR codes",
    body: "Download your QR and put it on tables, counters and takeaway bags. One code — it never needs to change.",
  },
];

export const STEPS: Array<{ title: string; body: string }> = [
  {
    title: "Create your account",
    body: "Sign up with Google or email. Add your restaurant name, hours and contact details.",
  },
  {
    title: "Add your menu",
    body: "Create categories and dishes with prices, photos and veg tags. Pick a theme you love.",
  },
  {
    title: "Print your QR & go live",
    body: "Once your account is approved, publish and place the QR on your tables. Guests scan and browse.",
  },
];

export type ComparisonValue = boolean | "partial";

export const COMPARISON: {
  columns: [string, string, string];
  rows: Array<{ label: string; values: [ComparisonValue, ComparisonValue, ComparisonValue] }>;
} = {
  columns: ["Printed menu", "PDF behind a QR", "DineFirst"],
  rows: [
    { label: "Update prices instantly", values: [false, "partial", true] },
    { label: "Easy to read on a phone", values: [true, false, true] },
    { label: "Hide sold-out dishes", values: [false, false, true] },
    { label: "Veg / non-veg filter", values: [false, false, true] },
    { label: "In your guest’s language", values: [false, false, true] },
    { label: "Dish videos", values: [false, false, true] },
    { label: "Guests order from the table", values: [false, false, true] },
    { label: "No reprinting costs", values: [false, true, true] },
  ],
};

export const PLANS: Array<{
  name: string;
  summary: string;
  features: string[];
  highlighted?: boolean;
}> = [
  {
    name: "Menu",
    summary: "A beautiful QR menu for any café or restaurant.",
    features: [
      "Unlimited categories & dishes",
      "Designer menu themes",
      "Veg / non-veg filters & badges",
      "10 menu languages & dish videos",
      "WhatsApp & Google review buttons",
      "Print-ready QR code",
    ],
  },
  {
    name: "Menu + Orders",
    summary: "Let guests order from their table.",
    features: [
      "Everything in Menu",
      "Dine-in table ordering",
      "Live orders board",
      "Table management",
    ],
    highlighted: true,
  },
  {
    name: "Full",
    summary: "Menu, orders and billing in one place.",
    features: [
      "Everything in Menu + Orders",
      "GST bills & invoices",
      "Printable bills & PDF export",
      "Bill history & status tracking",
    ],
  },
];

export const FAQS: Array<{ q: string; a: string }> = [
  {
    q: "Do my guests need to download an app?",
    a: "No. Guests point their phone camera at the QR code and your menu opens in the browser — no app, no login, no sign-up.",
  },
  {
    q: "How quickly can I update my menu?",
    a: "Instantly. Change a price, hide a sold-out dish or add a special from your dashboard and guests see it the next time they open the menu.",
  },
  {
    q: "Why does my account need approval?",
    a: "We review every new restaurant to keep the platform free of spam and fake listings. You can build your full menu as a draft while you wait; publishing unlocks once you’re approved.",
  },
  {
    q: "Can guests read the menu in their own language?",
    a: "Yes. Turn on any of 10 languages — Hindi, Marathi, Gujarati, Punjabi, Bengali, Tamil, Telugu, Kannada, Malayalam and English. You can type translations yourself or auto-fill them and edit. Guests pick a language once and the menu remembers it.",
  },
  {
    q: "How does the Google review prompt work?",
    a: "Add your Google review link in settings. Guests see a calm “Review us on Google” invite after their order is completed, in your menu footer, and as a QR on printed bills. Every guest is asked the same way — no pop-ups, and no filtering of unhappy guests, which Google doesn’t allow.",
  },
  {
    q: "Do I need to reprint the QR code when my menu changes?",
    a: "Never. Your QR code points to your menu link, which always shows your latest menu.",
  },
  {
    q: "Can guests place orders from the table?",
    a: "Yes, on plans that include Orders. Guests pick their table, place an order, and it appears on your Orders board for you to confirm.",
  },
  {
    q: "Can I create GST bills?",
    a: "Yes, on the Full plan. Add line items, and tax is calculated using your restaurant’s GST rate. Print the bill or download a PDF invoice.",
  },
];
