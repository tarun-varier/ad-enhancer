"use client";

import type { AdAnalysis } from "@/lib/schemas";
import { ScanBadge } from "./ScanBadge";

export interface ProgressEvent {
  step: number;
  total: number;
  message: string;
  data?: Partial<AdAnalysis>;
}

interface ProgressStreamProps {
  currentStep: number;
  events: ProgressEvent[];
  elapsedMs: number;
  adAnalysis: AdAnalysis | null;
  error: string | null;
}

const STEP_LABELS = [
  "Analyzing ad creative",
  "Extracting page structure",
  "Generating personalization strategy",
  "Applying surgical patches",
  "Verifying output quality",
];

export function ProgressStream({
  currentStep,
  events,
  elapsedMs,
  adAnalysis,
  error,
}: ProgressStreamProps) {
  const seconds = (elapsedMs / 1000).toFixed(1);
  const lastMessagePerStep = new Map<number, string>();
  for (const ev of events) {
    lastMessagePerStep.set(ev.step, ev.message);
  }

  return (
    <div className="card-outer p-6 md:p-8">
      <div className="flex items-start justify-between mb-6">
        <button className="btn-ghost" type="button" aria-label="Back">
          ‹
        </button>
        <span className="btn-ghost">
          <span className="text-mint-300">●</span> Live · {seconds}s
        </span>
      </div>

      <div className="flex flex-col items-center text-center mb-8">
        <ScanBadge />
        <h2 className="display font-extrabold text-3xl md:text-4xl leading-tight mt-6 max-w-md">
          Your enhancement<br />
          <span className="text-mint-300">is underway</span>
        </h2>
        <p className="mt-3 text-[#8888aa] text-sm max-w-md">
          Follow the progress as I analyze the ad and personalize your page.
        </p>
      </div>

      <div className="card-inner p-5 md:p-6 space-y-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-mint-400 ring-active" />
            <span className="display font-bold text-sm">
              Pipeline in Progress
            </span>
          </div>
          <span className="label-sm">
            {Math.min(currentStep, 5)} / 5
          </span>
        </div>

        <ol className="space-y-2">
          {STEP_LABELS.map((label, idx) => {
            const step = idx + 1;
            const status =
              error && step === currentStep
                ? "error"
                : step < currentStep
                ? "done"
                : step === currentStep
                ? "active"
                : "pending";
            const lastMsg = lastMessagePerStep.get(step);

            return (
              <li
                key={step}
                className={`flex items-center gap-3 py-2 px-3 rounded-lg transition-colors ${
                  status === "active"
                    ? "bg-mint-400/5 border border-mint-400/20"
                    : "border border-transparent"
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-lg grid place-items-center text-xs font-black flex-shrink-0 ${
                    status === "done"
                      ? "bg-mint-400 text-ink-950 pop-in"
                      : status === "active"
                      ? "bg-mint-400/15 border border-mint-400/40 text-mint-300 ring-active"
                      : status === "error"
                      ? "bg-red-500/15 border border-red-500/40 text-red-400"
                      : "bg-white/5 border border-white/10 text-[#555570]"
                  }`}
                >
                  {status === "done"
                    ? "✓"
                    : status === "error"
                    ? "✕"
                    : step}
                </span>
                <div className="flex-1 min-w-0">
                  <div
                    className={`text-sm ${
                      status === "pending"
                        ? "text-[#555570]"
                        : "text-[#f0f0f8]"
                    }`}
                  >
                    {lastMsg ?? label}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {adAnalysis && (
        <div className="mt-6 rise">
          <div className="label-sm mb-3 text-center">Ad signal detected</div>
          <div className="grid md:grid-cols-3 gap-2">
            <SignalChip label="Offer" value={adAnalysis.primaryOffer} />
            <SignalChip label="CTA" value={adAnalysis.ctaText} accent />
            <SignalChip
              label="Tone"
              value={adAnalysis.emotionalTone}
            />
          </div>
        </div>
      )}

      {error ? (
        <div className="mt-6 flex items-start gap-3 rise">
          <div className="avatar">AI</div>
          <div className="bubble error mono text-xs">{error}</div>
        </div>
      ) : (
        <div className="mt-6 flex items-start gap-3 rise">
          <div className="avatar">AI</div>
          <div className="bubble">
            <span className="text-mint-300">
              I&apos;m updating the status of the process…
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function SignalChip({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-xl px-3 py-2 border pop-in ${
        accent
          ? "bg-mint-400/8 border-mint-400/30"
          : "bg-white/3 border-white/6"
      }`}
      style={{
        background: accent
          ? "rgba(16, 216, 138, 0.08)"
          : "rgba(255, 255, 255, 0.03)",
        borderColor: accent
          ? "rgba(16, 216, 138, 0.25)"
          : "rgba(255, 255, 255, 0.06)",
      }}
    >
      <div className="label-sm mb-0.5">{label}</div>
      <div
        className={`text-xs truncate ${
          accent ? "text-mint-300 mono" : "text-[#f0f0f8]"
        }`}
      >
        {value}
      </div>
    </div>
  );
}
