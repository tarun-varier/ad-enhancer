import { openrouter, MODEL_ID } from "@/lib/llm";
import { PROMPTS } from "@/lib/prompts";
import {
  EditScriptSchema,
  type AdAnalysis,
  type EditScript,
  type PageStructure,
} from "@/lib/schemas";
import { safeJsonParse } from "@/lib/utils";

export async function generateEditScript(
  adAnalysis: AdAnalysis,
  pageStructure: PageStructure
): Promise<EditScript> {
  const pageForPrompt = { ...pageStructure, rawHtml: "[omitted]" };

  const userMessage = `AD ANALYSIS:
${JSON.stringify(adAnalysis, null, 2)}

PAGE STRUCTURE:
${JSON.stringify(pageForPrompt, null, 2)}

Generate the minimum viable edit script to align this landing page with the ad's offer.
Rules:
- ONLY edit: heroHeadline, heroSubheadline, primaryCTA (never navigation, footer, or brand elements)
- Every edit must cite its justification from the ad analysis JSON
- Maximum 4 edits total
- Never change brand colors, fonts, or layout structure
- Return ONLY valid JSON matching EditScript schema`;

  const response = await openrouter.chat.completions.create({
    model: MODEL_ID,
    max_tokens: 1000,
    temperature: 0,
    messages: [
      { role: "system", content: PROMPTS.CRO_PERSONALIZER_SYSTEM },
      { role: "user", content: userMessage },
    ],
  });

  const text = response.choices[0]?.message?.content ?? "";

  try {
    return EditScriptSchema.parse(safeJsonParse(text));
  } catch (err) {
    const retry = await openrouter.chat.completions.create({
      model: MODEL_ID,
      max_tokens: 1000,
      temperature: 0,
      messages: [
        { role: "system", content: PROMPTS.CRO_PERSONALIZER_SYSTEM },
        {
          role: "user",
          content: `Your previous response failed JSON/schema validation. Error: ${
            err instanceof Error ? err.message : String(err)
          }

Return ONLY valid JSON matching the EditScript schema. No markdown. No preamble.

AD ANALYSIS:
${JSON.stringify(adAnalysis, null, 2)}

PAGE STRUCTURE:
${JSON.stringify(pageForPrompt, null, 2)}`,
        },
      ],
    });
    const retryText = retry.choices[0]?.message?.content ?? "";
    return EditScriptSchema.parse(safeJsonParse(retryText));
  }
}
