import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { BarChart3, PencilLine, Pin, Plus, X } from "lucide-react";
import { MAX_PINNED, MAX_WATCHLIST_TICKERS } from "../../../hooks/useWatchlists";

/**
 * Menu thao tác danh mục cho một mã (C1, 17/12/2026): mở khi bấm ★ trong bảng hoặc bấm chip trên thanh danh mục.
 * Không thao tác nào chạy ngay khi chạm sao; "Bỏ khỏi danh mục" luôn ở cuối, màu đỏ, và có Hoàn tác (WatchlistUndoToast).
 * Đặt ngay sau nút mở (cùng một khung `position: relative`): Esc đóng menu và trả tiêu điểm về nút đó.
 */
export interface WatchlistTickerMenuProps {
  ticker: string;
  listName: string;
  inList: boolean;
  pinned: boolean;
  note: string | null;
  /** Danh mục đã đủ MAX_WATCHLIST_TICKERS mã. */
  full: boolean;
  /** Đã ghim đủ MAX_PINNED mã (mã này chưa ghim): khoá mục Ghim, ghi lý do. */
  pinFull?: boolean;
  onAdd: () => void;
  onTogglePin: () => void;
  onSaveNote: (note: string) => void;
  onRemove: () => void;
  /** Mở / đóng phân tích khối lượng của mã (không có thì ẩn mục). */
  onAnalyze?: () => void;
  analyzeOpen?: boolean;
  onClose: () => void;
  testId?: string;
}

const MENU_ITEMS = '[role^="menuitem"]:not([disabled])';

export default function WatchlistTickerMenu({ ticker, listName, inList, pinned, note, full, pinFull = false, onAdd, onTogglePin, onSaveNote, onRemove, onAnalyze, analyzeOpen = false, onClose, testId }: WatchlistTickerMenuProps) {
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note ?? "");

  const trigger = () => rootRef.current?.previousElementSibling as HTMLElement | null;
  const close = (refocus: boolean) => { onClose(); if (refocus) trigger()?.focus(); };

  // Dòng ở sát đáy khung cuộn / màn hình: mở menu lên trên nút để không bị cắt (việc còn lại của C1).
  // Trên điện thoại menu là tấm cố định ở đáy (CSS), không cần lật.
  // Đặt thuộc tính lên DOM ngay rồi mới đặt tiêu điểm: nếu focus() chạy khi menu còn ở dưới, trình duyệt sẽ cuộn khung.
  const [placeUp, setPlaceUp] = useState(false);
  useLayoutEffect(() => {
    const el = rootRef.current;
    const btn = trigger();
    if (el && btn && getComputedStyle(el).position !== "fixed") {
      let top = 0, bottom = window.innerHeight;
      for (let p = el.parentElement; p; p = p.parentElement) {
        const oy = getComputedStyle(p).overflowY;
        if (oy === "auto" || oy === "scroll" || oy === "hidden") { const r = p.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); break; }
      }
      const menu = el.getBoundingClientRect(), b = btn.getBoundingClientRect();
      if (menu.bottom > bottom && b.top - top >= menu.height + 6) { el.dataset.place = "up"; setPlaceUp(true); }
    }
    // Mở menu: đưa tiêu điểm vào mục đầu tiên để dùng được bằng bàn phím.
    el?.querySelector<HTMLElement>(MENU_ITEMS)?.focus();
  }, []);
  // Bấm ra ngoài menu (trừ chính nút mở, nút đó tự đóng/mở) thì đóng.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (!t || rootRef.current?.contains(t) || trigger()?.contains(t)) return;
      onClose();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [onClose]);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    // Không để phím trong menu chạy phím tắt của dòng bảng (Enter mở phân tích, ↑↓ chuyển dòng, Esc đóng phân tích).
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); if (editing) { setEditing(false); return; } close(true); return; }
    if (editing || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    const items = [...(rootRef.current?.querySelectorAll<HTMLElement>(MENU_ITEMS) ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  };
  const act = (fn: () => void) => () => { fn(); close(true); };
  const saveNote = () => { onSaveNote(draft); setEditing(false); close(true); };

  return (
    <span ref={rootRef} className="wl-pop scan-pop" role="menu" data-place={placeUp ? "up" : undefined} aria-label={`Tuỳ chọn danh mục cho ${ticker}`} data-testid={testId}
      onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
      <span className="wl-pop-head">{ticker} · ★ {listName}</span>
      {inList && note && !editing && <span className="wl-note">{note}</span>}
      {!inList && (
        <button type="button" role="menuitem" disabled={full} aria-label={`Thêm ${ticker} vào danh mục`} onClick={act(onAdd)}>
          <Plus aria-hidden />{full ? `Danh mục đã đủ ${MAX_WATCHLIST_TICKERS} mã` : "Thêm vào danh mục"}
        </button>
      )}
      {inList && (
        <button type="button" role="menuitemcheckbox" aria-checked={pinned} disabled={!pinned && pinFull}
          aria-label={pinned ? `Bỏ ghim ${ticker}` : pinFull ? `Đã ghim đủ ${MAX_PINNED} mã, bỏ ghim mã khác trước` : `Ghim ${ticker} lên đầu`} onClick={act(onTogglePin)}>
          <Pin aria-hidden />{pinned ? "Bỏ ghim" : pinFull ? `Đã ghim đủ ${MAX_PINNED} mã` : "Ghim lên đầu"}
        </button>
      )}
      {inList && (editing ? (
        <form className="wl-note-form" onSubmit={(e) => { e.preventDefault(); saveNote(); }}>
          <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={200} className="wl-input"
            aria-label={`Nội dung ghi chú cho ${ticker}`} placeholder="Lý do theo dõi…" />
          <span className="wl-note-actions">
            <button type="submit">Lưu</button>
            <button type="button" onClick={() => setEditing(false)}>Huỷ</button>
          </span>
        </form>
      ) : (
        <button type="button" role="menuitem" aria-label={`Ghi chú cho ${ticker}`} onClick={() => { setDraft(note ?? ""); setEditing(true); }}>
          <PencilLine aria-hidden />{note ? "Sửa ghi chú" : "Ghi chú"}
        </button>
      ))}
      {onAnalyze && (
        <button type="button" role="menuitem" onClick={act(onAnalyze)}>
          <BarChart3 aria-hidden />{analyzeOpen ? "Đóng phân tích khối lượng" : "Mở phân tích khối lượng"}
        </button>
      )}
      {inList && (
        <button type="button" role="menuitem" className="is-danger" aria-label={`Bỏ ${ticker} khỏi danh mục`} onClick={act(onRemove)}>
          <X aria-hidden />Bỏ khỏi danh mục
        </button>
      )}
    </span>
  );
}
