// Thanh tab con chuẩn (PR-0): biểu tượng thay số thứ tự, viên thuốc trong .q-glass, một dòng cuộn ngang khi chật,
// bàn phím ←/→/Home/End theo mẫu WAI-ARIA tabs (kích hoạt ngay khi chuyển).
import { useCallback, useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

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
  /**
   * T41-1 (tự chọn, MẶC ĐỊNH TẮT): khi thanh tab chật (điện thoại), tự cuộn ngang để tab đang chọn hiện trọn + mép mờ báo còn tab.
   * Chỉ chỉnh `scrollLeft` của thanh (không scrollIntoView → trang không cuộn dọc). Tắt = DOM/hành vi y như trước (test khoá trong glass.test.tsx).
   */
  revealActive?: boolean;
}

const REVEAL_PAD = 12;

export function glassTabId(idPrefix: string, id: string) { return `${idPrefix}-${id}-tab`; }
export function glassPanelId(idPrefix: string, id: string) { return `${idPrefix}-${id}-panel`; }

export function GlassSubtabs<T extends string>({ items, value, onChange, ariaLabel, idPrefix, rightSlot, className, testId, onHover, revealActive }: GlassSubtabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const listRef = useRef<HTMLDivElement | null>(null);
  // Mép mờ: chỉ cập nhật thuộc tính data-more-* khi revealActive bật.
  const syncEdges = useCallback(() => {
    const el = listRef.current;
    if (!revealActive || !el) return;
    const max = el.scrollWidth - el.clientWidth;
    el.dataset.moreLeft = el.scrollLeft > 1 ? "1" : "0";
    el.dataset.moreRight = el.scrollLeft < max - 1 ? "1" : "0";
  }, [revealActive]);
  const activeIndex = items.findIndex((it) => it.id === value);
  useEffect(() => {
    if (!revealActive) return; // mặc định: không làm gì
    const el = listRef.current;
    const btn = refs.current[activeIndex];
    if (!el || !btn) return;
    const reveal = () => {
      const lr = el.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      const left = br.left - lr.left + el.scrollLeft;
      const right = left + br.width;
      if (left - REVEAL_PAD < el.scrollLeft) el.scrollLeft = Math.max(0, left - REVEAL_PAD);
      else if (right + REVEAL_PAD > el.scrollLeft + el.clientWidth) el.scrollLeft = right + REVEAL_PAD - el.clientWidth;
      syncEdges();
    };
    reveal();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(reveal) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [revealActive, activeIndex, syncEdges]);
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
    <div role="tablist" aria-label={ariaLabel} className={["q-subtabs", "q-subtabs-scroll", revealActive ? "q-subtabs-reveal" : "", className ?? ""].filter(Boolean).join(" ")} data-testid={testId}
      ref={revealActive ? listRef : undefined} onScroll={revealActive ? syncEdges : undefined}>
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
