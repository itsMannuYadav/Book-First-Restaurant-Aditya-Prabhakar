/**
 * Tells Bing and the other IndexNow engines which pages changed.
 * Google doesn't use IndexNow; it reads the sitemap.
 *
 *   npm run indexnow            pages changed in the last 3 days
 *   npm run indexnow -- --all   every page, for a first run or a big change
 *
 * Run it only once the deploy is live. GitHub does so after each one.
 */
const SITE = "https://mymenu.myparaverse.company";
/** Not a secret: it is served at SITE/KEY.txt, which proves the site is ours. */
const KEY = "1c1083a5111f5b8326ba02c627e4d97b";
const RECENT_DAYS = 3;

const keyFile = await fetch(`${SITE}/${KEY}.txt`);
if (!keyFile.ok || (await keyFile.text()).trim() !== KEY) throw new Error(`Key file is not live yet (${keyFile.status})`);

const sitemap = await fetch(`${SITE}/sitemap.xml`);
if (!sitemap.ok) throw new Error(`Sitemap answered ${sitemap.status}`);
const entries = [...(await sitemap.text()).matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, entry]) => ({
  url: entry.match(/<loc>(.*?)<\/loc>/)[1],
  changed: entry.match(/<lastmod>(.*?)<\/lastmod>/)?.[1],
}));
if (!entries.length) throw new Error("The sitemap lists no pages");

const since = Date.now() - RECENT_DAYS * 86_400_000;
const urlList = entries.filter((e) => process.argv.includes("--all") || (e.changed && Date.parse(e.changed) >= since)).map((e) => e.url);
if (!urlList.length) {
  console.log("No pages changed in the last few days.");
  process.exit(0);
}

const answer = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList }),
});
console.log(`IndexNow answered ${answer.status} for ${urlList.length} pages:\n${urlList.join("\n")}`);
// 200: received. 202: received, key still being checked.
if (![200, 202].includes(answer.status)) {
  console.error(await answer.text());
  process.exit(1);
}
