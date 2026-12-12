import { Fragment } from "react";
import { t, type OwnerVars } from "@/lib/i18n/owner";

/**
 * Translate a sentence that has bold words in it. Mark them with <b>…</b>
 * in the English text (and in each translation), so translators can move
 * them to wherever the language puts them.
 */
export function tRich(text: string, vars?: OwnerVars): React.ReactNode {
  const parts = t(text, vars).split(/<b>(.*?)<\/b>/g);
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>,
  );
}
