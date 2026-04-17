import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";

interface CtaTargetingOptions {
  selector?: string;
  expectedText?: string;
  originalText?: string;
}

const CTA_CANDIDATE_SELECTOR =
  'a, button, [role="button"], input[type="submit"], input[type="button"]';

const CTA_VERB_RE =
  /\b(get|start|try|buy|shop|join|book|claim|download|subscribe|apply|request|watch|learn|continue|launch|unlock|create|sign\s*up|free\s*trial)\b/i;

const NAV_LABEL_RE =
  /^(home|product|products|features|solutions|pricing|docs|blog|about|careers|support|login|log in|sign in)$/i;

const NAV_CONTEXT_RE = /\b(menu|header|logo|footer|breadcrumb|topbar|globalnavigation|site-header)\b/i;
const CTA_CONTEXT_RE = /\b(hero|cta|button|primary|action|signup|trial|get-started|start)\b/i;
const ACTION_HREF_RE = /\b(signup|sign-up|trial|get-started|start|demo|contact|book|buy|checkout)\b/i;
const NAV_HREF_RE = /^\/(product|products|features|feature|pricing|about|blog|docs|help|support|home)(\/|$)/i;
const NON_CTA_CONTROL_RE = /\b(accordion|carousel|tab|toggle|play|pause|dropdown|menuitem|trigger)\b/i;

export function findBestCtaElement(
  $: cheerio.CheerioAPI,
  options: CtaTargetingOptions = {}
): cheerio.Cheerio<any> | null {
  const explicitCandidates = options.selector ? $(options.selector).toArray() : [];
  const fallbackCandidates = $(CTA_CANDIDATE_SELECTOR).toArray();
  const combined = dedupeNodes([...explicitCandidates, ...fallbackCandidates]);

  if (combined.length === 0) {
    return null;
  }

  const expected = normalizeText(options.expectedText);
  const original = normalizeText(options.originalText);

  let best: { node: AnyNode; score: number } | null = null;

  for (const node of combined) {
    const el = $(node);
    const text = normalizeText(getElementActionText($, el));
    if (!text) continue;

    let score = 0;

    if (explicitCandidates.includes(node)) {
      score += 12;
    }

    if (CTA_VERB_RE.test(text)) {
      score += 35;
    }

    if (NAV_LABEL_RE.test(text)) {
      score -= 55;
    }

    const textLength = text.length;
    if (textLength < 2 || textLength > 70) {
      score -= 40;
    }

    const href = (el.attr("href") ?? "").toLowerCase();
    if (ACTION_HREF_RE.test(href)) {
      score += 14;
    }

    const context = buildContextText($, el);
    if (CTA_CONTEXT_RE.test(context)) {
      score += 24;
    }
    const inContentArea = isInContentArea($, el);

    if (NAV_CONTEXT_RE.test(context) && !inContentArea) {
      score -= 120;
    }

    if (NON_CTA_CONTROL_RE.test(context)) {
      score -= 70;
    }

    if (isLikelyGlobalNavigation($, el)) {
      score -= 90;
    }

    if (NAV_HREF_RE.test(href)) {
      score -= 40;
    }

    if (inContentArea) {
      score += 35;
    }

    const wordCount = text.split(/\s+/).filter(Boolean).length;
    if (wordCount > 8) {
      score -= 28;
    }
    if (wordCount > 12) {
      score -= 40;
    }

    if (isHidden(el)) {
      score -= 60;
    }

    if (expected) {
      score += similarityBoost(text, expected);
    }
    if (original) {
      score += similarityBoost(text, original);
    }

    if (!best || score > best.score) {
      best = { node, score };
    }
  }

  return best ? $(best.node) : null;
}

export function buildStableSelector(
  $: cheerio.CheerioAPI,
  element: cheerio.Cheerio<any>
): string {
  if (element.length === 0) {
    return "a, button";
  }

  const id = element.attr("id");
  if (id) {
    const idSelector = `#${escapeCssIdent(id)}`;
    if ($(idSelector).length === 1) {
      return idSelector;
    }
  }

  const classes = pickUsefulClasses(element.attr("class"));
  if (classes.length > 0) {
    const classSelector = `${tagName(element)}.${classes.map(escapeCssIdent).join(".")}`;
    if ($(classSelector).length === 1) {
      return classSelector;
    }
  }

  const path: string[] = [];
  let cursor = element;
  let depth = 0;

  while (cursor.length > 0 && depth < 4) {
    const segment = segmentSelector($, cursor);
    if (!segment) break;
    path.unshift(segment);

    const trial = path.join(" > ");
    if ($(trial).length === 1) {
      return trial;
    }

    const parent = cursor.parent();
    if (parent.length === 0 || /^(body|html)$/i.test(tagName(parent))) {
      break;
    }
    cursor = parent;
    depth += 1;
  }

  const fallback = `${tagName(element)}:nth-of-type(${nthOfType(element)})`;
  return fallback || "a, button";
}

export function getElementActionText(
  $: cheerio.CheerioAPI,
  element: cheerio.Cheerio<any>
): string {
  if (element.length === 0) return "";

  const tag = tagName(element);
  if (tag === "input") {
    const value = element.attr("value");
    return normalizeWhitespace(value ?? "");
  }

  const ariaLabel = element.attr("aria-label");
  const ownText = normalizeWhitespace(element.text());

  if (ownText) return ownText;
  return normalizeWhitespace(ariaLabel ?? "");
}

function similarityBoost(candidate: string, target: string): number {
  if (!candidate || !target) return 0;
  if (candidate === target) return 35;
  if (candidate.includes(target) || target.includes(candidate)) return 20;

  const candidateTokens = tokenSet(candidate);
  const targetTokens = tokenSet(target);
  if (candidateTokens.size === 0 || targetTokens.size === 0) return 0;

  let overlap = 0;
  for (const token of candidateTokens) {
    if (targetTokens.has(token)) overlap += 1;
  }

  const ratio = overlap / Math.max(candidateTokens.size, targetTokens.size);
  return ratio >= 0.7 ? 15 : ratio >= 0.45 ? 10 : ratio >= 0.25 ? 4 : 0;
}

function isInContentArea($: cheerio.CheerioAPI, element: cheerio.Cheerio<any>): boolean {
  return element.closest("main, section, article, form, .hero, [role='main']").length > 0;
}

function isHidden(element: cheerio.Cheerio<any>): boolean {
  const hidden = (element.attr("hidden") ?? "").toLowerCase();
  const ariaHidden = (element.attr("aria-hidden") ?? "").toLowerCase();
  return hidden !== "" || ariaHidden === "true";
}

function buildContextText($: cheerio.CheerioAPI, element: cheerio.Cheerio<any>): string {
  const parts: string[] = [];
  const chain = [element, ...element.parents().toArray().slice(0, 5).map((n) => $(n))];

  for (const node of chain) {
    const tag = tagName(node);
    const cls = node.attr("class") ?? "";
    const id = node.attr("id") ?? "";
    const aria = node.attr("aria-label") ?? "";
    parts.push(`${tag} ${cls} ${id} ${aria}`);
  }

  return parts.join(" ").toLowerCase();
}

function isLikelyGlobalNavigation($: cheerio.CheerioAPI, element: cheerio.Cheerio<any>): boolean {
  const hasNavAncestor =
    element.closest("header, nav, [role='navigation'], .nav, .navbar, .navigation").length > 0;
  const inMain = element.closest("main, section, article, form, .hero, [role='main']").length > 0;

  return hasNavAncestor && !inMain;
}

function segmentSelector($: cheerio.CheerioAPI, element: cheerio.Cheerio<any>): string {
  const id = element.attr("id");
  if (id) {
    const idSelector = `#${escapeCssIdent(id)}`;
    if ($(idSelector).length === 1) return idSelector;
  }

  const tag = tagName(element);
  if (!tag) return "";

  const classes = pickUsefulClasses(element.attr("class"));
  if (classes.length > 0) {
    return `${tag}.${classes.map(escapeCssIdent).join(".")}`;
  }

  return `${tag}:nth-of-type(${nthOfType(element)})`;
}

function nthOfType(element: cheerio.Cheerio<any>): number {
  const tag = tagName(element);
  if (!tag) return 1;

  let index = 1;
  let prev = element.prev();
  while (prev.length > 0) {
    if (tagName(prev) === tag) index += 1;
    prev = prev.prev();
  }

  return index;
}

function tagName(element: cheerio.Cheerio<any>): string {
  const node = element.get(0);
  if (!node || node.type !== "tag") return "";
  return node.tagName.toLowerCase();
}

function pickUsefulClasses(classAttr?: string): string[] {
  if (!classAttr) return [];
  return classAttr
    .split(/\s+/)
    .map((c) => c.trim())
    .filter(Boolean)
    .filter((c) => c.length < 80)
    .slice(0, 2);
}

function tokenSet(value: string): Set<string> {
  return new Set(
    value
      .split(/[^a-z0-9]+/)
      .map((x) => x.trim())
      .filter((x) => x.length > 1)
  );
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeText(value?: string): string {
  if (!value) return "";
  return normalizeWhitespace(value).toLowerCase();
}

function dedupeNodes(nodes: AnyNode[]): AnyNode[] {
  const out: AnyNode[] = [];
  const seen = new Set<AnyNode>();
  for (const node of nodes) {
    if (seen.has(node)) continue;
    seen.add(node);
    out.push(node);
  }
  return out;
}

function escapeCssIdent(value: string): string {
  return value.replace(/([ !"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, "\\$1");
}
