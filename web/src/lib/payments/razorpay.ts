import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

export const KEY_ID = /^rzp_(test|live)_[A-Za-z0-9]{6,40}$/;

export type RazorpayPayment = { id: string; order_id: string | null; status: string; method: string; amount: number; currency: string };

const hmac = (text: string, secret: string) => createHmac("sha256", secret).update(text).digest("hex");

function same(given: string, right: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** What the guest's phone reports. `orderId` is ours, never the phone's word for it. */
export const validPayment = (orderId: string, paymentId: string, signature: string, keySecret: string) =>
  same(signature, hmac(`${orderId}|${paymentId}`, keySecret));

/** `raw` must be the message exactly as it arrived. */
export const validWebhook = (raw: string, signature: string, webhookSecret: string) => same(signature, hmac(raw, webhookSecret));

/**
 * Sent with every order: collect the money once the bank approves it, whatever
 * the account's own setting. Uncollected money goes back to the payer. Minutes.
 */
export const COLLECT = {
  capture: "automatic",
  capture_options: { automatic_expiry_period: 4320, manual_expiry_period: 7200, refund_speed: "normal" },
};

export const toPaise = (rupees: number) => Math.round(rupees * 100);

const sealKey = (master: string) => Buffer.from(hkdfSync("sha256", master, "my-menu", "payment-keys", 32));

/** A copy of the database alone must not give away a restaurant's payment account. */
export function seal(text: string, master: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sealKey(master), iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

/** null when the server's own key has changed since: the owner enters theirs again. */
export function unseal(sealed: string, master: string): string | null {
  try {
    const raw = Buffer.from(sealed, "base64");
    const decipher = createDecipheriv("aes-256-gcm", sealKey(master), raw.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export class RazorpayError extends Error {
  constructor(readonly status: number) {
    super(`Razorpay answered ${status}`);
    this.name = "RazorpayError";
  }
}

export async function razorpay<T>(keys: { keyId: string; keySecret: string }, path: string, body?: object): Promise<T> {
  const base = process.env.RAZORPAY_API_URL || "https://api.razorpay.com";
  const response = await fetch(`${base}/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`${keys.keyId}:${keys.keySecret}`).toString("base64")}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new RazorpayError(response.status);
  return (await response.json()) as T;
}
