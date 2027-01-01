"use client";

import { useEffect } from "react";

const SCRIPT = "/_vercel/insights/script.js";
const OURS = /^\/(?:(?:guides|tools|hi|about|pricing|contact|terms|privacy|refunds|shipping|signup|login|owner-demo)(?:\/|$)|$)/;

type Visit = { type: string; url: string };
type VercelAnalytics = ((...args: unknown[]) => void) & { q?: unknown[] };
declare global {
  interface Window {
    va?: VercelAnalytics;
    vaq?: unknown[];
  }
}

/** Keeps the address without anything after "?", or drops the visit. */
export function countedVisit(visit: Visit): Visit | null {
  const url = new URL(visit.url);
  return OURS.test(url.pathname) ? { ...visit, url: url.origin + url.pathname } : null;
}

/**
 * Counts visits to our own pages with Vercel Web Analytics, without cookies. The
 * script keeps running when someone moves on to the dashboard or a restaurant's
 * menu, so those are dropped. The privacy policy promises this.
 *
 * It is a plain script tag because the npm package pulls in a Vite version that
 * clashes with our tests.
 */
export function VisitCounter() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || document.querySelector(`script[src="${SCRIPT}"]`)) return;
    window.va ??= (...args) => (window.vaq ??= []).push(args);
    window.va("beforeSend", countedVisit);
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.defer = true;
    document.head.append(script);
  }, []);
  return null;
}
