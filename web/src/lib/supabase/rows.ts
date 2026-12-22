/**
 * Database columns are snake_case; the app's types are camelCase. These
 * convert only the top-level keys — JSON columns (tables, i18n, line items…)
 * keep their camelCase contents untouched.
 */
function toSnake(key: string): string {
  return key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
}

function toCamel(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

/** camelCase object → row for insert/update. `undefined` values are dropped. */
export function toRow(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    out[toSnake(key)] = value;
  }
  return out;
}

/** Row from the database → camelCase record the mappers understand. */
export function fromRow(row: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!row || typeof row !== "object") return out;
  for (const [key, value] of Object.entries(row as Record<string, unknown>)) {
    // Mappers treat missing fields as "unset"; NULL columns mean the same.
    if (value === null) continue;
    out[toCamel(key)] = value;
  }
  return out;
}

/** Error thrown for a failed Supabase request (keeps the Postgres code). */
export class DbError extends Error {
  code?: string;
  details?: string;
  constructor(message: string, code?: string, details?: string) {
    super(message);
    this.name = "DbError";
    this.code = code;
    this.details = details;
  }
}

type SupabaseLikeError = {
  message?: string;
  code?: string;
  details?: string | null;
} | null;

/** Throws a real `Error` for a Supabase `{ error }` result. */
export function throwIfError(error: SupabaseLikeError): void {
  if (!error) return;
  throw new DbError(
    error.message || "Database request failed.",
    error.code ?? undefined,
    error.details ?? undefined,
  );
}

/** Supabase timestamps → ISO strings, so `localeCompare` sorts correctly. */
export function isoOrEmpty(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : value;
}

/**
 * Updates/deletes blocked by row level security don't error — they just touch
 * zero rows. Ask for `.select("id")` and pass the result here to surface that.
 */
export function expectAffected(
  result: { data: unknown[] | null; error: SupabaseLikeError },
  message = "Nothing was saved — you may not have permission to change this. Refresh and try again.",
): void {
  throwIfError(result.error);
  if (!result.data || result.data.length === 0) {
    throw new DbError(message, "42501");
  }
}

const PAGE = 1000;
type Page = PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>;

/** The database returns at most 1,000 rows at a time; a busy month has more. */
export async function allRows(page: (from: number, to: number) => Page, max = Infinity): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (;;) {
    const want = Math.min(PAGE, max - rows.length);
    const { data, error } = await page(rows.length, rows.length + want - 1);
    throwIfError(error);
    rows.push(...(data ?? []));
    if ((data ?? []).length < want || rows.length >= max) return rows;
  }
}
