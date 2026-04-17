"use client";

interface ScanBadgeProps {
  variant?: "default" | "warning";
  showDot?: boolean;
  dotLabel?: string;
}

export function ScanBadge({ variant = "default", showDot = false, dotLabel = "!" }: ScanBadgeProps) {
  return (
    <div className={`scan-badge ${variant === "warning" ? "warning" : ""}`}>
      <div className="scan-badge-corners">
        <span /><span /><span /><span />
      </div>
      <div className="scan-badge-sweep" />
      {showDot && <div className="scan-badge-dot">{dotLabel}</div>}
    </div>
  );
}
