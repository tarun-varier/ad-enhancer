import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";

interface CtaTargetingOptions {
  selector?: string;
  expectedText?: string;
  originalText?: string;
  proposedText?: string;
  authOriented?: boolean;
}

interface CtaCandidate {
  node: AnyNode;
  score: number;
  text: string;
  href: string;
  inMain: boolean;
  inHero: boolean;
  inNavigation: boolean;
  inSidebar: boolean;
  hasActionVerb: boolean;
  isLikelyControl: boolean;
  isAuthCandidate: boolean;
  isSignupCandidate: boolean;
}

const CTA_CANDIDATE_SELECTOR =
  'a, button, [role="button"], input[type="submit"], input[type="button"]';

const CTA_VERB_RE =
  /\b(get|start|try|buy|shop|join|book|claim|download|subscribe|apply|request|watch|learn|continue|launch|unlock|create|sign\s*up|free\s*trial)\b/i;

const NAV_LABEL_RE =
  /^(home|product|products|features|solutions|pricing|docs|blog|about|careers|support|login|log in|sign in)$/i;

const NAV_CONTEXT_RE = /\b(menu|header|logo|footer|breadcrumb|topbar|globalnavigation|site-header)\b/i;
const SIDEBAR_CONTEXT_RE = /\b(sidebar|aside|sidenav|side-nav|rail|drawer|panel)\b/i;
const HERO_CONTEXT_RE = /\b(hero|masthead|banner|above-the-fold)\b/i;
const CTA_CONTEXT_RE = /\b(hero|cta|button|primary|action|signup|trial|get-started|start)\b/i;
const ACTION_HREF_RE = /\b(signup|sign-up|trial|get-started|start|demo|contact|book|buy|checkout)\b/i;
const NAV_HREF_RE = /^\/(product|products|features|feature|pricing|about|blog|docs|help|support|home)(\/|$)/i;
const NON_CTA_CONTROL_RE = /\b(accordion|carousel|tab|toggle|play|pause|dropdown|menuitem|trigger)\b/i;
const AUTH_CTA_TEXT_RE = /\b(sign[\s-]*in|log[\s-]*in|login|account|dashboard|portal)\b/i;
const AUTH_CTA_HREF_RE = /\b(signin|sign-in|login|log-in|account|dashboard|auth)\b/i;
const SIGNUP_CTA_TEXT_RE = /\b(sign[\s-]*up|signup|free|trial|get\s*started|start\s*free)\b/i;
const SIGNUP_CTA_HREF_RE = /\b(signup|sign-up|trial|pricing|free)\b/i;

export function findBestCtaElement(
  $: cheerio.CheerioAPI,
  options: CtaTargetingOptions = {}
): cheerio.Cheerio<any> | null {
  const candidates = collectCtaCandidates($, options);
  const best = chooseBest(candidates);
  return best ? $(best.node) : null;
}

export function findCtaTargetsForUpdate(
  $: cheerio.CheerioAPI,
  options: CtaTargetingOptions = {}
): cheerio.Cheerio<any>[] {
  const authMode = isAuthOriented(
    options,
    normalizeText(options.expectedText),
    normalizeText(options.originalText),
    normalizeText(options.proposedText)
  );

  const candidates = collectCtaCandidates($, options);
  if (candidates.length === 0) return [];

  const heroOrMainCandidates = candidates.filter(
    (candidate) =>
      (candidate.inHero || candidate.inMain) &&
      !candidate.inNavigation &&
      !candidate.isLikelyControl &&
      isViableCtaCandidate(candidate, authMode)
  );

  const navOrSidebarCandidates = candidates.filter(
    (candidate) =>
      (candidate.inNavigation || candidate.inSidebar) &&
      !candidate.isLikelyControl &&
      isViableCtaCandidate(candidate, authMode)
  );

  const heroBest = chooseBest(heroOrMainCandidates);
  const navBest = chooseBest(navOrSidebarCandidates);

  if (heroBest && navBest && heroBest.node !== navBest.node) {
    return [$(heroBest.node), $(navBest.node)];
  }
  if (heroBest) {
    return [$(heroBest.node)];
  }
  if (navBest) {
    return [$(navBest.node)];
  }

  const fallback = chooseBest(candidates);
  return fallback ? [$(fallback.node)] : [];
}

function collectCtaCandidates(
  $: cheerio.CheerioAPI,
  options: CtaTargetingOptions
): CtaCandidate[] {
  const explicitCandidates = options.selector ? $(options.selector).toArray() : [];
  const fallbackCandidates = $(CTA_CANDIDATE_SELECTOR).toArray();
  const combined = dedupeNodes([...explicitCandidates, ...fallbackCandidates]);

  if (combined.length === 0) return [];

  const expected = normalizeText(options.expectedText);
  const original = normalizeText(options.originalText);
  const proposed = normalizeText(options.proposedText);
  const authMode = isAuthOriented(options, expected, original, proposed);
  const explicitSet = new Set(explicitCandidates);

  const candidates: CtaCandidate[] = [];
  for (const node of combined) {
    const scored = scoreCtaCandidate($, node, explicitSet, expected, original, proposed, authMode);
    if (scored) candidates.push(scored);
  }

  return candidates;
}

function scoreCtaCandidate(
  $: cheerio.CheerioAPI,
  node: AnyNode,
  explicitSet: Set<AnyNode>,
  expected: string,
  original: string,
  proposed: string,
  authMode: boolean
): CtaCandidate | null {
  const el = $(node);
  const normalizedText = normalizeText(getElementActionText($, el));
  if (!normalizedText) return null;

  let score = 0;
  const href = (el.attr("href") ?? "").toLowerCase();
  const context = buildContextText($, el);
  const inMain = isInContentArea($, el);
  const inHero = isInHeroArea($, el, context);
  const inNavigation = isLikelyGlobalNavigation($, el);
  const inSidebar = isLikelySidebar($, el, context);
  const hasActionVerb = CTA_VERB_RE.test(normalizedText);
  const isLikelyControl = NON_CTA_CONTROL_RE.test(context);
  const isAuthCandidate = AUTH_CTA_TEXT_RE.test(normalizedText) || AUTH_CTA_HREF_RE.test(href);
  const isSignupCandidate =
    SIGNUP_CTA_TEXT_RE.test(normalizedText) || SIGNUP_CTA_HREF_RE.test(href);

  if (explicitSet.has(node)) {
    score += 12;
  }

  if (hasActionVerb) {
    score += 35;
  }

  if (NAV_LABEL_RE.test(normalizedText) && !(authMode && isAuthCandidate)) {
    score -= 55;
  }

  if (normalizedText.length < 2 || normalizedText.length > 70) {
    score -= 40;
  }

  if (ACTION_HREF_RE.test(href)) {
    score += 14;
  }

  if (CTA_CONTEXT_RE.test(context)) {
    score += 24;
  }

  const authNavCandidate = authMode && isAuthCandidate;

  if (NAV_CONTEXT_RE.test(context) && !inMain && !inHero && !authNavCandidate) {
    score -= 120;
  }

  if (isLikelyControl) {
    score -= 70;
  }

  if (inNavigation && !authNavCandidate) {
    score -= 90;
  }

  if (NAV_HREF_RE.test(href) && !authNavCandidate) {
    score -= 40;
  }

  if (inMain) {
    score += 35;
  }

  if (inHero) {
    score += 22;
  }

  if (inSidebar) {
    score += 16;
  }

  if (authMode) {
    if (isAuthCandidate) {
      score += 120;
    } else {
      score -= 100;
    }
    if (isSignupCandidate && !isAuthCandidate) {
      score -= 80;
    }
  }

  const wordCount = normalizedText.split(/\s+/).filter(Boolean).length;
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
    score += similarityBoost(normalizedText, expected);
  }
  if (original) {
    score += similarityBoost(normalizedText, original);
  }
  if (proposed) {
    score += similarityBoost(normalizedText, proposed);
  }

  return {
    node,
    score,
    text: normalizedText,
    href,
    inMain,
    inHero,
    inNavigation,
    inSidebar,
    hasActionVerb,
    isLikelyControl,
    isAuthCandidate,
    isSignupCandidate,
  };
}

function chooseBest(candidates: CtaCandidate[]): CtaCandidate | null {
  if (candidates.length === 0) return null;

  let best = candidates[0];
  for (const candidate of candidates) {
    if (candidate.score > best.score) {
      best = candidate;
    }
  }

  return best;
}

function isViableCtaCandidate(candidate: CtaCandidate, authMode: boolean): boolean {
  if (candidate.isLikelyControl) return false;

  if (authMode) {
    return candidate.isAuthCandidate && candidate.score >= 10;
  }

  const wordCount = candidate.text.split(/\s+/).filter(Boolean).length;
  if (!candidate.hasActionVerb && !ACTION_HREF_RE.test(candidate.href) && wordCount > 6) {
    return false;
  }

  return candidate.hasActionVerb || ACTION_HREF_RE.test(candidate.href) || candidate.score >= 40;
}

function isAuthOriented(
  options: CtaTargetingOptions,
  expected: string,
  original: string,
  proposed: string
): boolean {
  if (typeof options.authOriented === "boolean") {
    return options.authOriented;
  }

  const text = `${expected} ${original} ${proposed}`.trim();
  if (!text) return false;
  return AUTH_CTA_TEXT_RE.test(text);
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
  if (element.closest("main, [role='main'], article, .hero, [class*='hero'], [id*='hero']").length > 0) {
    return true;
  }

  const inSection = element.closest("section").length > 0;
  if (!inSection) {
    return false;
  }

  const outsidePrimaryContent =
    element.closest("footer, [role='contentinfo'], header, nav, [role='navigation'], aside").length > 0;

  return !outsidePrimaryContent;
}

function isInHeroArea(
  $: cheerio.CheerioAPI,
  element: cheerio.Cheerio<any>,
  context: string
): boolean {
  if (HERO_CONTEXT_RE.test(context)) {
    return true;
  }

  return element.closest(".hero, [class*='hero'], [id*='hero'], .masthead, [class*='banner']").length > 0;
}

function isLikelySidebar(
  $: cheerio.CheerioAPI,
  element: cheerio.Cheerio<any>,
  context: string
): boolean {
  if (SIDEBAR_CONTEXT_RE.test(context)) {
    return true;
  }

  return (
    element.closest("aside, [role='complementary'], .sidebar, [class*='sidebar'], [id*='sidebar']")
      .length > 0
  );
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
