/*
 * Lets the Tables page open without internet. It only keeps that one page and
 * the files it needs; everything else, and all data, always comes from the
 * network. Registered by the dashboard, never on a guest's menu.
 */
const CACHE = "mymenu-tables-v1";
const PAGE = "/tables";
/** Then the saved page is quicker than a connection that barely works. */
const PATIENCE_MS = 4000;
/** Reloading during an outage needn't wait that long every time. */
const PATIENCE_AGAIN_MS = 1000;
let failedAt = 0;

const OFFLINE_PAGE = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>No internet</title>
<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;padding:24px;text-align:center;color:#1c1917">
<main><h1 style="font-size:24px;margin:0 0 8px">No internet</h1>
<p style="margin:0 0 24px;color:#57534e">This page needs a connection. Orders, bills and payments still work under Tables.</p>
<a href="/tables" style="display:inline-block;padding:14px 24px;border-radius:12px;background:#1c1917;color:#fff;font-weight:600;text-decoration:none">Open Tables</a>
</main></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

async function openPage(request) {
  const cached = await caches.match(PAGE, { cacheName: CACHE });
  if (!cached) return fetch(request);
  const giveUp = new AbortController();
  const patience = Date.now() - failedAt < 120000 ? PATIENCE_AGAIN_MS : PATIENCE_MS;
  const timer = setTimeout(() => giveUp.abort(), patience);
  try {
    const response = await fetch(request, { signal: giveUp.signal });
    failedAt = 0;
    return response.status >= 500 ? cached : response;
  } catch {
    failedAt = Date.now();
    return cached;
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    if (url.pathname === PAGE) event.respondWith(openPage(request).catch(() => offline()));
    else event.respondWith(fetch(request).catch(() => offline()));
    return;
  }
  // Built files never change under the same name.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request.url, { cacheName: CACHE }).then((hit) => hit ?? fetch(request)));
  }
});

function offline() {
  return new Response(OFFLINE_PAGE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

/**
 * Saves the newest Tables page with every file it names, plus the ones the
 * open page loaded later (language, fonts). The old copy stays in use until
 * all of the new one is there.
 */
async function savePage(loaded) {
  const response = await fetch(PAGE, { cache: "no-store" });
  if (!response.ok || response.redirected) return;
  const html = await response.clone().text();
  const named = [...html.matchAll(/\/_next\/static\/[^"'\\\s)<>]+/g)].map((m) => m[0]);
  const cache = await caches.open(CACHE);
  const add = async (path) => {
    if (await cache.match(path)) return;
    const file = await fetch(path);
    if (!file.ok) throw new Error(`${path}: ${file.status}`);
    await cache.put(path, file);
  };
  const needed = [...new Set(named)];
  const extra = loaded.filter((path) => path.startsWith("/_next/static/") && !needed.includes(path));
  await Promise.all(needed.map(add));
  await Promise.allSettled(extra.map(add));
  await cache.put(PAGE, response);
  const keep = new Set([PAGE, ...needed, ...extra]);
  for (const entry of await cache.keys()) {
    const { pathname, search } = new URL(entry.url);
    if (!keep.has(pathname + search)) await cache.delete(entry);
  }
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "save-tables") {
    event.waitUntil(savePage(event.data.loaded ?? []).catch((err) => console.warn("Tables wasn't saved for offline use.", err)));
  }
});
