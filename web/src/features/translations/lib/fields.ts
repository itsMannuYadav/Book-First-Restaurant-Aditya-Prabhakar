import type {
  Category,
  MenuItemRecord,
  Restaurant,
  TextTranslation,
} from "@/types";
import type { LanguageTranslations } from "@/lib/supabase/translations";
import { sourceHash, sourceKey } from "@/lib/i18n/content";

export type DocKey = `r` | `c:${string}` | `i:${string}`;
type TextField = "name" | "description" | "tagline" | "badge";

/** One piece of menu text that can be translated. */
export interface TranslatableField {
  /** Unique id, e.g. "i:abc.name" or "i:abc.choice.half". */
  id: string;
  doc: DocKey;
  field: TextField | "choice";
  choiceId?: string;
  label: string;
  source: string;
  multiline: boolean;
  /** Key in the translation's `src` map. */
  key: string;
  /** Fingerprint of the current original text. */
  hash: string;
}

export interface FieldGroup {
  title: string;
  fields: TranslatableField[];
}

/** Draft translations for one language, keyed by document. */
export type Draft = Partial<Record<DocKey, TextTranslation>>;

function textField(
  doc: DocKey,
  field: TextField,
  label: string,
  source: string | undefined,
  multiline = false,
): TranslatableField[] {
  const text = source?.trim();
  if (!text) return [];
  return [
    {
      id: `${doc}.${field}`,
      doc,
      field,
      label,
      source: text,
      multiline,
      key: field,
      hash: sourceHash(text),
    },
  ];
}

/**
 * Every non-empty base text in the menu, grouped the way owners think of it.
 * Not what the branch shares: that is translated at the main branch.
 */
export function buildFieldGroups(
  restaurant: Restaurant,
  categories: Category[],
  items: MenuItemRecord[],
): FieldGroup[] {
  const groups: FieldGroup[] = [
    {
      title: "Restaurant",
      fields: [
        ...textField("r", "name", "Name", restaurant.name),
        ...textField("r", "tagline", "Tagline", restaurant.tagline),
      ],
    },
  ];

  for (const category of categories) {
    const cDoc: DocKey = `c:${category.id}`;
    const fields = category.sharedId
      ? []
      : [
          ...textField(cDoc, "name", "Category", category.name),
          ...textField(cDoc, "description", "Category description", category.description, true),
        ];
    for (const item of items.filter((i) => i.categoryId === category.id && !i.sharedId)) {
      const iDoc: DocKey = `i:${item.id}`;
      fields.push(
        ...textField(iDoc, "name", "Dish", item.name),
        ...textField(iDoc, "description", "Description", item.description, true),
        ...textField(iDoc, "badge", "Badge", item.badge),
      );
      for (const choice of [...item.variants, ...item.addons]) {
        fields.push({
          id: `${iDoc}.choice.${choice.id}`,
          doc: iDoc,
          field: "choice",
          choiceId: choice.id,
          label: item.variants.includes(choice) ? "Portion" : "Add-on",
          source: choice.name,
          multiline: false,
          key: sourceKey("choice", choice.id),
          hash: sourceHash(choice.name),
        });
      }
    }
    groups.push({ title: category.name, fields });
  }
  return groups.filter((g) => g.fields.length > 0);
}

export function readDraft(draft: Draft, f: TranslatableField): string {
  const t = draft[f.doc];
  if (!t) return "";
  return (f.field === "choice" ? t.choices?.[f.choiceId!] : t[f.field]) ?? "";
}

/** Record that this translation matches the current original text. */
function stamp(t: TextTranslation, f: TranslatableField): TextTranslation {
  return { ...t, src: { ...(t.src ?? {}), [f.key]: f.hash } };
}

/** Editing a translation means it now follows the current original. */
export function writeDraft(
  draft: Draft,
  f: TranslatableField,
  value: string,
): Draft {
  const current: TextTranslation = { ...(draft[f.doc] ?? {}) };
  if (f.field === "choice") {
    current.choices = { ...(current.choices ?? {}), [f.choiceId!]: value };
  } else {
    current[f.field] = value;
  }
  return { ...draft, [f.doc]: stamp(current, f) };
}

/**
 * The original changed since this translation was written. Translations
 * saved before fingerprints existed have none and count as current.
 */
export function isOutdated(draft: Draft, f: TranslatableField): boolean {
  if (!readDraft(draft, f).trim()) return false;
  const saved = draft[f.doc]?.src?.[f.key];
  return Boolean(saved) && saved !== f.hash;
}

/** Owner checked an outdated translation and it still fits. */
export function confirmDraft(draft: Draft, f: TranslatableField): Draft {
  return { ...draft, [f.doc]: stamp(draft[f.doc] ?? {}, f) };
}

/** Give translations without a fingerprint one, so later edits are noticed. */
export function stampMissing(draft: Draft, fields: TranslatableField[]): Draft {
  let next = draft;
  for (const f of fields) {
    if (readDraft(next, f).trim() && !next[f.doc]?.src?.[f.key]) {
      next = confirmDraft(next, f);
    }
  }
  return next;
}

/** Stored translations for one language, as an editable draft. */
export function draftFromStored(
  lang: string,
  restaurant: Restaurant,
  categories: Category[],
  items: MenuItemRecord[],
): Draft {
  const draft: Draft = {};
  const copy = (t: TextTranslation): TextTranslation => ({
    ...t,
    choices: t.choices ? { ...t.choices } : undefined,
    src: t.src ? { ...t.src } : undefined,
  });
  if (restaurant.i18n?.[lang]) draft.r = copy(restaurant.i18n[lang]);
  for (const c of categories) {
    const t = c.i18n?.[lang];
    if (t) draft[`c:${c.id}`] = copy(t);
  }
  for (const i of items) {
    const t = i.i18n?.[lang];
    if (t) draft[`i:${i.id}`] = copy(t);
  }
  return draft;
}

export function draftToPayload(
  draft: Draft,
  categories: Category[],
  items: MenuItemRecord[],
): LanguageTranslations {
  return {
    restaurant: draft.r,
    categories: Object.fromEntries(categories.map((c) => [c.id, draft[`c:${c.id}`]])),
    items: Object.fromEntries(items.map((i) => [i.id, draft[`i:${i.id}`]])),
  };
}
