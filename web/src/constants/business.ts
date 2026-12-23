/**
 * Who runs the platform, as shown on the About, Contact and policy pages.
 * Razorpay reads these pages before it switches on live payments.
 */
export const BUSINESS = {
  /** The company behind the product. It must match the name given to Razorpay. */
  legalName: "My ParaVerse",
  website: "https://myparaverse.company",
  email: "mymenu@myparaverse.company",
  /** Left off the Contact page while blank. */
  phone: "",
  address: "Lucknow, Uttar Pradesh, India",
  /** City whose courts hear disputes. */
  courtCity: "Lucknow",
  /** When the policies last changed. */
  updated: "23 December 2026",
};
