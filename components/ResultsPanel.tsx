"use client";

import { useMemo, useState } from "react";
import type {
  AdAnalysis,
  EditScript,
  VerificationResult,
} from "@/lib/schemas";
import { ScanBadge } from "./ScanBadge";
import { ScoreBreakdown } from "./ScoreBreakdown";

export interface CompleteResult {
  adAnalysis: AdAnalysis;
  editScript: EditScript;
  verification: VerificationResult;
  patchedHtmlBase64: string;
  originalUrl: string;
}

interface ResultsPanelProps {
  result: CompleteResult;
}

export function ResultsPanel({ result }: ResultsPanelProps) {
  const { adAnalysis, editScript, verification, patchedHtmlBase64, originalUrl } =
    result;

  const corsHeavyDomains = ["basecamp.com", "notion.so", "figma.com", "linear.app"];
  const isCorsHeavy = corsHeavyDomains.some((domain) => {
    try {
      return new URL(originalUrl).hostname.includes(domain);
    } catch {
      return originalUrl.includes(domain);
    }
  });

  const patchedHtml = useMemo(() => {
    if (typeof window === "undefined") return "";
    try {
      return atob(patchedHtmlBase64);
    } catch {
      return "";
    }
  }, [patchedHtmlBase64]);

  const [showPreview, setShowPreview] = useState(true);

  function downloadJsonPatch() {
    const payload = {
      adAnalysis,
      editScript,
      verification,
      originalUrl,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "adenhancer-patch.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function openEnhancedPreview() {
    const blob = new Blob([patchedHtml], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const score = verification.croScore.overall;
  const failed = !verification.passed;

  return (
    <div className="space-y-6 rise">
      <div className="card-outer p-6 md:p-8">
        <div className="flex items-start justify-between mb-6">
          <button className="btn-ghost" type="button" aria-label="Back">
            ‹
          </button>
          <span className="btn-ghost">
            <span className={failed ? "text-amber-400" : "text-mint-300"}>
              ●
            </span>{" "}
            {failed ? "Action required" : "Enhancement complete"}
          </span>
        </div>

        <div className="flex flex-col items-center text-center mb-8">
          <ScanBadge variant={failed ? "warning" : "default"} showDot={failed} />
          <h2 className="display font-extrabold text-3xl md:text-5xl leading-[1.05] mt-6 max-w-xl">
            {failed ? (
              <>
                Enhancement needs<br />
                <span className="text-amber-400">a second look.</span>
              </>
            ) : (
              <>
                Your page now matches<br />
                <span className="text-mint-300">the ad&apos;s promise.</span>
              </>
            )}
          </h2>
          <p className="mt-3 text-[#8888aa] text-sm max-w-md">
            {verification.summary}
          </p>
        </div>

        <div className="card-inner p-5 md:p-8">
          <div className="grid md:grid-cols-[auto_1fr] gap-8 items-start">
            <div className="text-center md:text-left md:w-56">
              <div className="label-sm">CRO Confidence</div>
              <div className="display font-extrabold text-7xl leading-none mt-2 text-mint-300">
                {score}
                <span className="text-[#555570] text-2xl font-bold">/100</span>
              </div>
              <div className="score-bar mt-4" style={{ "--fill": `${score}%` } as React.CSSProperties}>
                <div
                  className="score-bar-fill"
                  style={{ width: `${score}%` }}
                />
              </div>
              <div className="mt-4 text-xs text-[#8888aa]">
                {verification.editCount} targeted change
                {verification.editCount === 1 ? "" : "s"} ·{" "}
                {verification.passed ? "All checks passed" : "Some checks skipped"}
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <ScoreBreakdown score={verification.croScore} />
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-white/5">
            <div className="label-sm mb-2">Strategy</div>
            <p className="text-sm text-[#f0f0f8] leading-relaxed">
              {editScript.overallStrategy}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 mt-6 justify-center">
          <button className="btn-primary" onClick={openEnhancedPreview}>
            🌐 Preview Enhanced
          </button>
          <button className="btn-dark" onClick={downloadJsonPatch}>
            ⬇ Download JSON Patch
          </button>
          <button
            className="btn-dark"
            onClick={() => setShowPreview(!showPreview)}
          >
            {showPreview ? "Hide preview" : "Show side-by-side"}
          </button>
        </div>
      </div>

      <div className="card-outer p-6 md:p-8">
        <div className="flex items-baseline justify-between mb-5">
          <div className="flex items-center gap-3">
            <span className="avatar">Δ</span>
            <h3 className="display font-bold text-xl">Changes made</h3>
          </div>
          <span className="label-sm">
            {editScript.edits.length} edit
            {editScript.edits.length === 1 ? "" : "s"}
          </span>
        </div>

        {editScript.edits.length === 0 ? (
          <div className="bubble">
            <span className="text-[#8888aa]">
              Page already well-matched to your ad. No edits needed.
            </span>
          </div>
        ) : (
          <ul className="space-y-3">
            {editScript.edits.map((edit, i) => (
              <li
                key={edit.editId}
                className="card-inner p-4 md:p-5 rise"
                style={{
                  animationDelay: `${i * 80}ms`,
                  borderColor: "rgba(255,255,255,0.06)",
                  boxShadow: "none",
                }}
              >
                <div className="flex justify-between items-start gap-4 mb-3">
                  <span className="label-sm text-mint-300">
                    {edit.targetElement} · {edit.editType}
                  </span>
                  <span className="mono text-xs px-2 py-1 rounded-md bg-white/5 text-[#f0f0f8]">
                    {edit.confidenceScore}%
                  </span>
                </div>
                <div className="space-y-1.5 text-sm">
                  <div className="flex gap-2">
                    <span className="text-[#555570] mono text-xs uppercase w-10 mt-0.5">
                      from
                    </span>
                    <span className="mono text-[#8888aa] line-through">
                      {edit.originalText || "—"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-[#555570] mono text-xs uppercase w-10 mt-0.5">
                      to
                    </span>
                    <span className="mono text-mint-300 font-bold">
                      {edit.newText}
                    </span>
                  </div>
                  <div className="pt-3 border-t border-white/5 mt-3">
                    <div className="flex gap-2 items-start">
                      <span className="tick text-[10px]">✓</span>
                      <span className="text-xs text-[#8888aa]">
                        {edit.justification}
                      </span>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {showPreview && (
        <div className="card-outer p-5 md:p-6 rise">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <span className="avatar">◨</span>
              <h3 className="display font-bold text-xl">Side-by-side preview</h3>
            </div>
            <span className="label-sm">Original → Enhanced</span>
          </div>
          {isCorsHeavy && (
            <div className="mb-4 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
              ⚠ This site uses strict runtime asset policies. Preview quality may vary, but the generated JSON patch remains valid for implementation.
            </div>
          )}
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <div className="label-sm mb-2">Original</div>
              {/* Microlink screenshot — works even on bot-protected pages */}
              <OriginalPreview url={originalUrl} />
            </div>
            <div>
              <div className="label-sm mb-2 text-mint-300">Enhanced</div>
              <iframe
                srcDoc={patchedHtml}
                className="w-full h-[560px] rounded-xl bg-white"
                style={{
                  border: "1.5px solid rgba(16, 216, 138, 0.4)",
                  boxShadow: "0 0 40px -10px rgba(16, 216, 138, 0.35)",
                }}
                sandbox="allow-same-origin"
                title="Enhanced landing page"
              />
            </div>
          </div>
          <p className="text-xs text-[#555570] mt-4 mono">
            Original shown as screenshot via Microlink (bypasses X-Frame-Options). Enhanced preview uses patched HTML with resolved asset paths.
          </p>
        </div>
      )}
    </div>
  );
}

function OriginalPreview({ url }: { url: string }) {
  const screenshotUrl = `https://api.microlink.io/?url=${encodeURIComponent(
    url
  )}&screenshot=true&meta=false&embed=screenshot.url`;

  return (
    <div className="relative w-full h-[560px] rounded-xl overflow-hidden border border-white/6 bg-[#0b0c12]">
      <img
        src={screenshotUrl}
        alt="Original page screenshot"
        className="w-full h-full object-cover object-top"
        loading="lazy"
        onError={(e) => {
          const el = e.currentTarget as HTMLImageElement;
          el.style.display = "none";
          const parent = el.parentElement!;
          parent.innerHTML = `
            <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;">
              <span style="font-size:32px;">🔒</span>
              <div style="font-family:monospace;font-size:11px;text-transform:uppercase;letter-spacing:0.15em;color:#555570;">Screenshot unavailable</div>
              <div style="font-size:13px;color:#8888aa;max-width:240px;line-height:1.5;">
                This site blocks screenshots. <a href="${url}" target="_blank" rel="noopener noreferrer" style="color:#3aeba2;">Open original ↗</a>
              </div>
            </div>
          `;
        }}
      />
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-3 right-3 btn-ghost text-xs"
      >
        Open ↗
      </a>
    </div>
  );
}
