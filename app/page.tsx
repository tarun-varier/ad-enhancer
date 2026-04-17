"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bolt,
  Check,
  Columns2,
  Code,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  RotateCcw,
  Scissors,
  Search,
  ShieldCheck,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import { ScanBadge } from "@/components/ScanBadge";
import { ScoreBreakdown } from "@/components/ScoreBreakdown";
import { PreviewPanel } from "@/components/PreviewPanel";
import type { AdAnalysis, EditScript, VerificationResult } from "@/lib/schemas";

interface ProgressEvent {
  step: number;
  total: number;
  message: string;
  data?: Partial<AdAnalysis>;
}

interface CompleteResult {
  adAnalysis: AdAnalysis;
  editScript: EditScript;
  verification: VerificationResult;
  patchedHtmlBase64: string;
  originalUrl: string;
}

type Phase = "idle" | "running" | "done" | "error";
type AdInputMode = "url" | "upload";
type AdPayload = { adUrl: string } | { adImageDataUrl: string };

const STEP_LABELS = [
  "Analyzing ad creative",
  "Extracting page structure",
  "Generating personalization",
  "Applying patches",
  "Verifying output",
];

const FEATURE_ITEMS: Array<{ icon: LucideIcon; title: string; desc: string }> = [
  {
    icon: Search,
    title: "Vision analysis",
    desc: "Claude reads the ad image and extracts offer, tone, urgency, and CTA.",
  },
  {
    icon: FileText,
    title: "Page extraction",
    desc: "Fetches live HTML, parses semantic sections, handles bot protection.",
  },
  {
    icon: Wand2,
    title: "CRO personalizer",
    desc: "Generates max 4 targeted edits. Every edit must cite the ad analysis.",
  },
  {
    icon: Scissors,
    title: "Edit executor",
    desc: "Applies patches with cheerio. Base URLs injected for asset resolution.",
  },
  {
    icon: ShieldCheck,
    title: "UI verifier",
    desc: "Deterministic checks + AI summary. Produces the CRO confidence score.",
  },
  {
    icon: Columns2,
    title: "Side-by-side diff",
    desc: "Original screenshot vs. patched HTML rendered full-size, right here.",
  },
];

/* ------------------------------------------------------- */

export default function Home() {
  const [phase, setPhase]           = useState<Phase>("idle");
  const [adInputMode, setAdInputMode] = useState<AdInputMode>("url");
  const [adUrl, setAdUrl]           = useState("");
  const [adImageDataUrl, setAdImageDataUrl] = useState("");
  const [adFileName, setAdFileName] = useState("");
  const [adPreviewUrl, setAdPreviewUrl] = useState("");
  const [pageUrl, setPageUrl]       = useState("");
  const [urlError, setUrlError]     = useState<string | null>(null);
  const [events, setEvents]         = useState<ProgressEvent[]>([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [adAnalysis, setAdAnalysis] = useState<AdAnalysis | null>(null);
  const [result, setResult]         = useState<CompleteResult | null>(null);
  const [errorMsg, setErrorMsg]     = useState<string | null>(null);
  const [elapsedMs, setElapsedMs]   = useState(0);
  const startedAt = useRef<number | null>(null);
  const adFileRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (phase !== "running") return;
    const id = setInterval(() => {
      if (startedAt.current) setElapsedMs(Date.now() - startedAt.current);
    }, 100);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const fileToDataUrl = useCallback((file: File) => {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
        } else {
          reject(new Error("Failed to read uploaded image."));
        }
      };
      reader.onerror = () => reject(new Error("Failed to read uploaded image."));
      reader.readAsDataURL(file);
    });
  }, []);

  const handleAdFileChange = useCallback(
    async (file: File | null) => {
      if (!file) {
        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
          objectUrlRef.current = null;
        }
        setAdImageDataUrl("");
        setAdFileName("");
        setAdPreviewUrl("");
        return;
      }

      if (!file.type.startsWith("image/")) {
        setUrlError("Please upload a valid image file.");
        return;
      }

      const dataUrl = await fileToDataUrl(file);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }

      const objectUrl = URL.createObjectURL(file);
      objectUrlRef.current = objectUrl;
      setAdImageDataUrl(dataUrl);
      setAdFileName(file.name);
      setAdPreviewUrl(objectUrl);
      setUrlError(null);
    },
    [fileToDataUrl]
  );

  const runPipeline = useCallback(async (adPayload: AdPayload, pg: string) => {
    setPhase("running");
    setEvents([]);
    setAdAnalysis(null);
    setResult(null);
    setErrorMsg(null);
    setCurrentStep(1);
    startedAt.current = Date.now();
    setElapsedMs(0);

    try {
      const res = await fetch("/api/enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageUrl: pg, ...adPayload }),
      });

      if (!res.ok) {
        const t = await res.text();
        const msg = (() => { try { return JSON.parse(t).error; } catch { return t; } })();
        setErrorMsg(msg || "Request failed");
        setPhase("error");
        return;
      }

      if (!res.body) { setErrorMsg("Empty stream"); setPhase("error"); return; }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });

        let b: number;
        while ((b = buf.indexOf("\n\n")) !== -1) {
          const chunk = buf.slice(0, b);
          buf = buf.slice(b + 2);
          const line = chunk.split("\n").find(l => l.startsWith("data: "));
          if (!line) continue;
          const payload = line.slice(6).trim();
          if (!payload) continue;
          try {
            const p = JSON.parse(payload);
            if (p.event === "progress") {
              setEvents(prev => [...prev, { step: p.step, total: p.total, message: p.message, data: p.data }]);
              setCurrentStep(p.step);
              if (p.data && p.step === 1) setAdAnalysis(p.data as AdAnalysis);
            } else if (p.event === "complete") {
              setResult({
                adAnalysis: p.adAnalysis,
                editScript: p.editScript,
                verification: p.verification,
                patchedHtmlBase64: p.patchedHtmlBase64,
                originalUrl: p.originalUrl,
              });
              setPhase("done");
            } else if (p.event === "error") {
              setErrorMsg(p.message);
              setPhase("error");
            }
          } catch { /* malformed payload - skip */ }
        }
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Unknown error");
      setPhase("error");
    }
  }, []);

  function setInputMode(mode: AdInputMode) {
    setAdInputMode(mode);
    setUrlError(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pageUrl.startsWith("http")) { setUrlError("Page URL must start with http(s)://"); return; }

    if (adInputMode === "url") {
      if (!adUrl.startsWith("http")) { setUrlError("Ad URL must start with http(s)://"); return; }
      setUrlError(null);
      runPipeline({ adUrl }, pageUrl);
      return;
    }

    if (!adImageDataUrl) {
      setUrlError("Upload an image before starting enhancement.");
      return;
    }

    setUrlError(null);
    runPipeline({ adImageDataUrl }, pageUrl);
  }

  function handleDemo() {
    const ad = "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=600";
    const pg = "https://stripe.com";
    setAdInputMode("url");
    setAdUrl(ad);
    setPageUrl(pg);
    setAdImageDataUrl("");
    setAdFileName("");
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setAdPreviewUrl("");
    if (adFileRef.current) {
      adFileRef.current.value = "";
    }
    setUrlError(null);
    runPipeline({ adUrl: ad }, pg);
  }

  const lastMsgPerStep = new Map<number, string>();
  for (const ev of events) lastMsgPerStep.set(ev.step, ev.message);

  const seconds = (elapsedMs / 1000).toFixed(1);
  const runningAdPreviewSrc = adInputMode === "upload" ? adPreviewUrl : adUrl;

  return (
    <div className="app-shell">
      {/* App bar */}
      <header className="app-header">
        <div className="app-logo">
          <div className="app-logo-icon" aria-hidden="true">
            <Bolt size={16} strokeWidth={2.5} />
          </div>
          <div>
            <div className="app-logo-name">AdEnhancer</div>
            <div className="app-logo-tag">CRO pipeline</div>
          </div>
        </div>
        <div className="app-header-spacer" />
        <a
          href="https://github.com"
          target="_blank"
          rel="noopener noreferrer"
          className="btn-ghost"
          style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
        >
          <Code size={14} />
          GitHub
        </a>
        <a href="#" className="btn-ghost">Docs</a>
      </header>

      {/* Workspace */}
      <div className="workspace">

        {/* Sidebar */}
        <aside className="sidebar">
          <div className="sidebar-scroll">

            {/* Brand/heading row */}
            <div className="sidebar-section" style={{ paddingBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <ScanBadge variant={phase === "error" ? "warning" : "default"} showDot={phase === "error"} />
                <div>
                  <div className="display" style={{ fontWeight: 800, fontSize: 18, lineHeight: 1.1 }}>
                    {phase === "idle"   && "Ready to enhance"}
                    {phase === "running" && "Enhancement underway"}
                    {phase === "done"   && "Enhancement complete"}
                    {phase === "error"  && "Action required"}
                  </div>
                  {phase === "running" && (
                    <div className="label-sm" style={{ marginTop: 4, color: "var(--mint-400)" }}>
                      {seconds}s elapsed
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Input form (idle + error) */}
            {(phase === "idle" || phase === "error") && (
              <div className="sidebar-section">
                <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div>
                    <div className="label-sm" style={{ marginBottom: 6 }}>Ad Creative Input</div>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 6,
                        marginBottom: 8,
                        padding: 4,
                        background: "rgba(255,255,255,0.04)",
                        border: "1px solid var(--border)",
                        borderRadius: 10,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setInputMode("url")}
                        style={{
                          border: "none",
                          borderRadius: 8,
                          padding: "8px 10px",
                          cursor: "pointer",
                          fontSize: 12,
                          fontWeight: 700,
                          color: adInputMode === "url" ? "#0b0f16" : "#9aa0b5",
                          background: adInputMode === "url" ? "var(--mint-300)" : "transparent",
                        }}
                      >
                        Image URL
                      </button>
                      <button
                        type="button"
                        onClick={() => setInputMode("upload")}
                        style={{
                          border: "none",
                          borderRadius: 8,
                          padding: "8px 10px",
                          cursor: "pointer",
                          fontSize: 12,
                          fontWeight: 700,
                          color: adInputMode === "upload" ? "#0b0f16" : "#9aa0b5",
                          background: adInputMode === "upload" ? "var(--mint-300)" : "transparent",
                        }}
                      >
                        Upload image
                      </button>
                    </div>

                    {adInputMode === "url" ? (
                      <div className="field">
                        <ImageIcon size={14} style={{ color: "#555570" }} aria-hidden="true" />
                        <input
                          type="url"
                          placeholder="https://.../ad-image.jpg"
                          className="input"
                          value={adUrl}
                          onChange={e => setAdUrl(e.target.value)}
                          required
                        />
                      </div>
                    ) : (
                      <div>
                        <input
                          ref={adFileRef}
                          type="file"
                          accept="image/*"
                          className="input"
                          onChange={async (e) => {
                            const file = e.currentTarget.files?.[0] ?? null;
                            try {
                              await handleAdFileChange(file);
                            } catch (err) {
                              setUrlError(err instanceof Error ? err.message : "Failed to process image upload.");
                            }
                          }}
                        />
                        {adFileName && (
                          <div className="label-sm" style={{ marginTop: 6, color: "#9aa0b5" }}>
                            Selected: {adFileName}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="label-sm" style={{ marginBottom: 6 }}>Landing Page URL</div>
                    <div className="field">
                      <Globe size={14} style={{ color: "#555570" }} aria-hidden="true" />
                      <input
                        type="url" placeholder="https://example.com/landing"
                        className="input" value={pageUrl}
                        onChange={e => setPageUrl(e.target.value)} required
                      />
                    </div>
                  </div>
                  {urlError && <div className="mono" style={{ fontSize: 11, color: "var(--red-400)" }}>{urlError}</div>}
                  {errorMsg && phase === "error" && (
                    <div className="mono" style={{ fontSize: 11, color: "var(--red-400)", padding: "8px 12px", background: "rgba(239,68,68,0.07)", borderRadius: 8, border: "1px solid rgba(239,68,68,0.25)" }}>
                      {errorMsg}
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 8 }}>
                    <button type="submit" className="btn-primary" style={{ flex: 1 }}>
                      Start enhancement
                    </button>
                    <button type="button" className="btn-dark" onClick={handleDemo}>
                      Demo
                    </button>
                  </div>
                </form>

                {/* Guidelines */}
                <ul style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 8 }}>
                  {[
                    "5-agent pipeline - from vision analysis to CRO scoring.",
                    "Only rewrites headline, subheadline, and CTA.",
                    "Every edit cited from ad analysis JSON.",
                  ].map((text, i) => (
                    <li key={i} style={{ display: "flex", gap: 8, fontSize: 12, color: "#8888aa" }}>
                      <span className="tick" aria-hidden="true">
                        <Check size={12} strokeWidth={3} />
                      </span>
                      <span>{text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Pipeline steps (running) */}
            {(phase === "running" || phase === "done") && (
              <div className="sidebar-section">
                <div className="label-sm" style={{ marginBottom: 12 }}>Pipeline</div>
                {STEP_LABELS.map((label, idx) => {
                  const step = idx + 1;
                  const status =
                    step < currentStep   ? "done" :
                    step === currentStep ? "active" :
                    "pending";
                  const msg = lastMsgPerStep.get(step) ?? label;
                  return (
                    <div key={step} className="step-row">
                      <span className={`step-num step-num--${status}`}>
                        {status === "done" ? <Check size={12} strokeWidth={3} /> : step}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, color: status === "pending" ? "#555570" : "#f0f0f8", lineHeight: 1.4 }}>
                          {msg}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {phase === "running" && runningAdPreviewSrc && (
              <div className="sidebar-section rise stagger-1">
                <div className="label-sm" style={{ marginBottom: 8 }}>Ad creative preview</div>
                <div
                  style={{
                    borderRadius: 10,
                    border: "1px solid var(--border)",
                    overflow: "hidden",
                    background: "rgba(255,255,255,0.02)",
                  }}
                >
                  <img
                    src={runningAdPreviewSrc}
                    alt="Ad creative preview"
                    style={{ width: "100%", height: 160, objectFit: "cover", display: "block" }}
                    onError={(e) => {
                      const img = e.currentTarget;
                      img.style.display = "none";
                      const parent = img.parentElement;
                      if (parent) {
                        parent.innerHTML =
                          '<div style="padding:12px;font-size:12px;color:#8888aa">Could not load ad preview image.</div>';
                      }
                    }}
                  />
                </div>
                <div className="label-sm" style={{ marginTop: 8, color: "#9aa0b5" }}>
                  Analyzing this creative...
                </div>
              </div>
            )}

            {/* Ad signal chips (once step 1 done) */}
            {adAnalysis && (
              <div className="sidebar-section rise stagger-1">
                <div className="label-sm" style={{ marginBottom: 10 }}>Ad signal</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {[
                    { label: "Offer",    value: adAnalysis.primaryOffer },
                    { label: "CTA",      value: adAnalysis.ctaText },
                    { label: "Tone",     value: adAnalysis.emotionalTone },
                    { label: "Audience", value: adAnalysis.targetAudience },
                  ].map(({ label, value }) => (
                    <div key={label} style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                      <span className="label-sm" style={{ width: 56, flexShrink: 0 }}>{label}</span>
                      <span style={{ fontSize: 12, color: "#f0f0f8", fontFamily: "var(--font-mono)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Score + edits (done) */}
            {result && (
              <>
                {/* Score */}
                <div className="sidebar-section rise stagger-2">
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14 }}>
                    <div className="label-sm">CRO Score</div>
                    <div className="display" style={{ fontWeight: 900, fontSize: 32, lineHeight: 1, color: "var(--mint-300)" }}>
                      {result.verification.croScore.overall}
                      <span style={{ fontSize: 14, color: "#555570", fontWeight: 700 }}>/100</span>
                    </div>
                  </div>
                  <ScoreBreakdown score={result.verification.croScore} />
                </div>

                {/* Edits */}
                <div className="sidebar-section rise stagger-3">
                  <div className="label-sm" style={{ marginBottom: 12 }}>
                    {result.editScript.edits.length} edit{result.editScript.edits.length !== 1 ? "s" : ""} applied
                  </div>
                  {result.editScript.edits.length === 0 ? (
                    <div style={{ fontSize: 12, color: "#8888aa" }}>Page already well-matched to the ad.</div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {result.editScript.edits.map((edit, i) => (
                        <div key={edit.editId} className="rise" style={{
                          animationDelay: `${i * 60}ms`,
                          padding: "10px 12px",
                          background: "rgba(255,255,255,0.025)",
                          border: "1px solid var(--border)",
                          borderRadius: 10,
                        }}>
                          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                            <span className="label-sm" style={{ color: "var(--mint-300)" }}>
                              {edit.targetElement}
                            </span>
                            <span className="mono" style={{ fontSize: 10, color: "#555570" }}>
                              {edit.confidenceScore}%
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: "#8888aa", fontFamily: "var(--font-mono)", textDecoration: "line-through", marginBottom: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {edit.originalText || "-"}
                          </div>
                          <div style={{ fontSize: 12, color: "var(--mint-300)", fontFamily: "var(--font-mono)", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {edit.newText}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Summary */}
                <div className="sidebar-section rise stagger-4">
                  <div className="label-sm" style={{ marginBottom: 8 }}>AI summary</div>
                  <p style={{ fontSize: 13, color: "#8888aa", lineHeight: 1.6, margin: 0 }}>
                    {result.verification.summary}
                  </p>
                </div>

                {/* Downloads */}
                <div className="sidebar-section">
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <button
                      className="btn-primary"
                      style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 }}
                      onClick={() => {
                        const patchedHtml = atob(result.patchedHtmlBase64);
                        const blob = new Blob([patchedHtml], { type: "text/html" });
                        window.open(URL.createObjectURL(blob), "_blank", "noopener,noreferrer");
                      }}
                    >
                      <ExternalLink size={14} />
                      Open enhanced page
                    </button>
                    <button
                      className="btn-dark"
                      style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 }}
                      onClick={() => {
                        const payload = { adAnalysis: result.adAnalysis, editScript: result.editScript, verification: result.verification, originalUrl: result.originalUrl };
                        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
                        const a = document.createElement("a");
                        a.href = URL.createObjectURL(blob);
                        a.download = "adenhancer-patch.json";
                        a.click();
                      }}
                    >
                      <Download size={14} />
                      Download JSON patch
                    </button>
                    <button
                      className="btn-dark"
                      style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 }}
                      onClick={() => { setPhase("idle"); setResult(null); setAdAnalysis(null); setEvents([]); }}
                    >
                      <RotateCcw size={14} />
                      New enhancement
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Main panel */}
        <main className="main-panel">

          {/* IDLE - empty state */}
          {phase === "idle" && (
            <div className="empty-state">
              <div className="empty-headline">
                Turn your ad&apos;s promise into<br />
                <span style={{ color: "var(--mint-300)" }}>your page&apos;s reality.</span>
              </div>
              <p className="empty-sub">
                Paste an ad creative and a landing page URL. The pipeline rewrites
                your headline, CTA, and hero copy, then grades it against six CRO dimensions.
              </p>
              <div className="feature-grid">
                {FEATURE_ITEMS.map(({ icon: Icon, title, desc }) => (
                  <div key={title} className="feature-cell">
                    <div className="feature-icon" aria-hidden="true">
                      <Icon size={20} strokeWidth={2.1} />
                    </div>
                    <div className="feature-title">{title}</div>
                    <div className="feature-desc">{desc}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* RUNNING - animated scan */}
          {phase === "running" && (
            <div className="running-panel">
              <div className="running-scan">
                <div className="running-scan-sweep" />
                <div className="running-scan-corners" style={{ position: "relative", width: 60, height: 60 }}>
                  <span /><span /><span /><span />
                </div>
              </div>
              <div style={{ textAlign: "center", position: "relative", zIndex: 1 }}>
                <div className="display" style={{ fontWeight: 800, fontSize: 28 }}>
                  Analyzing and enhancing...
                </div>
                <div className="label-sm" style={{ marginTop: 8, color: "var(--mint-400)" }}>
                  Step {Math.min(currentStep, 5)} of 5 - {seconds}s
                </div>
                <div style={{ fontSize: 13, color: "#8888aa", marginTop: 8, maxWidth: 360 }}>
                  {lastMsgPerStep.get(currentStep) ?? STEP_LABELS[(currentStep - 1)] ?? "Processing..."}
                </div>
              </div>
            </div>
          )}

          {/* ERROR state in main */}
          {phase === "error" && (
            <div className="empty-state">
              <div className="empty-headline">
                <span style={{ color: "var(--amber-400)" }}>Something went wrong.</span>
              </div>
              <p className="empty-sub">{errorMsg}</p>
              <button
                className="btn-dark"
                style={{ marginTop: 24, display: "inline-flex", alignItems: "center", gap: 8 }}
                onClick={() => setPhase("idle")}
              >
                <RotateCcw size={14} />
                Try again
              </button>
            </div>
          )}

          {/* DONE - full-height side-by-side preview */}
          {phase === "done" && result && (
            <PreviewPanel
              patchedHtmlBase64={result.patchedHtmlBase64}
              originalUrl={result.originalUrl}
            />
          )}

        </main>
      </div>
    </div>
  );
}
