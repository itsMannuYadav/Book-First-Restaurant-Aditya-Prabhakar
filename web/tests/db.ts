import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS = new URL("../supabase/migrations/", import.meta.url);

/** The parts of a Supabase project our SQL relies on. */
const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create schema storage;
  create table auth.users (id uuid primary key, email text);
  create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid);
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema auth, storage to anon, authenticated, service_role;
  grant all on storage.objects to anon, authenticated, service_role;
  create publication supabase_realtime;
`;

export const OWNER = "00000000-0000-4000-8000-000000000001";
export const RIVAL = "00000000-0000-4000-8000-000000000002";
export const WAITER = "00000000-0000-4000-8000-000000000003";

export type Caller = "anon" | "service" | { uid: string; staff?: boolean };

/** A fresh database with every migration applied (twice: they must be re-runnable). */
export async function createDb() {
  const pg = new PGlite();
  await pg.exec(SUPABASE_STUB);
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) await pg.exec(readFileSync(new URL(file, MIGRATIONS), "utf8"));
  await pg.exec(readFileSync(new URL(files.at(-1)!, MIGRATIONS), "utf8"));

  await pg.exec(`
    insert into auth.users (id, email) values ('${OWNER}', 'o@x'), ('${RIVAL}', 'r@x'), ('${WAITER}', 'w@x');
    insert into public.users (uid, email, account_status, modules) values
      ('${OWNER}', 'o@x', 'active', '{"menu":true,"orders":true,"billing":true,"staff":true}'),
      ('${RIVAL}', 'r@x', 'active', '{"menu":true,"orders":false,"billing":false,"staff":false}');
    insert into public.restaurants (id, owner_id, name, slug, status, approval_status) values
      ('r1', '${OWNER}', 'Spice', 'spice', 'published', 'approved'),
      ('draft', '${OWNER}', 'Secret', 'secret', 'draft', 'pending'),
      ('r2', '${RIVAL}', 'Rival', 'rival', 'published', 'approved');
    insert into public.menu_items (id, restaurant_id, name, price) values ('i1', 'r1', 'Dal', 120), ('i2', 'draft', 'Hidden', 1);
    insert into public.orders (id, restaurant_id, short_code, table_id, table_label, total, access_token_hash, client_idempotency_key, status_history)
      values ('o1', 'r1', 'AB12', 't1', 'Table 1', 240, 'h', 'k', '[{"status":"pending","at":"x"}]'), ('o2', 'r2', 'CD34', 't1', 'Table 1', 10, 'h', 'k2', '[]');
    insert into public.staff (id, restaurant_id, owner_id, name, role, modules)
      values ('${WAITER}', 'r1', '${OWNER}', 'Ravi', 'waiter', '{"orders":true}');
    insert into public.staff_secrets (id, pin_hash, pin_salt) values ('${WAITER}', 'x', 'y');
  `);

  /** Runs SQL as a guest, a signed-in user or the server, like PostgREST does. */
  async function as<T = Record<string, unknown>>(caller: Caller, sql: string, params: unknown[] = []): Promise<T[]> {
    const role = caller === "anon" ? "anon" : caller === "service" ? "service_role" : "authenticated";
    const claims =
      typeof caller === "string"
        ? { role }
        : { role, sub: caller.uid, app_metadata: caller.staff ? { staff: true } : {} };
    return pg.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
      await tx.exec(`set local role ${role}`);
      return (await tx.query<T>(sql, params)).rows;
    });
  }
  return { pg, as };
}
