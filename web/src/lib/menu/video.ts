/**
 * Dish videos are links to clips the restaurant already posted. We never
 * host video: we recognise the link, then embed the platform's own player
 * only when a guest taps play.
 */
export type DishVideo =
  | {
      provider: "youtube";
      id: string;
      /** Shorts are portrait; regular videos are landscape. */
      vertical: boolean;
      url: string;
    }
  | {
      provider: "instagram";
      id: string;
      kind: "reel" | "p";
      url: string;
    };

export const MAX_VIDEO_URL = 300;

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const IG_CODE = /^[A-Za-z0-9_-]{5,40}$/;

function toUrl(raw: string): URL | null {
  const text = raw.trim();
  if (!text || text.length > MAX_VIDEO_URL) return null;
  try {
    return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
}

/** Recognise a YouTube (incl. Shorts) or Instagram Reel/post link. */
export function parseVideoUrl(raw: unknown): DishVideo | null {
  if (typeof raw !== "string") return null;
  const url = toUrl(raw);
  if (!url) return null;
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);

  if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
    let id: string | undefined;
    let vertical = false;
    if (host === "youtu.be") id = parts[0];
    else if (parts[0] === "watch") id = url.searchParams.get("v") ?? undefined;
    else if (parts[0] === "shorts") {
      id = parts[1];
      vertical = true;
    } else if (parts[0] === "embed" || parts[0] === "live" || parts[0] === "v") id = parts[1];
    if (!id || !YT_ID.test(id)) return null;
    return {
      provider: "youtube",
      id,
      vertical,
      url: vertical
        ? `https://www.youtube.com/shorts/${id}`
        : `https://www.youtube.com/watch?v=${id}`,
    };
  }

  if (host === "instagram.com") {
    const kind = parts[0] === "p" ? "p" : ["reel", "reels", "tv"].includes(parts[0] ?? "") ? "reel" : null;
    const code = parts[1];
    if (!kind || !code || !IG_CODE.test(code)) return null;
    return {
      provider: "instagram",
      id: code,
      kind,
      url: `https://www.instagram.com/${kind}/${code}/`,
    };
  }

  return null;
}

/** Player URL, loaded only after the guest taps play. */
export function videoEmbedUrl(video: DishVideo): string {
  if (video.provider === "youtube") {
    const params = new URLSearchParams({
      autoplay: "1",
      playsinline: "1",
      rel: "0",
      modestbranding: "1",
    });
    return `https://www.youtube-nocookie.com/embed/${video.id}?${params}`;
  }
  return `https://www.instagram.com/${video.kind}/${video.id}/embed/`;
}

/** Still image for the card; Instagram offers none without its API. */
export function videoThumbnail(video: DishVideo): string | undefined {
  return video.provider === "youtube"
    ? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`
    : undefined;
}

export function isPortrait(video: DishVideo): boolean {
  return video.provider === "instagram" || video.vertical;
}

export function providerName(video: DishVideo): string {
  return video.provider === "youtube" ? "YouTube" : "Instagram";
}
