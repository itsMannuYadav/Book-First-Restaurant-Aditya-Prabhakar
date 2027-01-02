# Supabase setup

The app's backend is Supabase: Auth, Postgres (with row level security), Storage
for logos, and Realtime for the live orders board. You need to set it up once.

## 1. Create the project

Supabase Dashboard → **New project**. Pick the region closest to your guests
(for India: **Mumbai, ap-south-1**).

## 2. Create the database

Dashboard → **SQL Editor** → **New query**, then run each file in
`supabase/migrations/` in name order, one query each:

1. [`20261213000000_init.sql`](supabase/migrations/20261213000000_init.sql):
   every core table, the security policies, the `restaurant-assets` Storage
   bucket, and Realtime for orders and bills.
2. [`20261213010000_staff_addons.sql`](supabase/migrations/20261213010000_staff_addons.sql):
   staff PIN logins, paid add-ons, UPI IDs, payment modes and dish photos.
3. [`20261214000000_menu_view.sql`](supabase/migrations/20261214000000_menu_view.sql):
   lets owners choose whether guests open the full menu or the one-page menu.
4. [`20261222000000_hardening.sql`](supabase/migrations/20261222000000_hardening.sql):
   festival looks, limits against abuse, bill totals worked out in the
   database, plans that end on time, and drafts hidden from guests.
5. [`20261223000000_platform_settings.sql`](supabase/migrations/20261223000000_platform_settings.sql):
   what your team controls from the admin console: dish photos, festival looks
   and menu scan.
6. [`20261224000000_tables_pos.sql`](supabase/migrations/20261224000000_tables_pos.sql):
   table bills, orders taken by staff, whole-rupee bills and guests calling the
   waiter. Run it before deploying the code that uses it.
7. [`20261225000000_offline_billing.sql`](supabase/migrations/20261225000000_offline_billing.sql):
   billing without internet. Until it has been run, billing online works as
   before, but devices can't bill offline.
8. [`20261226000000_split_bills.sql`](supabase/migrations/20261226000000_split_bills.sql):
   split payments and separate bills. Run it before deploying the code that
   uses it: until then, splitting shows an error and everything else works.
9. [`20261227000000_app_orders.sql`](supabase/migrations/20261227000000_app_orders.sql):
   Zomato and Swiggy orders. Run it before deploying the code that uses it:
   until then, entering such an order shows an error and everything else works.
10. [`20261228000000_stock.sql`](supabase/migrations/20261228000000_stock.sql):
    stock and recipes. Until it has been run, the Stock page says so and
    everything else works.
11. [`20261229000000_customers.sql`](supabase/migrations/20261229000000_customers.sql):
    customer list and loyalty card. Until it has been run, the Customers page
    says so and everything else works.
12. [`20261230000000_branches.sql`](supabase/migrations/20261230000000_branches.sql):
    several branches under one owner. Until it has been run, adding a branch
    says so and everything else works.
13. [`20261231000000_shared_menu.sql`](supabase/migrations/20261231000000_shared_menu.sql):
    one menu for several branches. Until it has been run, a new branch gets a
    copy of the menu and everything else works.
14. [`20270101000000_cash_count.sql`](supabase/migrations/20270101000000_cash_count.sql):
    opening and closing cash count. Until it has been run, the Cash count page
    says so and everything else works.
15. [`20270102000000_reasons.sql`](supabase/migrations/20270102000000_reasons.sql):
    reasons for cancelled orders, voided bills and discounts, and the most a
    cashier can give. Until it has been run, staff are still asked for a reason
    but it isn't kept, and there is no limit to set.
16. [`20270103000000_report_email.sql`](supabase/migrations/20270103000000_report_email.sql):
    the day's report by email. Also needs `RESEND_API_KEY`, `REPORT_EMAIL_FROM`
    and `CRON_SECRET` in the hosting settings (see `.env.example`). Until all of
    that is there, the setting doesn't show and nothing is sent.
17. [`20270104000000_kitchen_stations.sql`](supabase/migrations/20270104000000_kitchen_stations.sql):
    kitchen stations, each with its own screen and tickets.
18. [`20270105000000_khata.sql`](supabase/migrations/20270105000000_khata.sql):
    credit accounts for regulars. Until it runs, the Khata page says so and nothing else changes.
19. [`20270106000000_bookings.sql`](supabase/migrations/20270106000000_bookings.sql):
    booked tables and the waiting list. Until it runs, they don't show under Tables.
20. [`20270107000000_online_payments.sql`](supabase/migrations/20270107000000_online_payments.sql):
    guests pay online into the restaurant's own Razorpay account. Until it runs,
    Settings says so, and guests keep the plain UPI button.
21. [`20270108000000_feedback_tips.sql`](supabase/migrations/20270108000000_feedback_tips.sql):
    guests say how the meal was, and staff note tips. Until it runs, neither shows.
22. [`20270109000000_device_links.sql`](supabase/migrations/20270109000000_device_links.sql):
    devices on the same Wi-Fi keep seeing each other's orders and bills without
    internet. Until it runs, each device works alone in an outage, as before.
23. [`20270110000000_platform_payments.sql`](supabase/migrations/20270110000000_platform_payments.sql):
    owners pay us online for their add-ons.
24. [`20270111000000_owner_offers.sql`](supabase/migrations/20270111000000_owner_offers.sql):
    the "pay for 1 month, get 2" offer in the 48 hours after a menu first goes
    live, and reminders before an offer, trial or paid time ends. Until it runs, owners still
    get the 20% and 10% offers, and no reminders go out. WhatsApp updates also
    need [docs/whatsapp-reminders.md](../docs/whatsapp-reminders.md).
25. [`20270112000000_fssai.sql`](supabase/migrations/20270112000000_fssai.sql):
    the FSSAI number on bills.
26. [`20270113000000_guest_whatsapp.sql`](supabase/migrations/20270113000000_guest_whatsapp.sql):
    bills sent to guests on WhatsApp, with free messages and packs. It also needs
    the steps in [docs/whatsapp-reminders.md](../docs/whatsapp-reminders.md).

All are safe to run again. If you rerun an older one, rerun the later ones after it.

(With the Supabase CLI you can run `supabase link` and then `supabase db push`
from the `web` folder instead.)

## 3. Turn on sign-in

Dashboard → **Authentication**:

- **Sign In / Providers → Email**: enabled (the default).
  - **Confirm email** on (the default): owners get a link and sign in after
    clicking it. Their workspace is created on that first sign-in.
  - Turn it off if you want owners in the dashboard right after sign-up.
- **Sign In / Providers → Google**: enable it and paste a Google OAuth client
  ID and secret (Google Cloud Console → APIs & Services → Credentials → OAuth
  client ID, type "Web application"). In Google, add the **Callback URL** that
  Supabase shows on that page to "Authorised redirect URIs".
- **URL Configuration**:
  - **Site URL**: your live site, e.g. `https://dinefirst.in`
  - **Redirect URLs**: add
    - `https://dinefirst.in/**`
    - `http://localhost:3000/**`
    - your Vercel preview domain if you use previews, e.g. `https://*-yourteam.vercel.app/**`

## 4. Environment variables

Dashboard → **Project Settings → API** (called "API Keys" in newer projects).

| Variable | Where it comes from | Where to set it |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | `.env.local` and Vercel |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anon` / publishable key | `.env.local` and Vercel |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` / secret key — **keep private** | `.env.local` and Vercel (not `NEXT_PUBLIC_`) |
| `ADMIN_EMAILS`, `NEXT_PUBLIC_ADMIN_EMAILS` | your team's emails, comma-separated | both |

The service-role key is required: the server uses it to set up new accounts,
place guest orders, number invoices, count menu views and run the admin
console. Without it those features answer "not configured".

On Vercel: Project → Settings → Environment Variables → add them for
Production (and Preview), then **redeploy**. You can delete the old
`NEXT_PUBLIC_FIREBASE_*` and `FIREBASE_ADMIN_*` variables.

Check the server setup any time at `/api/health` — it should say
`"database": "ok"`.

## How access is enforced

| Who | Can do |
| --- | --- |
| Guests (no login) | Read published restaurants with their categories and menu items; drafts are hidden. Orders go through `/api/orders` and waiter calls through `/api/calls` (server). |
| Owners | Manage only their own restaurant, menu, orders (status workflow only) and draft bills. Can't approve themselves, publish before approval, or change their own modules. |
| Staff (PIN) | What their role allows. Waiters take orders but can't read bills, take payment, or close a table without a bill. |
| Server (service role) | Creates accounts' profiles, places guest and staff orders, finalizes bills (gapless `INV-<FY>-0001` numbers), counts menu views, admin console. |

The rules live in the SQL file (policies + guard triggers).
