import { NextRequest } from "next/server";
import { isPrivateOrUnsafeUrl } from "@/lib/utils";

const ALLOWED_ASSET_EXTENSIONS =
  /\.(css|js|mjs|woff2?|ttf|otf|eot|png|jpg|jpeg|gif|svg|webp|ico)(\?.*)?$/i;

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url")?.trim();

  if (!rawUrl) {
    return new Response("Missing url", { status: 400 });
  }

  let upstreamUrl: URL;
  try {
    upstreamUrl = new URL(rawUrl);
  } catch {
    return new Response("Invalid url", { status: 400 });
  }

  const normalizedUrl = upstreamUrl.toString();

  if (isPrivateOrUnsafeUrl(normalizedUrl)) {
    return new Response("Unsafe target URL", { status: 403 });
  }

  if (!ALLOWED_ASSET_EXTENSIONS.test(normalizedUrl)) {
    return new Response("Only asset files can be proxied", { status: 403 });
  }

  try {
    const upstream = await fetch(normalizedUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; AdEnhancer/1.0; +https://adenhancer.local)",
        Referer: upstreamUrl.origin,
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!upstream.ok) {
      return new Response(`Upstream error: ${upstream.status}`, { status: 502 });
    }

    const contentType = upstream.headers.get("content-type") ?? "application/octet-stream";
    if (contentType.includes("text/css")) {
      const css = await upstream.text();
      const rewrittenCss = rewriteCssUrlsToProxy(css, normalizedUrl);
      const cacheControl =
        process.env.NODE_ENV === "production"
          ? "public, max-age=3600, stale-while-revalidate=86400"
          : "no-store";

      return new Response(rewrittenCss, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": cacheControl,
          "X-AdEnhancer-Proxy": "1",
        },
      });
    }

    const body = await upstream.arrayBuffer();
    const cacheControl =
      process.env.NODE_ENV === "production"
        ? "public, max-age=3600, stale-while-revalidate=86400"
        : "no-store";

    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": cacheControl,
        "X-AdEnhancer-Proxy": "1",
      },
    });
  } catch {
    return new Response("Proxy fetch failed", { status: 502 });
  }
}

function rewriteCssUrlsToProxy(css: string, cssSourceUrl: string): string {
  const withUrlRewrites = css.replace(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/gi, (_match, quote, rawUrl) => {
    const proxied = toProxyAssetPath(rawUrl, cssSourceUrl);
    return `url(${quote}${proxied}${quote})`;
  });

  return withUrlRewrites.replace(
    /@import\s+(?:url\(\s*)?(['"]?)([^'"\)\s]+)\1\s*\)?/gi,
    (_match, quote, rawUrl) => {
      const proxied = toProxyAssetPath(rawUrl, cssSourceUrl);
      return `@import ${quote}${proxied}${quote}`;
    }
  );
}

function toProxyAssetPath(rawUrl: string, baseUrl: string): string {
  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("tel:") ||
    trimmed.startsWith("#")
  ) {
    return rawUrl;
  }

  if (trimmed.startsWith("/api/proxy?url=")) {
    return trimmed;
  }

  try {
    const absolute = new URL(trimmed, baseUrl).toString();
    if (isPrivateOrUnsafeUrl(absolute)) {
      return rawUrl;
    }
    if (!ALLOWED_ASSET_EXTENSIONS.test(absolute)) {
      return rawUrl;
    }
    return `/api/proxy?url=${encodeURIComponent(absolute)}`;
  } catch {
    return rawUrl;
  }
}
