import * as cheerio from "cheerio";
import type { EditScript, PageStructure } from "@/lib/schemas";
import { injectBaseUrl, rewriteAssetsToProxy } from "@/lib/fetchPage";
import { buildStableSelector, findBestCtaElement, getElementActionText } from "@/lib/ctaTargeting";

export function applyEdits(
  rawHtml: string,
  editScript: EditScript,
  pageStructure: PageStructure,
  pageUrl?: string
): string {
  const $ = cheerio.load(rawHtml);

  for (const edit of editScript.edits) {
    try {
      switch (edit.editType) {
        case "text_replace":
        case "cta_update": {
          const target = resolveEditTarget($, edit, pageStructure);
          if (target.length > 0) {
            const previousText = getElementActionText($, target);
            setElementText(target, edit.newText);
            edit.targetSelector = buildStableSelector($, target);
            if (!edit.originalText || edit.originalText.trim().length === 0) {
              edit.originalText = previousText;
            }
          }
          break;
        }
        case "urgency_inject": {
          const ctaTarget = resolvePrimaryCta($, pageStructure, edit);
          if (ctaTarget.length > 0) {
            ctaTarget.before(
              `<span class="ad-enhancer-urgency" style="display:inline-block;background:#e53e3e;color:white;padding:2px 8px;border-radius:3px;font-size:12px;margin-bottom:8px;">${escapeHtml(
                edit.newText
              )}</span>`
            );
            edit.targetSelector = buildStableSelector($, ctaTarget);
          }
          break;
        }
      }
    } catch (err) {
      console.warn(`Edit ${edit.editId} failed:`, err);
    }
  }

  $("head").append("<!-- Enhanced by AdEnhancer v1.0 -->");

  const patched = $.html();

  // Re-inject base URL after edits so the patched HTML still resolves assets
  if (pageUrl) {
    const withBase = injectBaseUrl(patched, pageUrl);
    return rewriteAssetsToProxy(withBase, pageUrl);
  }
  return patched;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function resolveEditTarget(
  $: cheerio.CheerioAPI,
  edit: EditScript["edits"][number],
  pageStructure: PageStructure
): cheerio.Cheerio<any> {
  const isCtaEdit = edit.targetElement === "primaryCTA" || edit.editType === "cta_update";

  if (isCtaEdit) {
    return resolvePrimaryCta($, pageStructure, edit);
  }

  const explicit = $(edit.targetSelector).first();
  if (explicit.length > 0) {
    return explicit;
  }

  if (edit.targetElement === "heroHeadline") {
    return $(pageStructure.heroHeadline.selector).first();
  }

  if (edit.targetElement === "heroSubheadline" && pageStructure.heroSubheadline) {
    return $(pageStructure.heroSubheadline.selector).first();
  }

  return explicit;
}

function resolvePrimaryCta(
  $: cheerio.CheerioAPI,
  pageStructure: PageStructure,
  edit?: EditScript["edits"][number]
): cheerio.Cheerio<any> {
  const resolved = findBestCtaElement($, {
    selector: edit?.targetSelector || pageStructure.primaryCTA.selector,
    expectedText: edit?.originalText,
    originalText: pageStructure.primaryCTA.text,
  });

  if (resolved && resolved.length > 0) {
    return resolved;
  }

  return $(edit?.targetSelector || pageStructure.primaryCTA.selector || "a, button").first();
}

function setElementText(element: cheerio.Cheerio<any>, text: string): void {
  const node = element.get(0);
  if (!node || node.type !== "tag") return;

  if (node.tagName === "input") {
    const inputType = (element.attr("type") ?? "").toLowerCase();
    if (inputType === "submit" || inputType === "button") {
      element.attr("value", text);
      return;
    }
  }

  element.text(text);
}
