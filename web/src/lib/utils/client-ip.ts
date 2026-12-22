/** An IPv6 user gets a whole /64, so rotating inside it is still one caller. */
function normalize(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip.slice(0, 64);
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? [] : Array(Math.max(0, 8 - left.length - right.length)).fill("0");
  return [...left, ...zeros, ...right].slice(0, 4).map((part) => part.replace(/^0+(?=.)/, "")).join(":");
}

/**
 * Caller IP for rate limiting. Vercel sets x-vercel-forwarded-for itself, so
 * it can't be faked; the others are for local runs and other hosts.
 */
export function clientIp(request: Request): string {
  const first = (name: string) => request.headers.get(name)?.split(",")[0]?.trim();
  const ip = first("x-vercel-forwarded-for") || first("x-forwarded-for") || first("x-real-ip");
  return ip ? normalize(ip) : "unknown";
}
