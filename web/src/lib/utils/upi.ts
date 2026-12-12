/**
 * UPI deep link (NPCI spec). Opens GPay / PhonePe / Paytm with the payee and
 * the exact amount filled in; the same string works as a scan-to-pay QR.
 */
export function upiPayUrl(input: {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
}): string {
  const params = new URLSearchParams({
    pa: input.upiId.trim(),
    pn: input.payeeName.trim().slice(0, 50) || "Restaurant",
    am: input.amount.toFixed(2),
    cu: "INR",
  });
  if (input.note) params.set("tn", input.note.slice(0, 50));
  return `upi://pay?${params.toString()}`;
}
