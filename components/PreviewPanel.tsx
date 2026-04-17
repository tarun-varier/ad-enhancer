"use client";

import { useMemo, useState } from "react";
import { ExternalLink, ImageOff } from "lucide-react";

interface PreviewPanelProps {
  patchedHtmlBase64: string;
  originalUrl: string;
}

export function PreviewPanel({ patchedHtmlBase64, originalUrl }: PreviewPanelProps) {
  const [originalScreenshotFailed, setOriginalScreenshotFailed] = useState(false);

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
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <ExternalLink size={14} />
            Open
          </a>
        </div>
        <div className="preview-pane-body">
          {originalScreenshotFailed ? (
            <div className="preview-empty">
              <ImageOff size={28} style={{ marginBottom: 12, color: "#8888aa" }} />
              <div className="label-sm" style={{ marginBottom: 8 }}>Screenshot blocked</div>
              <a
                href={originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--mint-300)", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <ExternalLink size={14} />
                Open original
              </a>
            </div>
          ) : (
            <img
              src={screenshotUrl}
              alt="Original page screenshot"
              className="preview-screenshot"
              loading="lazy"
              onError={() => setOriginalScreenshotFailed(true)}
            />
          )}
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
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            onClick={() => {
              const blob = new Blob([patchedHtml], { type: "text/html" });
              const url = URL.createObjectURL(blob);
              window.open(url, "_blank", "noopener,noreferrer");
            }}
          >
            <ExternalLink size={14} />
            Open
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
