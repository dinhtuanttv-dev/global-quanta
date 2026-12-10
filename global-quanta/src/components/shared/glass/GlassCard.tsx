// Thẻ kính chuẩn (PR-0): level 1 = .ta-card (bo 22, mờ nền), level 2 = .ta-card-2 (bo 14, lồng trong thẻ 1).
import type { ElementType, ReactNode } from "react";

export interface GlassCardProps {
  level?: 1 | 2;
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Vùng bên phải tiêu đề (nút, chip, nhãn trung thực). */
  right?: ReactNode;
  as?: ElementType;
  className?: string;
  testId?: string;
  id?: string;
  /** Đệm chuẩn (16px / 12px). Mặc định bật. */
  padded?: boolean;
  children?: ReactNode;
}

export function GlassCard({ level = 1, title, subtitle, right, as, className, testId, id, padded = true, children }: GlassCardProps) {
  const Tag = (as ?? "section") as ElementType;
  const cls = [level === 1 ? "ta-card" : "ta-card-2", padded ? "q-card-pad" : "", className ?? ""].filter(Boolean).join(" ");
  const hasHead = title != null || subtitle != null || right != null;
  return (
    <Tag className={cls} data-testid={testId} id={id}>
      {hasHead ? (
        <div className="q-card-head">
          <div style={{ minWidth: 0 }}>
            {title != null ? <div className="q-card-title">{title}</div> : null}
            {subtitle != null ? <div className="q-card-sub">{subtitle}</div> : null}
          </div>
          {right != null ? <div style={{ flex: "0 0 auto", display: "flex", alignItems: "center", gap: 6 }}>{right}</div> : null}
        </div>
      ) : null}
      {children}
    </Tag>
  );
}
