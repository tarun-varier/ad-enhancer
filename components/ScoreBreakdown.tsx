"use client";

import type { CROScore } from "@/lib/schemas";

interface ScoreBreakdownProps {
  score: CROScore;
}

const LABELS: Record<keyof CROScore["dimensions"], string> = {
  messageMatch:      "Message Match",
  ctaStrength:       "CTA Strength",
  urgency:           "Urgency",
  clarity:           "Clarity",
  brandConsistency:  "Brand Consistency",
  overallAlignment:  "Alignment",
};

const TOOLTIPS: Record<keyof CROScore["dimensions"], string> = {
  messageMatch:     "How well the page headline matches the ad's promise.",
  ctaStrength:      "Whether the CTA mirrors the ad's call-to-action.",
  urgency:          "Whether urgency signals from the ad are on the page.",
  clarity:          "Average confidence across individual edits.",
  brandConsistency: "We never touch brand colors, fonts, or layout.",
  overallAlignment: "Average edit confidence score.",
};

export function ScoreBreakdown({ score }: ScoreBreakdownProps) {
  const entries = Object.entries(score.dimensions) as [keyof CROScore["dimensions"], number][];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {entries.map(([key, value], i) => (
        <div
          key={key}
          className="rise"
          style={{ animationDelay: `${i * 50}ms` }}
          title={TOOLTIPS[key]}
        >
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
            <span className="label-sm">{LABELS[key]}</span>
            <span className="mono" style={{ fontSize: 11, color: "#f0f0f8" }}>{value}</span>
          </div>
          <div className="score-bar">
            <div className="score-bar-fill" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
