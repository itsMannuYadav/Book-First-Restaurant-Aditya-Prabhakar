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
  "QR menu free forever",
  "No app for guests",
  "Works on every phone",
  "Update prices in seconds",
] as const;

export const FEATURES: Array<{
  icon: LucideIcon;
  /** Tile label: a word or two. */
  short: string;
  title: string;
  body: string;
}> = [
  {
    icon: Palette,
    short: "Your look",
    title: "A menu that looks like your brand",
    body: "Pick from designer themes — dark luxury, rustic, minimal and more. Your logo, your cover photo, your dishes.",
  },
  {
    icon: RefreshCw,
    short: "Prices",
    title: "Change prices without reprinting",
    body: "Edit a price, mark a dish sold out, or add today’s special. Guests see it the moment you save.",
  },
  {
    icon: Leaf,
    short: "Veg filter",
    title: "Veg & non-veg filters built in",
    body: "Guests tap once to see only what they eat. Spice, chef’s pick and bestseller badges help them decide faster.",
  },
  {
    icon: Languages,
    short: "10 languages",
    title: "Your menu in 10 Indian languages",
    body: "Hindi, Marathi, Tamil, Bengali and more. Guests switch language in one tap; you review every translation, or auto-fill it in seconds.",
  },
  {
    icon: PlayCircle,
    short: "Dish videos",
    title: "Let guests watch the dish",
    body: "Paste a YouTube or Instagram link and a short food video plays right on the menu — no app, no upload.",
  },
  {
    icon: MessageCircle,
    short: "WhatsApp & reviews",
    title: "WhatsApp chats & Google reviews",
    body: "One tap opens a WhatsApp chat with your table number filled in. After the meal, guests get a gentle invite to review you on Google.",
  },
  {
    icon: BellRing,
    short: "Table orders",
    title: "Table orders that ring until you answer",
    body: "Guests order from their table. Your phone or tablet rings, the kitchen gets a printed KOT, and the guest sees live status.",
  },
  {
    icon: FileText,
    short: "GST bills",
    title: "GST bills with a UPI QR",
    body: "Tax calculated for you, a pay-by-UPI QR with the exact amount, and a cash / UPI / card tally at closing time.",
  },
  {
    icon: QrCode,
    short: "QR codes",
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
    body: "Once your account is approved, publish and place the QR on your tables. Add ordering, billing or staff logins whenever you're ready.",
  },
];

export type ComparisonValue = boolean | "partial";

export const COMPARISON: {
  columns: [string, string, string];
  rows: Array<{ label: string; /** Said while the row is lit up. */ why: string; values: [ComparisonValue, ComparisonValue, ComparisonValue] }>;
} = {
  columns: ["Printed menu", "PDF behind a QR", "My Menu"],
  rows: [
    { label: "Update prices instantly", why: "Change ₹180 to ₹200 and the next guest already sees it. Paper needs a printer; a PDF needs a new file.", values: [false, "partial", true] },
    { label: "Easy to read at the table", why: "A PDF means pinching and zooming. This menu is made for the phone in their hand.", values: [true, false, true] },
    { label: "Hide sold-out dishes", why: "One switch, and nobody orders what the kitchen has run out of.", values: [false, false, true] },
    { label: "Veg / non-veg filter", why: "One tap, and guests see only what they eat.", values: [false, false, true] },
    { label: "In your guest’s language", why: "Ten languages, one QR. Guests pick theirs.", values: [false, false, true] },
    { label: "Dish videos", why: "Let the sizzle do the selling, right on the menu.", values: [false, false, true] },
    { label: "Guests order from the table", why: "No waving for a waiter. The order rings on your phone.", values: [false, false, true] },
    { label: "No reprinting costs", why: "The QR stays the same, however often the menu changes.", values: [false, true, true] },
    { label: "Free to start", why: "The QR menu is free forever. Add-ons only if you want them.", values: [false, true, true] },
  ],
};

export const FAQS: Array<{ q: string; a: string }> = [
  {
    q: "Is the QR menu really free?",
    a: "Yes — forever, with no dish limit. Themes, photos, 10 languages, dish videos, veg filters, WhatsApp and Google review buttons are all included. You only pay for the extras you add, like table ordering or GST billing.",
  },
  {
    q: "How does add-on pricing work?",
    a: "There are 12 add-ons, each with its own price from ₹79 to ₹349 a month, and you pick only the ones you need. Need just billing? Pay for just billing. Table ordering is ₹299/month, GST billing ₹199/month and staff logins ₹99/month. Any two together are 10% less, any three or more 20% less. Pay for 5 months at once and you get 6: those three come to ₹2,388 instead of ₹3,582, which is 33% less. Add one later and it ends on the same day as the rest, so you pay only for the days until then.",
  },
  {
    q: "Can I try an add-on before paying?",
    a: "Yes. Every add-on has a 14-day free trial — no card needed. When it ends, the add-on simply switches off unless you choose to keep it; your menu keeps working either way. Pay early and you keep all your free days: your paid time starts after the trial ends, and your first month costs 20% less. Pay within 48 hours of your first menu going live and you get 2 months for the price of 1 instead.",
  },
  {
    q: "Do my waiters need email accounts?",
    a: "No. With staff logins you add each person with a 4–6 digit PIN and a role — manager, cashier or waiter / kitchen. They sign in on the restaurant phone or tablet by tapping their name. Remove someone and they're signed out instantly.",
  },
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
    a: "Yes, with the Table ordering add-on. Guests pick their table and order; your device rings until someone confirms, and you can print a kitchen ticket (KOT) on any thermal printer.",
  },
  {
    q: "Can I create GST bills?",
    a: "Yes, with the GST billing add-on. Tax is calculated with your restaurant’s GST rate, the bill shows a UPI QR for the exact amount, and you can print it or download a PDF invoice.",
  },
];
