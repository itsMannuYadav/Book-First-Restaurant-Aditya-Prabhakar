import type {
  Category,
  MenuItemRecord,
  Restaurant,
  TextTranslation,
} from "@/types";
import type { LanguageTranslations } from "@/lib/firebase/translations";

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
  return [{ id: `${doc}.${field}`, doc, field, label, source: text, multiline }];
}

/** Every non-empty base text in the menu, grouped the way owners think of it. */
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
    const fields = [
      ...textField(cDoc, "name", "Category", category.name),
      ...textField(cDoc, "description", "Category description", category.description, true),
    ];
    for (const item of items.filter((i) => i.categoryId === category.id)) {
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
  return { ...draft, [f.doc]: current };
}

/** Stored translations for one language, as an editable draft. */
export function draftFromStored(
  lang: string,
  restaurant: Restaurant,
  categories: Category[],
  items: MenuItemRecord[],
): Draft {
  const draft: Draft = {};
  if (restaurant.i18n?.[lang]) draft.r = { ...restaurant.i18n[lang] };
  for (const c of categories) {
    const t = c.i18n?.[lang];
    if (t) draft[`c:${c.id}`] = { ...t };
  }
  for (const i of items) {
    const t = i.i18n?.[lang];
    if (t) draft[`i:${i.id}`] = { ...t, choices: t.choices ? { ...t.choices } : undefined };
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
