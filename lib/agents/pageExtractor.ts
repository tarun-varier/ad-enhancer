import * as cheerio from "cheerio";
import { openrouter, MODEL_ID } from "@/lib/llm";
import { PROMPTS } from "@/lib/prompts";
import { PageStructureSchema, type PageStructure } from "@/lib/schemas";
import { isPrivateOrUnsafeUrl, safeJsonParse, truncateHtml } from "@/lib/utils";
import { fetchPageHtml, injectBaseUrl, rewriteAssetsToProxy } from "@/lib/fetchPage";
import { buildStableSelector, findBestCtaElement, getElementActionText } from "@/lib/ctaTargeting";

export interface ExtractionResult {
  structure: PageStructure;
  truncated: boolean;
}

export async function extractPageStructure(pageUrl: string): Promise<ExtractionResult> {
  if (isPrivateOrUnsafeUrl(pageUrl)) {
    throw new Error("Refusing to fetch private or non-http(s) URL.");
  }

  const rawBody = await fetchPageHtml(pageUrl);
  const { html: truncatedHtml, truncated } = truncateHtml(rawBody);

  // Inject base URL so preview iframe can resolve relative assets
  const withBase = injectBaseUrl(truncatedHtml, pageUrl);
  const rawHtml = rewriteAssetsToProxy(withBase, pageUrl);

  const $ = cheerio.load(rawHtml);
  const editableSections = extractEditableSections($);

  const labelResponse = await openrouter.chat.completions.create({
    model: MODEL_ID,
    max_tokens: 1000,
    temperature: 0,
    messages: [
      { role: "system", content: PROMPTS.PAGE_EXTRACTOR_SYSTEM },
      {
        role: "user",
        content: `Label these page sections semantically and return JSON only:\n${JSON.stringify(
          editableSections
        )}`,
      },
    ],
  });

  const text = labelResponse.choices[0]?.message?.content ?? "";
  const parsed = safeJsonParse(text) as Record<string, unknown>;

  const withHtml = { ...parsed, rawHtml };
  const structure = PageStructureSchema.parse(withHtml);

  return { structure, truncated };
}

function extractEditableSections($: cheerio.CheerioAPI) {
  const h1 = $("h1").first().text().trim();
  const h2s = $("h2")
    .slice(0, 5)
    .map((i, el) => ({ text: $(el).text().trim(), index: i }))
    .get();

  const heroParagraph = $("header p, .hero p, section:first-of-type p")
    .first()
    .text()
    .trim();

  const bestCta = findBestCtaElement($, {
    selector:
      "main .hero a, main .hero button, .hero a, .hero button, a.cta, button.cta, main a, main button, a, button",
  });
  const primaryCTAText = bestCta ? getElementActionText($, bestCta) : "";
  const primaryCTASelector = bestCta ? buildStableSelector($, bestCta) : "a, button";

  const metaTitle = $("title").text().trim();

  return {
    h1,
    h1Selector: "h1:first-of-type",
    h2s,
    heroParagraph,
    heroParagraphSelector: "header p, .hero p, section:first-of-type p",
    primaryCTA: primaryCTAText,
    primaryCTASelector,
    metaTitle,
    pageTitle: h1 || metaTitle,
  };
}
