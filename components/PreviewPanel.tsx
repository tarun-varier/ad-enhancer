"use client";

import { useMemo } from "react";

interface PreviewPanelProps {
  patchedHtmlBase64: string;
  originalUrl: string;
}

export function PreviewPanel({ patchedHtmlBase64, originalUrl }: PreviewPanelProps) {
  const patchedHtml = useMemo(() => {
    if (typeof window === "undefined") return "";
    try {
      return atob(patchedHtmlBase64);
    } catch {
      return "";
    }
  }, [patchedHtmlBase64]);

  const screenshotUrl = `https://api.microlink.io/?url=${encodeURIComponent(
    originalUrl
  )}&screenshot=true&meta=false&embed=screenshot.url`;

  return (
    <div className="preview-split">
      {/* Original */}
      <div className="preview-pane">
        <div className="preview-pane-header">
          <span className="preview-pane-label">Original</span>
          <a
            href={originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="preview-pane-action"
          >
            Open ↗
          </a>
        </div>
        <div className="preview-pane-body">
          <img
            src={screenshotUrl}
            alt="Original page screenshot"
            className="preview-screenshot"
            loading="lazy"
            onError={(e) => {
              const el = e.currentTarget as HTMLImageElement;
              el.style.display = "none";
              const parent = el.parentElement!;
              parent.innerHTML = `<div class="preview-empty">
                <span style="font-size:28px;margin-bottom:12px;">🔒</span>
                <div class="label-sm" style="margin-bottom:8px">Screenshot blocked</div>
                <a href="${originalUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--mint-300);font-size:13px;">Open original ↗</a>
              </div>`;
            }}
          />
        </div>
      </div>

      {/* Divider */}
      <div className="preview-divider" />

      {/* Enhanced */}
      <div className="preview-pane">
        <div className="preview-pane-header preview-pane-header--enhanced">
          <span className="preview-pane-label" style={{ color: "var(--mint-300)" }}>Enhanced</span>
          <button
            className="preview-pane-action"
            onClick={() => {
              const blob = new Blob([patchedHtml], { type: "text/html" });
              const url = URL.createObjectURL(blob);
              window.open(url, "_blank", "noopener,noreferrer");
            }}
          >
            Open ↗
          </button>
        </div>
        <div className="preview-pane-body">
          <iframe
            srcDoc={patchedHtml}
            className="preview-iframe"
            sandbox="allow-same-origin"
            title="Enhanced landing page"
          />
        </div>
      </div>
    </div>
  );
}
