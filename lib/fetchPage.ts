import * as cheerio from "cheerio";
import { isPrivateOrUnsafeUrl } from "@/lib/utils";

const ALLOWED_ASSET_EXTENSIONS =
  /\.(css|js|mjs|woff2?|ttf|otf|eot|png|jpg|jpeg|gif|svg|webp|ico)(\?.*)?$/i;

const PROXY_PREFIX = "/api/proxy?url=";
const JS_GATED_VISIBILITY_CLASSES = [
  "has-nav-phrase",
  "is-loading",
  "loading",
  "preload",
  "preloader",
];

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Accept-Encoding": "gzip, deflate, br",
  "Cache-Control": "no-cache",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Upgrade-Insecure-Requests": "1",
};

export async function fetchPageHtml(pageUrl: string): Promise<string> {
  const diagnostics: string[] = [];

  // Layer 1: Full browser-like headers (~40% of bot-blocked sites)
  try {
    const res = await fetch(pageUrl, {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(10000),
      redirect: "follow",
    });
    diagnostics.push(`direct:${res.status}`);
    if (res.ok) return await res.text();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    diagnostics.push(`direct:error:${formatDiagnosticMessage(msg)}`);
  }

  // Layer 2: Jina Reader API — free, no key, runs real browser infra
  try {
    const jinaRes = await fetch(`https://r.jina.ai/${pageUrl}`, {
      headers: {
        Accept: "text/html",
        "X-Return-Format": "html",
      },
      signal: AbortSignal.timeout(15000),
    });
    diagnostics.push(`jina:${jinaRes.status}`);
    if (jinaRes.ok) {
      const html = await jinaRes.text();
      if (html.trim()) return html;
      diagnostics.push("jina:error:empty-body");
    }
  } catch {
    diagnostics.push("jina:error:request-failed");
  }

  // Layer 3: ScrapingBee (optional paid fallback for production)
  const scrapingBeeKey = process.env.SCRAPINGBEE_KEY;
  if (scrapingBeeKey) {
    try {
      const scrapingRes = await fetch(
        `https://app.scrapingbee.com/api/v1/?api_key=${scrapingBeeKey}&url=${encodeURIComponent(
          pageUrl
        )}&render_js=false`,
        {
          signal: AbortSignal.timeout(20000),
        }
      );
      diagnostics.push(`scrapingbee:${scrapingRes.status}`);
      if (scrapingRes.ok) {
        const html = await scrapingRes.text();
        if (html.trim()) return html;
        diagnostics.push("scrapingbee:error:empty-body");
      }
    } catch {
      diagnostics.push("scrapingbee:error:request-failed");
    }
  }

  throw new Error(
    `Could not fetch this page — it may have bot protection. Diagnostics: ${diagnostics.join(
      ", "
    )}`
  );
}

/**
 * Inject a <base href> and rewrite root-relative asset paths to absolute URLs
 * so that CSS, fonts, and images resolve correctly inside an <iframe srcDoc>.
 */
export function injectBaseUrl(html: string, pageUrl: string): string {
  const origin = new URL(pageUrl).origin;
  const $ = cheerio.load(html);

  // Remove any existing base tag to avoid conflicts
  $("base").remove();

  // Prepend base tag so all relative URLs resolve against origin
  $("head").prepend(`<base href="${origin}/" target="_blank">`);

  // Also rewrite root-relative paths explicitly (belt-and-suspenders for
  // browsers that don't honour <base> for certain resource types)
  $('link[href^="/"]').each((_, el) => {
    const existing = $(el).attr("href")!;
    if (existing.startsWith(PROXY_PREFIX)) return;
    $(el).attr("href", origin + existing);
  });
  $('script[src^="/"]').each((_, el) => {
    const existing = $(el).attr("src")!;
    if (existing.startsWith(PROXY_PREFIX)) return;
    $(el).attr("src", origin + existing);
  });
  $('img[src^="/"]').each((_, el) => {
    const existing = $(el).attr("src")!;
    if (existing.startsWith(PROXY_PREFIX)) return;
    $(el).attr("src", origin + existing);
  });

  // Some pages keep body hidden until their own JS runs. In preview sandbox we
  // intentionally do not execute third-party JS, so remove common gate classes.
  const hiddenClasses = JS_GATED_VISIBILITY_CLASSES.join(" ");
  $("html, body").removeClass(hiddenClasses).removeAttr("hidden");
  stripHiddenInlineStyles($("html"));
  stripHiddenInlineStyles($("body"));

  return $.html();
}

export function rewriteAssetsToProxy(
  html: string,
  pageUrl: string,
  proxyBaseUrl?: string
): string {
  const proxyBase = resolveProxyBaseUrl(proxyBaseUrl);
  const $ = cheerio.load(html);

  const proxify = (url: string): string => toProxyUrl(url, pageUrl, proxyBase);

  $('link[rel="stylesheet"][href]').each((_, el) => {
    const href = $(el).attr("href");
    if (href) {
      $(el).attr("href", proxify(href));
      stripSRIIfProxied($, el);
    }
  });

  $('link[rel="preload"][href]').each((_, el) => {
    const href = $(el).attr("href");
    if (href) {
      $(el).attr("href", proxify(href));
      stripSRIIfProxied($, el);
    }
  });

  $("script[src]").each((_, el) => {
    const src = $(el).attr("src");
    if (src) {
      $(el).attr("src", proxify(src));
      stripSRIIfProxied($, el);
    }
  });

  $("img[src], source[src], video[src], audio[src], track[src]").each((_, el) => {
    const src = $(el).attr("src");
    if (src) $(el).attr("src", proxify(src));
  });

  $("img[srcset], source[srcset]").each((_, el) => {
    const srcset = $(el).attr("srcset");
    if (srcset) {
      $(el).attr("srcset", rewriteSrcset(srcset, pageUrl, proxyBase));
    }
  });

  $("[style]").each((_, el) => {
    const style = $(el).attr("style") ?? "";
    $(el).attr("style", rewriteCssUrls(style, pageUrl, proxyBase));
  });

  $("style").each((_, el) => {
    const css = $(el).html() ?? "";
    $(el).html(rewriteCssUrls(css, pageUrl, proxyBase));
  });

  return $.html();
}

function rewriteSrcset(srcset: string, pageUrl: string, proxyBase: string): string {
  return srcset
    .split(",")
    .map((entry) => {
      const trimmed = entry.trim();
      if (!trimmed) return trimmed;
      const [urlPart, ...descriptor] = trimmed.split(/\s+/);
      const proxied = toProxyUrl(urlPart, pageUrl, proxyBase);
      return descriptor.length > 0 ? `${proxied} ${descriptor.join(" ")}` : proxied;
    })
    .join(", ");
}

function rewriteCssUrls(css: string, pageUrl: string, proxyBase: string): string {
  const withUrls = css.replace(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/gi, (_match, quote, url) => {
    const proxied = toProxyUrl(url, pageUrl, proxyBase);
    return `url(${quote}${proxied}${quote})`;
  });

  return withUrls.replace(
    /@import\s+(?:url\(\s*)?(['"]?)([^'"\)\s]+)\1\s*\)?/gi,
    (_match, quote, url) => {
      const proxied = toProxyUrl(url, pageUrl, proxyBase);
      return `@import ${quote}${proxied}${quote}`;
    }
  );
}

function toProxyUrl(url: string, pageUrl: string, proxyBase: string): string {
  const trimmed = url.trim();
  if (
    !trimmed ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("tel:") ||
    trimmed.startsWith("#")
  ) {
    return url;
  }

  if (trimmed.startsWith(PROXY_PREFIX)) {
    return `${proxyBase}${trimmed}`;
  }
  if (trimmed.startsWith(`${proxyBase}${PROXY_PREFIX}`)) {
    return trimmed;
  }

  try {
    const absolute = new URL(trimmed, pageUrl).href;
    if (isPrivateOrUnsafeUrl(absolute)) {
      return url;
    }
    if (!ALLOWED_ASSET_EXTENSIONS.test(absolute)) {
      return url;
    }
    return `${proxyBase}${PROXY_PREFIX}${encodeURIComponent(absolute)}`;
  } catch {
    return url;
  }
}

function resolveProxyBaseUrl(proxyBaseUrl?: string): string {
  if (proxyBaseUrl) return stripTrailingSlash(proxyBaseUrl);

  const fromHeaders = process.env.NEXT_PUBLIC_PROXY_BASE_URL;
  if (fromHeaders) return stripTrailingSlash(fromHeaders);

  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return stripTrailingSlash(explicit);

  if (process.env.VERCEL_URL) {
    return stripTrailingSlash(`https://${process.env.VERCEL_URL}`);
  }

  return "http://localhost:3000";
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/$/, "");
}

function stripHiddenInlineStyles(elements: cheerio.Cheerio<any>): void {
  elements.each((index) => {
    const node = elements.eq(index);
    const style = node.attr("style");
    if (!style) return;

    const kept = style
      .split(";")
      .map((decl) => decl.trim())
      .filter(Boolean)
      .filter((decl) => !isVisibilityGateDeclaration(decl));

    if (kept.length === 0) {
      node.removeAttr("style");
      return;
    }

    node.attr("style", kept.join("; "));
  });
}

function isVisibilityGateDeclaration(declaration: string): boolean {
  return (
    /^opacity\s*:\s*0(?:\.0+)?$/i.test(declaration) ||
    /^visibility\s*:\s*hidden$/i.test(declaration) ||
    /^display\s*:\s*none$/i.test(declaration)
  );
}

function stripSRIIfProxied($: cheerio.CheerioAPI, element: any): void {
  const node = $(element);
  const target = node.attr("href") ?? node.attr("src");
  if (!target) return;
  if (!target.includes(PROXY_PREFIX)) return;

  node.removeAttr("integrity");
  node.removeAttr("crossorigin");
}

function formatDiagnosticMessage(message: string): string {
  if (!message) return "unknown";
  return message.replace(/\s+/g, " ").trim().slice(0, 120);
}
