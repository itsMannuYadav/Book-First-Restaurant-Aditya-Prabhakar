/** Is a dish of this menu really on the page a guest gets? */
export function pageShowsMenu(html: string, dishNames: string[]): boolean {
  // Escaping differs between the page and the data inside it, so compare the longest plain word.
  const words = dishNames
    .map((name) => (name.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).sort((a, b) => b.length - a.length)[0] ?? "")
    .filter((word) => word.length >= 2);
  return words.length === 0 || words.some((word) => html.includes(word));
}

export type MenuCheck = { slug: string; ok: boolean; problem?: "data" | "page" };
