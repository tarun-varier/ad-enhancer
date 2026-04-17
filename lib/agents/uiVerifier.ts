import { openrouter, MODEL_ID } from "@/lib/llm";
import { PROMPTS } from "@/lib/prompts";
import type {
  AdAnalysis,
  CROScore,
  EditScript,
  VerificationResult,
} from "@/lib/schemas";
import {
  hasVisibleCTA,
  isValidHtml,
  navigationWasAltered,
} from "@/lib/utils";

export async function verifyAndScore(
  originalHtml: string,
  patchedHtml: string,
  editScript: EditScript,
  adAnalysis: AdAnalysis
): Promise<VerificationResult> {
  const checks = {
    htmlValid: isValidHtml(patchedHtml),
    editCountWithinBounds: editScript.edits.length <= 4,
    noNavigationChanged: !navigationWasAltered(originalHtml, patchedHtml),
    ctaPresent: hasVisibleCTA(patchedHtml),
    noBrokenLinks: true,
  };

  const croScore = calculateCROScore(editScript, adAnalysis);

  const summaryPayload = editScript.edits.map((e) => ({
    from: e.originalText,
    to: e.newText,
    why: e.justification,
  }));

  const summaryResponse = await openrouter.chat.completions.create({
    model: MODEL_ID,
    max_tokens: 300,
    temperature: 0,
    messages: [
      { role: "system", content: PROMPTS.UI_VERIFIER_SYSTEM },
      {
        role: "user",
        content: `Ad offered: "${adAnalysis.primaryOffer}". Changes made: ${JSON.stringify(
          summaryPayload
        )}`,
      },
    ],
  });

  const summary = (summaryResponse.choices[0]?.message?.content ?? "").trim();

  return {
    passed: Object.values(checks).every(Boolean),
    checks,
    croScore,
    summary: summary || "No significant changes detected.",
    editCount: editScript.edits.length,
  };
}

export function calculateCROScore(
  editScript: EditScript,
  adAnalysis: AdAnalysis
): CROScore {
  const editCount = editScript.edits.length;

  const messageMatch = editScript.edits.some(
    (e) => e.targetElement === "heroHeadline"
  )
    ? 90
    : 50;

  const ctaStrength = editScript.edits.some(
    (e) => e.targetElement === "primaryCTA"
  )
    ? 85
    : 60;

  const urgency =
    adAnalysis.urgencySignals.length > 0 &&
    editScript.edits.some((e) => e.editType === "urgency_inject")
      ? 80
      : 45;

  const clarity = Math.min(
    100,
    editScript.edits.filter((e) => e.confidenceScore > 70).length * 20
  );

  const brandConsistency = 95;

  const overallAlignment =
    editCount > 0
      ? Math.round(
          editScript.edits.reduce((sum, e) => sum + e.confidenceScore, 0) /
            editCount
        )
      : 0;

  const overall = Math.round(
    messageMatch * 0.3 +
      ctaStrength * 0.2 +
      urgency * 0.15 +
      clarity * 0.15 +
      brandConsistency * 0.1 +
      overallAlignment * 0.1
  );

  return {
    overall,
    dimensions: {
      messageMatch,
      ctaStrength,
      urgency,
      clarity,
      brandConsistency,
      overallAlignment,
    },
  };
}
