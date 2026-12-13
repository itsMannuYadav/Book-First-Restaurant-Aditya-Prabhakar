# DineFirst

Premium digital menu SaaS for restaurants.

Restaurant owners create a profile, manage their menu, pick a theme, and share a QR code. Guests scan and browse — no login.

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS + shadcn/ui
- Supabase (Auth, Postgres with row level security, Storage, Realtime)

## Getting started

```bash
cd web
npm install
cp .env.example .env.local   # or use your existing .env
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Supabase (required once)

Follow [SUPABASE_SETUP.md](SUPABASE_SETUP.md): create the project, run
each file in `supabase/migrations/` (in name order) in the SQL Editor, turn on the
sign-in providers, and set the env vars. Restart `npm run dev` after any `.env`
change.

Sample public menu: `/m/cafe-aroma`  
Your restaurant menu: `/m/{your-slug}` after signup + publish

## Architecture

```
src/
  app/                  # routes (marketing, auth, dashboard, public menu)
  components/           # shared + shadcn ui
  features/             # feature modules (auth, menu-public, restaurant, …)
  lib/supabase/         # Supabase clients, auth, restaurants, menu, orders, bills
supabase/migrations/    # database schema, security policies, storage bucket
  types/                # shared TypeScript models
  constants/            # brand, routes, theme options
  data/                 # demo menu JSON fallback
```

## Current status

1. **Done** — Auth, restaurant profile, categories, menu items, themes, QR, public menu from Supabase
2. **Next** — image uploads (Storage), richer empty states, polish