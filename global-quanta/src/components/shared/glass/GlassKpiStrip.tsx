// Dải KPI chuẩn (PR-0): một hàng ô, tự co theo bề rộng thật (auto-fit ≥150px) — không phụ thuộc @container của tab Kỹ thuật.
// Số mặc định màu TRẮNG; tone chỉ dùng khi số mang nghĩa tăng/giảm/tốt.
import type { ReactNode } from "react";

export type KpiTone = "neutral" | "up" | "down" | "good";
export interface GlassKpiItem {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  sub?: ReactNode;
  tone?: KpiTone;
  testId?: string;
  title?: string;
}

export function GlassKpiStrip({ items, className, testId }: { items: readonly GlassKpiItem[]; className?: string; testId?: string }) {
  return (
    <div className={["ta-kpi-strip", "q-kpi-auto", className ?? ""].filter(Boolean).join(" ")} data-testid={testId}>
      {items.map((k, i) => {
        const tone = k.tone && k.tone !== "neutral" ? ` is-${k.tone}` : "";
        return (
          <div key={i} className="ta-kpi-cell" data-testid={k.testId} title={k.title}>
            <div className="ta-label">{k.label}</div>
            <div className={`ta-kpi-val${tone}`}>
              {k.value}
              {k.unit != null ? <small>{k.unit}</small> : null}
            </div>
            {k.sub != null ? <div className="ta-kpi-sub">{k.sub}</div> : null}
          </div>
        );
      })}
    </div>
  );
}
