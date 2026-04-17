import { openrouter, MODEL_ID } from "@/lib/llm";
import { PROMPTS } from "@/lib/prompts";
import { AdAnalysisSchema, type AdAnalysis } from "@/lib/schemas";
import { fetchImageAsDataUrl, safeJsonParse } from "@/lib/utils";

export interface AdAnalyzerInput {
  adImageUrl: string;
  adImageDataUrl?: string;
}

export async function analyzeAd(input: AdAnalyzerInput): Promise<AdAnalysis> {
  const dataUrl =
    input.adImageDataUrl ?? (await fetchImageAsDataUrl(input.adImageUrl));

  const response = await openrouter.chat.completions.create({
    model: MODEL_ID,
    max_tokens: 1000,
    temperature: 0,
    messages: [
      { role: "system", content: PROMPTS.AD_ANALYZER_SYSTEM },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "Analyze this ad creative and return structured JSON only. No preamble.",
          },
          {
            type: "image_url",
            image_url: { url: dataUrl },
          },
        ],
      },
    ],
  });

  const raw = response.choices[0]?.message?.content ?? "";
  const parsed = safeJsonParse(raw) as Record<string, unknown>;
  return AdAnalysisSchema.parse(sanitizeAdAnalysis(parsed));
}

const VALID_TONES = new Set([
  "excitement",
  "trust",
  "urgency",
  "aspiration",
  "fear",
  "curiosity",
]);

function sanitizeAdAnalysis(obj: Record<string, unknown>): Record<string, unknown> {
  const result = { ...obj };

  const tone = typeof result.emotionalTone === "string" ? result.emotionalTone.trim().toLowerCase() : "";
  result.emotionalTone = VALID_TONES.has(tone) ? tone : "curiosity";

  const stringDefaults: Record<string, string> = {
    primaryOffer: "Featured offer",
    ctaText: "Learn More",
    targetAudience: "General audience",
    headline: "Discover more",
    valueProposition: "A compelling offer for you",
  };
  for (const [key, fallback] of Object.entries(stringDefaults)) {
    const v = result[key];
    if (typeof v !== "string" || v.trim() === "") {
      result[key] = fallback;
    }
  }

  for (const arrayKey of ["urgencySignals", "keyVisualElements", "brandColors"]) {
    if (!Array.isArray(result[arrayKey])) {
      result[arrayKey] = [];
    }
  }

  if (result.subheadline !== undefined && (typeof result.subheadline !== "string" || result.subheadline.trim() === "")) {
    delete result.subheadline;
  }

  return result;
}
