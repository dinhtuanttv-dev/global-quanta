// Thanh tab con chuẩn (PR-0): biểu tượng thay số thứ tự, viên thuốc trong .q-glass, một dòng cuộn ngang khi chật,
// bàn phím ←/→/Home/End theo mẫu WAI-ARIA tabs (kích hoạt ngay khi chuyển).
import { useRef, type KeyboardEvent, type ReactNode } from "react";

export interface GlassSubtabItem<T extends string> {
  id: T;
  label: string;
  /** Biểu tượng (ví dụ lucide-react) — thay cho số thứ tự "1.", "2." cũ. */
  icon?: ReactNode;
  badge?: ReactNode;
  title?: string;
  testId?: string;
}

export interface GlassSubtabsProps<T extends string> {
  items: readonly GlassSubtabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  /** Tiền tố id: nút = `${idPrefix}-${id}-tab`, bảng = `${idPrefix}-${id}-panel`. */
  idPrefix: string;
  rightSlot?: ReactNode;
  className?: string;
  testId?: string;
  /** Rê chuột / focus vào một tab (ví dụ tải trước dữ liệu). */
  onHover?: (id: T) => void;
}

export function glassTabId(idPrefix: string, id: string) { return `${idPrefix}-${id}-tab`; }
export function glassPanelId(idPrefix: string, id: string) { return `${idPrefix}-${id}-panel`; }

export function GlassSubtabs<T extends string>({ items, value, onChange, ariaLabel, idPrefix, rightSlot, className, testId, onHover }: GlassSubtabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = items.length;
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % n;
    else if (e.key === "ArrowLeft") next = (i - 1 + n) % n;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    if (next < 0) return;
    e.preventDefault();
    onChange(items[next].id);
    refs.current[next]?.focus();
  };
  const list = (
    <div role="tablist" aria-label={ariaLabel} className={["q-subtabs", "q-subtabs-scroll", className ?? ""].filter(Boolean).join(" ")} data-testid={testId}>
      {items.map((it, i) => {
        const sel = it.id === value;
        return (
          <button
            key={it.id}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="tab"
            id={glassTabId(idPrefix, it.id)}
            aria-selected={sel}
            aria-controls={glassPanelId(idPrefix, it.id)}
            tabIndex={sel ? 0 : -1}
            title={it.title}
            className="q-subtab"
            data-testid={it.testId}
            onClick={() => onChange(it.id)}
            onKeyDown={(e) => onKey(e, i)}
            onMouseEnter={onHover ? () => onHover(it.id) : undefined}
            onFocus={onHover ? () => onHover(it.id) : undefined}
          >
            {it.icon ? <span className="q-subtab-icon" aria-hidden="true">{it.icon}</span> : null}
            <span>{it.label}</span>
            {it.badge != null ? <span className="q-subtab-badge">{it.badge}</span> : null}
          </button>
        );
      })}
    </div>
  );
  if (!rightSlot) return list;
  return (
    <div className="q-subtabs-row">
      {list}
      {rightSlot}
    </div>
  );
}
