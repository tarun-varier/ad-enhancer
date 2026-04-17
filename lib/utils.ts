const PRIVATE_HOSTNAME_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
  /^0\./,
  /^::1$/,
  /^fc/i,
  /^fd/i,
  /\.local$/i,
  /\.internal$/i,
];

export function isPrivateOrUnsafeUrl(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return true;
    const host = u.hostname;
    return PRIVATE_HOSTNAME_PATTERNS.some((re) => re.test(host));
  } catch {
    return true;
  }
}

export async function fetchImageAsDataUrl(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; AdEnhancer/1.0)",
      Accept: "image/*",
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Could not fetch ad image (status ${res.status}).`);
  }
  const contentType = (res.headers.get("content-type") || "image/jpeg").toLowerCase();
  let mediaType = "image/jpeg";
  if (contentType.includes("png")) mediaType = "image/png";
  else if (contentType.includes("gif")) mediaType = "image/gif";
  else if (contentType.includes("webp")) mediaType = "image/webp";
  else if (contentType.includes("jpeg") || contentType.includes("jpg")) mediaType = "image/jpeg";

  const arrayBuf = await res.arrayBuffer();
  const base64 = Buffer.from(arrayBuf).toString("base64");
  return `data:${mediaType};base64,${base64}`;
}

export function safeJsonParse(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1] : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Model did not return valid JSON.");
  }
}

export function isValidHtml(html: string): boolean {
  if (!html || html.length < 20) return false;
  const lower = html.toLowerCase();
  return lower.includes("<html") || lower.includes("<body") || lower.includes("<!doctype");
}

export function navigationWasAltered(original: string, patched: string): boolean {
  const navRegex = /<nav[\s\S]*?<\/nav>/i;
  const originalNav = original.match(navRegex)?.[0] ?? "";
  const patchedNav = patched.match(navRegex)?.[0] ?? "";
  if (!originalNav && !patchedNav) return false;
  return originalNav !== patchedNav;
}

export function hasVisibleCTA(html: string): boolean {
  return /<(a|button)[^>]*>[\s\S]{1,120}?<\/(a|button)>/i.test(html);
}

export function truncateHtml(html: string, maxBytes = 500_000): { html: string; truncated: boolean } {
  if (Buffer.byteLength(html, "utf8") <= maxBytes) {
    return { html, truncated: false };
  }
  const buf = Buffer.from(html, "utf8").subarray(0, maxBytes);
  return { html: buf.toString("utf8"), truncated: true };
}
