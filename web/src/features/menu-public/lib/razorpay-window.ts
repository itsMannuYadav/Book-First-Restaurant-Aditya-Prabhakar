"use client";

type Paid = { razorpay_payment_id: string; razorpay_signature: string };
type Options = {
  key: string;
  order_id: string;
  amount: number;
  currency: "INR";
  name: string;
  description: string;
  prefill?: { email: string };
  handler: (paid: Paid) => void;
  modal: { ondismiss: () => void };
};
declare global {
  interface Window {
    Razorpay?: new (options: Options) => { open: () => void };
  }
}

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

function load(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error("Razorpay didn't load"));
    };
    document.head.append(script);
  });
}

/** Razorpay's own payment window. null: the guest closed it. */
export async function payInWindow(input: { keyId: string; orderId: string; amount: number; name: string; description: string; email?: string }): Promise<{ id: string; signature: string } | null> {
  await load();
  return new Promise((resolve) => {
    new window.Razorpay!({
      key: input.keyId,
      order_id: input.orderId,
      amount: input.amount,
      currency: "INR",
      name: input.name,
      description: input.description,
      ...(input.email ? { prefill: { email: input.email } } : {}),
      handler: (paid) => resolve({ id: paid.razorpay_payment_id, signature: paid.razorpay_signature }),
      modal: { ondismiss: () => resolve(null) },
    }).open();
  });
}
