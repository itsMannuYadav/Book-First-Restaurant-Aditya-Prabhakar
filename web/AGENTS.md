<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Keep search details up to date with every change

Search engines and AI assistants read this site, so a change isn't finished until what they read is right too. Do this as part of the change, without being asked:

- **New, renamed or removed public page:** update `SEO_PAGES` in `src/lib/seo/pages.ts`. It feeds the title, description, canonical link, sitemap, `llms.txt` and IndexNow. Use `pageMetadata(path)` in the page, and link to the page from somewhere people will see it. Redirect an address that goes away.
- **Changed what a page says** (a feature, price, limit, rule): change its `description` and `summary` if they are now wrong, and set `updated` to today. Never bump `updated` for a style fix; Google stops trusting dates it catches being wrong.
- **Changed a price, feature or company detail:** check every place that repeats it: home, pricing, about, the guides, and `src/lib/seo/structured-data.tsx`. Structured data may only say what the page shows.
- **New signed-in area:** its layout needs `metadata = PRIVATE_PAGE`.
- **GST facts** in the calculator come from official notices linked on the page. Check them again when a rate changes.
- Never add made-up reviews, ratings, customers or numbers, hidden text, or near-copies of a page for other cities or words.
- Keep the `verification` tags in `src/app/layout.tsx` and the key file in `public/`.

`npm test` fails when a public page is missing from the list. After a deploy, GitHub tells Bing and others which pages changed. What was done, and what to look at next, is in `../docs/seo.md`.
