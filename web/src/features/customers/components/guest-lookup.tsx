"use client";

import { useEffect, useState } from "react";
import { Gift } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { phoneKey, rewardReady, rewardText, type GuestCard } from "@/features/customers/lib/customers";
import type { Pos } from "@/features/pos/lib/pos";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";

/** Long enough to finish typing. */
const TYPING_MS = 300;

/**
 * The guest behind a typed number. Looked up again when `after` changes, so
 * the card includes the bill just paid. Null while unknown or without internet.
 */
export function useGuestCard(guests: Pos["guests"], phone: string, after = ""): [GuestCard | null, (card: GuestCard) => void] {
  const key = phoneKey(phone);
  const want = `${key}|${after}`;
  const [found, setFound] = useState<{ want: string; card: GuestCard | null } | null>(null);
  useEffect(() => {
    if (!guests || !key) return;
    let stale = false;
    const timer = window.setTimeout(() => {
      guests
        .card(key)
        .then((card) => !stale && setFound({ want, card }))
        // The bill matters more than the card: it goes on without one.
        .catch(() => {});
    }, TYPING_MS);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [guests, key, want]);
  // Stays when the internet drops: a reward already on the bill must not vanish from it.
  return [found?.want === want ? found.card : null, (card) => setFound({ want, card })];
}

/** Under the phone number on a bill: who it is, and their reward. */
export function GuestLookup({
  card, guests, currency, name, onName, using, onUse, onChange,
}: {
  card: GuestCard;
  /** Missing without internet. */
  guests: Pos["guests"];
  currency: string;
  name: string;
  onName: (name: string) => void;
  using: boolean;
  onUse: (using: boolean) => void;
  onChange: (card: GuestCard) => void;
}) {
  const { loyalty } = card;
  const ready = rewardReady(card.stamps, loyalty);

  function setOffers(offers: boolean) {
    if (!guests) return;
    onChange({ ...card, offers });
    guests.offers(card.phone, offers).catch((err) => {
      onChange({ ...card, offers: !offers });
      toast.error(getErrorMessage(err));
    });
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-border bg-muted/50 p-3 text-sm">
      <div aria-live="polite">
        <p className="font-semibold">
          {card.name || (card.visits ? t("Came before") : t("New guest"))}
          {card.visits ? <span className="font-normal text-muted-foreground"> · {card.visits === 1 ? t("1 visit") : t("{n} visits", { n: card.visits })}</span> : null}
        </p>
        {card.note ? <p className="break-words">{card.note}</p> : null}
        {loyalty && !ready ? <p className="text-muted-foreground">{t("Loyalty card: {n} of {total} visits", { n: card.stamps, total: loyalty.visits })}</p> : null}
      </div>
      {loyalty && ready ? (
        <Button type="button" variant={using ? "default" : "outline"} className="h-auto min-h-11 w-full py-2 whitespace-normal" aria-pressed={using} onClick={() => onUse(!using)}>
          <Gift aria-hidden />
          {using ? t("{reward} added. Tap to take it off", { reward: rewardText(loyalty, currency) }) : t("Use the reward: {reward}", { reward: rewardText(loyalty, currency) })}
        </Button>
      ) : null}
      {!card.name ? (
        <Input
          value={name}
          maxLength={80}
          autoComplete="off"
          placeholder={t("Guest’s name (optional)")}
          aria-label={t("Guest’s name (optional)")}
          onChange={(e) => onName(e.target.value)}
        />
      ) : null}
      <label className="flex min-h-8 cursor-pointer items-center gap-2.5">
        <input type="checkbox" className="size-5 shrink-0 accent-brand" disabled={!guests} checked={card.offers} onChange={(e) => setOffers(e.target.checked)} />
        {t("Said yes to offers on WhatsApp")}
      </label>
    </div>
  );
}
