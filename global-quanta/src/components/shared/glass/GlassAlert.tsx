// Cảnh báo chuẩn (PR-0) — nơi DUY NHẤT trong giao diện kính được dùng màu hổ phách (tone "warn").
import type { ReactNode } from "react";
import { TriangleAlert, Info, OctagonAlert } from "lucide-react";

export type AlertTone = "warn" | "danger" | "neutral";

export function GlassAlert({ tone = "warn", title, children, className, testId }: { tone?: AlertTone; title?: ReactNode; children?: ReactNode; className?: string; testId?: string }) {
  const Icon = tone === "warn" ? TriangleAlert : tone === "danger" ? OctagonAlert : Info;
  return (
    <div role={tone === "neutral" ? "note" : "alert"} className={["ta-alert", `ta-alert-${tone}`, className ?? ""].filter(Boolean).join(" ")} data-testid={testId}>
      <Icon className="ta-alert-icon" size={16} aria-hidden="true" />
      <div style={{ minWidth: 0 }}>
        {title != null ? <div className="ta-alert-title">{title}</div> : null}
        {children}
      </div>
    </div>
  );
}
