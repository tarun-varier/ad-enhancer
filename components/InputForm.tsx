"use client";

import { useState } from "react";
import { ScanBadge } from "./ScanBadge";

export const DEMO_DATA = {
  adUrl:
    "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=600",
  pageUrl: "https://stripe.com",
};

interface InputFormProps {
  onSubmit: (adUrl: string, pageUrl: string) => void;
  loading: boolean;
}

export function InputForm({ onSubmit, loading }: InputFormProps) {
  const [adUrl, setAdUrl] = useState("");
  const [pageUrl, setPageUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  function validate(): string | null {
    if (!adUrl.startsWith("https://") && !adUrl.startsWith("http://")) {
      return "Ad URL must start with http:// or https://";
    }
    if (!pageUrl.startsWith("https://") && !pageUrl.startsWith("http://")) {
      return "Landing page URL must start with http:// or https://";
    }
    return null;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const err = validate();
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    onSubmit(adUrl, pageUrl);
  }

  function handleDemo() {
    setAdUrl(DEMO_DATA.adUrl);
    setPageUrl(DEMO_DATA.pageUrl);
    setError(null);
    onSubmit(DEMO_DATA.adUrl, DEMO_DATA.pageUrl);
  }

  return (
    <div className="card-outer p-6 md:p-8">
      <div className="flex items-start justify-between mb-8">
        <button className="btn-ghost" type="button" aria-label="Back">
          ‹
        </button>
        <button className="btn-ghost" type="button">
          <span>↗</span> Show full version
        </button>
      </div>

      <div className="flex flex-col items-center text-center mb-8">
        <ScanBadge />
        <h1 className="display font-extrabold text-3xl md:text-5xl leading-[1.05] mt-6 max-w-xl">
          Ready to enhance<br />your landing page?
        </h1>
        <p className="mt-4 text-[#8888aa] text-sm md:text-base max-w-md">
          Paste your ad and page URLs. I&apos;ll rewrite the headline, CTA, and
          hero copy to match exactly what your ad promised — in under 40 seconds.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="card-inner attention p-5 md:p-6 space-y-4"
      >
        <div className="flex items-center gap-3 mb-1">
          <div className="w-5 h-5 rounded-md bg-mint-400/15 border border-mint-400/30 grid place-items-center text-mint-300 text-[10px] font-black">
            ⚡
          </div>
          <h3 className="display font-bold text-lg">New enhancement</h3>
        </div>

        <div className="space-y-2">
          <div className="label-sm">Ad Creative URL</div>
          <div className="field">
            <span className="text-[#555570]">🖼</span>
            <input
              type="url"
              placeholder="https://example.com/ad-image.jpg"
              className="input"
              value={adUrl}
              onChange={(e) => setAdUrl(e.target.value)}
              disabled={loading}
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="label-sm">Landing Page URL</div>
          <div className="field">
            <span className="text-[#555570]">🌐</span>
            <input
              type="url"
              placeholder="https://example.com/landing"
              className="input"
              value={pageUrl}
              onChange={(e) => setPageUrl(e.target.value)}
              disabled={loading}
              required
            />
          </div>
        </div>

        {error && (
          <div className="text-[var(--red-400)] text-xs mono">{error}</div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button type="submit" className="btn-primary flex-1" disabled={loading}>
            {loading ? "Enhancing…" : "Start enhancement"}
          </button>
          <button
            type="button"
            className="btn-dark"
            onClick={handleDemo}
            disabled={loading}
          >
            Try demo →
          </button>
        </div>
      </form>

      <div className="mt-8 px-1">
        <div className="text-sm text-[#8888aa] text-center mb-4">
          What I&apos;ll do with your links:
        </div>
        <ul className="space-y-2.5 text-sm">
          <li className="flex gap-3">
            <span className="tick">✓</span>
            <span>
              Run a 5-agent pipeline — from vision analysis to CRO scoring.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="tick">✓</span>
            <span>
              Only rewrite headline, subheadline, and CTA — never navigation or
              brand elements.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="tick">✓</span>
            <span>
              Cite every edit with a justification from the ad analysis.
            </span>
          </li>
        </ul>
        <p className="text-xs text-[#555570] mt-5 text-center mono">
          Need the schema?{" "}
          <a
            href="https://github.com"
            className="text-mint-300 hover:text-mint-200"
          >
            View the spec ↗
          </a>
        </p>
      </div>
    </div>
  );
}
