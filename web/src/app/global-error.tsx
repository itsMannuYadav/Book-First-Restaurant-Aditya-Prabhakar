"use client";

import { useEffect } from "react";
import { reloadForNewFiles } from "@/lib/stale-files";

/** The last resort, when even the page frame failed. It can't use our styles. */
export default function GlobalError({ error }: { error: unknown }) {
  useEffect(() => {
    console.error(error);
    reloadForNewFiles(error);
  }, [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", padding: 20, textAlign: "center", fontFamily: "system-ui, sans-serif", background: "#fff", color: "#1c1917" }}>
        <title>This page didn’t load · My Menu</title>
        <div>
          <h1 style={{ fontSize: 26, margin: 0 }}>This page didn’t load</h1>
          <p style={{ margin: "12px 0 24px" }}>Please try again.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ font: "inherit", fontWeight: 600, padding: "14px 24px", border: 0, borderRadius: 12, background: "#1c1917", color: "#fff", cursor: "pointer" }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
