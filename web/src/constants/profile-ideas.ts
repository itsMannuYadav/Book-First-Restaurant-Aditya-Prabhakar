/**
 * Ready-written profile text for a new restaurant. It goes on the guest menu,
 * so it stays in English like the sample dishes; guests' languages come from
 * Translations. Keep every line true for any restaurant of its kind.
 */
export const TAGLINE_IDEAS = [
  "Fresh food, made with care",
  "Home-style cooking, every day",
  "Good food, great company",
  "Pure veg, freshly cooked",
] as const;

/** `{name}` is the restaurant's name. */
export const ABOUT_IDEAS = [
  {
    label: "Family restaurant",
    text: "Welcome to {name}! We serve fresh, home-style food for family and friends. New here? Ask us for today’s favourites.",
  },
  {
    label: "Café",
    text: "Welcome to {name}! Drop in for coffee, snacks and a relaxed place to sit and talk. Ask us what’s fresh today.",
  },
  {
    label: "Street food",
    text: "Welcome to {name}! Quick, tasty street food made fresh when you order. Tell us how spicy you like it.",
  },
] as const;

export function aboutText(idea: (typeof ABOUT_IDEAS)[number], name: string): string {
  return idea.text.replace("{name}", name.trim() || "our restaurant");
}

/** The idea this text came from, if the owner hasn't reworded it. */
export function matchAboutIdea(text: string, name: string) {
  return ABOUT_IDEAS.find((idea) => aboutText(idea, name) === text.trim());
}
