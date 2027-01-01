# Getting found in search

Started 1 January 2027. The main address is https://mymenu.myparaverse.company.

## Pages made for searches

| Page | For people searching |
| --- | --- |
| `/` | QR code menu for restaurants, free |
| `/guides/qr-code-menu-for-restaurant` | how to make a QR code menu |
| `/hi/menu-card-ka-qr-code-kaise-banaye` | menu card ka QR code kaise banaye |
| `/tools/restaurant-gst-calculator` | restaurant GST calculator, bill format |
| `/guides/kot-in-restaurant` | KOT full form, KOT format |
| `/guides` | the list of all four |

## How it stays up to date

- Every public page is listed once in `web/src/lib/seo/pages.ts`. Titles, descriptions, canonical links, the sitemap and `llms.txt` come from there.
- `npm test` fails if a public page is missing from the list, or a title is too long or repeated.
- After each live deploy, `.github/workflows/indexnow.yml` tells Bing and other IndexNow search engines which pages changed. Google reads the sitemap instead.
- The rule for anyone changing the site, people or AI, is in `web/AGENTS.md`.

## Decisions

- **The old address `book.mannuyadav.me` still works and is not redirected.** Printed QR codes point to it, and sign-ins and unsent offline bills are stored in the browser under that address. Every page names the new address as the main one, so search engines are told which to list.
- **No FAQ markup.** Google stopped showing FAQ results in May 2026.
- **The app markup has no star rating,** because there are no real reviews yet. Without one Google won't show the rich app result. Add a rating only from real reviews.
- **Restaurants' own menus are not in the sitemap.** Ask owners first.
- **Visitor counts** use Vercel Web Analytics, without cookies, so no cookie notice is needed. Dashboards and guests' menus are not counted. It must also be switched on in Vercel.

## Next steps

- [ ] Switch on Web Analytics for this project in Vercel.
- [ ] Take the made-up "4.9 (1,250+ reviews)" off the sample menu on the home page; it is a made-up café, but it can look like a claim.
- [ ] Add real facts when there are some: a restaurant that agrees to be named, a photo of a real table with the code, a real review.
- [ ] Decide on an honest "My Menu and Petpooja" page. People do search for its price and alternatives. Notes: `pricing/competitor-prices.md`.
- [ ] Ask restaurants whether their menu may be listed in search, then add Restaurant and Menu markup.
- [ ] Check the GST page again whenever the GST Council changes restaurant rates.

## What to look at

- **After 1 week:** Search Console > Pages. Are the pages above indexed?
- **After 4 weeks:** Search Console > Performance. Which searches show the site? Improve the page that already shows up, before writing a new one.
- **Every 3 months:** repeat the check, and read the guides again for anything out of date.
