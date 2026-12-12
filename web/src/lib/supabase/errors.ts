import { t } from "@/lib/i18n/owner";

/** Friendly error text, in the dashboard's language when one is chosen. */
export function getErrorMessage(error: unknown): string {
  return t(errorText(error));
}

type CodedError = { message?: unknown; code?: unknown; status?: unknown; name?: unknown };

function errorText(error: unknown): string {
  if (!error || typeof error !== "object") {
    return "Something went wrong. Please try again.";
  }
  const e = error as CodedError;
  const code = typeof e.code === "string" ? e.code : "";
  const message = typeof e.message === "string" ? e.message : "";
  const lower = message.toLowerCase();

  // Supabase Auth
  switch (code) {
    case "user_already_exists":
    case "email_exists":
      return "An account with this email already exists.";
    case "invalid_credentials":
      return "Invalid email or password.";
    case "weak_password":
      return "Password is too weak. Use at least 6 characters.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Too many attempts. Please try again later.";
    case "email_not_confirmed":
      return "Please confirm your email first — check your inbox for the link, then sign in.";
    case "provider_disabled":
    case "email_provider_disabled":
      return "This sign-in method is not enabled in Supabase yet.";
  }
  if (lower.includes("invalid login credentials")) {
    return "Invalid email or password.";
  }
  if (lower.includes("user already registered")) {
    return "An account with this email already exists.";
  }

  // Postgres / PostgREST
  if (code === "23505") {
    if (lower.includes("slug")) {
      return "That menu URL is already taken. Try another like my-cafe or spice-house.";
    }
    return "This already exists.";
  }
  if (code === "42501") {
    // Our guard triggers raise readable messages; RLS denials don't.
    if (lower.includes("row-level security") || lower.includes("permission denied")) {
      return "Permission denied. Make sure you’re still signed in as the restaurant owner, then try again.";
    }
    return message;
  }

  // Supabase Storage
  if (e.name === "StorageApiError" || e.name === "StorageError") {
    if (lower.includes("row-level security") || e.status === 403) {
      return "You don’t have permission to upload images. Make sure you’re signed in and Storage rules allow restaurant uploads.";
    }
    if (lower.includes("bucket not found")) {
      return "Logo upload isn’t available right now. Image storage is still being set up — please try again later.";
    }
    if (lower.includes("mime") || lower.includes("size")) {
      return "That image couldn’t be uploaded. Try a different JPG or PNG.";
    }
  }

  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return "Network error. Check your connection and try again.";
  }

  return message || "Something went wrong. Please try again.";
}
