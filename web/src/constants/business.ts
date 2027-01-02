/**
 * Who runs the platform, as shown on the About, Contact and policy pages.
 * Razorpay reads these pages before it switches on live payments.
 */
export const BUSINESS = {
  /** The company behind the product. It must match the name given to Razorpay. */
  legalName: "My ParaVerse",
  website: "https://www.myparaverse.company",
  email: "contact@myparaverse.company",
  /** Left off the Contact page while blank. */
  phone: "",
  address: "Lucknow, Uttar Pradesh, India",
  /** City whose courts hear disputes. */
  courtCity: "Lucknow",
};
