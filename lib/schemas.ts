import { z } from "zod";

export const AdAnalysisSchema = z.object({
  primaryOffer: z.string(),
  urgencySignals: z.array(z.string()),
  emotionalTone: z.enum([
    "excitement",
    "trust",
    "urgency",
    "aspiration",
    "fear",
    "curiosity",
  ]),
  ctaText: z.string(),
  keyVisualElements: z.array(z.string()),
  brandColors: z.array(z.string()),
  targetAudience: z.string(),
  headline: z.string(),
  subheadline: z.string().optional(),
  valueProposition: z.string(),
});

export type AdAnalysis = z.infer<typeof AdAnalysisSchema>;

export const PageStructureSchema = z.object({
  heroHeadline: z.object({
    text: z.string(),
    selector: z.string(),
    type: z.literal("headline"),
  }),
  heroSubheadline: z
    .object({
      text: z.string(),
      selector: z.string(),
      type: z.literal("subheadline"),
    })
    .optional(),
  primaryCTA: z.object({
    text: z.string(),
    selector: z.string(),
    type: z.literal("cta"),
  }),
  pageTitle: z.string(),
  hasUrgencyElement: z.boolean(),
  hasSocialProof: z.boolean(),
  estimatedAboveFoldSections: z.array(z.string()),
  rawHtml: z.string(),
});

export type PageStructure = z.infer<typeof PageStructureSchema>;

export const EditScriptSchema = z.object({
  edits: z.array(
    z.object({
      editId: z.string(),
      targetSelector: z.string(),
      targetElement: z.enum([
        "heroHeadline",
        "heroSubheadline",
        "primaryCTA",
        "urgencyBadge",
      ]),
      originalText: z.string(),
      newText: z.string(),
      justification: z.string(),
      confidenceScore: z.number().min(0).max(100),
      editType: z.enum(["text_replace", "cta_update", "urgency_inject"]),
    })
  ),
  croImprovements: z.array(
    z.object({
      type: z.enum([
        "message_match",
        "urgency",
        "clarity",
        "cta_strength",
        "social_proof",
        "value_prop",
      ]),
      description: z.string(),
      applied: z.boolean(),
    })
  ),
  overallStrategy: z.string(),
});

export type EditScript = z.infer<typeof EditScriptSchema>;

export const CROScoreSchema = z.object({
  overall: z.number(),
  dimensions: z.object({
    messageMatch: z.number(),
    ctaStrength: z.number(),
    urgency: z.number(),
    clarity: z.number(),
    brandConsistency: z.number(),
    overallAlignment: z.number(),
  }),
});

export type CROScore = z.infer<typeof CROScoreSchema>;

export const VerificationResultSchema = z.object({
  passed: z.boolean(),
  checks: z.object({
    htmlValid: z.boolean(),
    editCountWithinBounds: z.boolean(),
    noNavigationChanged: z.boolean(),
    ctaPresent: z.boolean(),
    noBrokenLinks: z.boolean(),
  }),
  croScore: CROScoreSchema,
  summary: z.string(),
  editCount: z.number(),
});

export type VerificationResult = z.infer<typeof VerificationResultSchema>;
