// Nhãn trung thực chuẩn (PR-0, theo yêu cầu 08/12): một bảng màu thống nhất; chữ trên nhãn GIỮ NGUYÊN nhưng mặc định ẨN —
// hiển thị thành nút tròn nhỏ có biểu tượng; bấm để hiện chữ nhãn, bấm lần nữa để ẩn. Chữ vẫn nằm trong DOM (trình đọc màn hình,
// kiểm thử textContent) và trong title (di chuột). Bấm không lan ra phần tử cha (thẻ/hàng có thể bấm được).
import { useState, type MouseEvent } from "react";
import { BadgeCheck, CircleX, Compass, FlaskConical, Info } from "lucide-react";

export type EvidenceKind = "evidence" | "exploratory" | "descriptive" | "heuristic" | "failed";

const ICON = { evidence: BadgeCheck, exploratory: FlaskConical, descriptive: Info, heuristic: Compass, failed: CircleX } as const;

export interface EvidenceBadgeProps {
  kind: EvidenceKind;
  label: string;
  /** Giải thích thêm khi di chuột; mặc định là chính nhãn. */
  title?: string;
  /** Mở sẵn (ví dụ ở trang giải trình). Mặc định thu gọn. */
  defaultOpen?: boolean;
  className?: string;
  testId?: string;
  /** Hành động phụ hiện cạnh nhãn KHI ĐÃ MỞ (ví dụ "Xem bằng chứng →"). */
  action?: { label: string; onClick: () => void };
}

export function EvidenceBadge({ kind, label, title, defaultOpen = false, className, testId, action }: EvidenceBadgeProps) {
  const [open, setOpen] = useState(defaultOpen);
  const Icon = ICON[kind];
  const onClick = (e: MouseEvent<HTMLButtonElement>) => { e.stopPropagation(); e.preventDefault(); setOpen((v) => !v); };
  const badge = (
    <button
      type="button"
      className={["ev-badge", `ev-badge-${kind}`, className ?? ""].filter(Boolean).join(" ")}
      aria-expanded={open}
      aria-label={open ? undefined : `Nhãn: ${label}`}
      title={title ?? label}
      data-testid={testId}
      data-kind={kind}
      onClick={onClick}
    >
      <span className="ev-badge-dot" aria-hidden="true"><Icon /></span>
      <span className="ev-badge-text">{label}</span>
    </button>
  );
  if (!action) return badge;
  return (
    <span className="ev-badge-wrap">
      {badge}
      {open ? (
        <button type="button" className="ev-badge-action" onClick={(e) => { e.stopPropagation(); action.onClick(); }}>{action.label}</button>
      ) : null}
    </span>
  );
}
