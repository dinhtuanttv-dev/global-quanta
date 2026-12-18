import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { MAX_WATCHLIST_TICKERS, parseTickerInput, useWatchlists } from "../../../hooks/useWatchlists";
import { SyncLine } from "./WatchlistBar";

/**
 * Nút ▾ cạnh "★ Danh mục" (PR-2 tinh chỉnh bảng giá, 18/12/2026): gom mọi thao tác quản lý danh mục vào một menu —
 * đổi danh mục (kèm số mã), thêm mã (dán nhiều mã một lần), tạo / đổi tên / xoá, trạng thái đồng bộ.
 * Thay cho thanh danh mục 2 hàng (chọn + ⋯ + ô thêm mã + dải chip) trước đây chiếm chỗ ngay trên bảng.
 * Thao tác trên từng mã (ghim / ghi chú / bỏ mã) vẫn ở menu ★ của dòng trong bảng.
 */
export default function WatchlistMenu({ onPick, gatewayReady }: {
  /** Gọi khi người dùng chọn một danh mục hoặc thêm mã: chuyển bảng sang rổ Danh mục. */
  onPick: () => void; gatewayReady: boolean;
}) {
  const wl = useWatchlists();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const wrap = useRef<HTMLDivElement | null>(null);
  const btn = useRef<HTMLButtonElement | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (renaming) { setRenaming(false); return; }
      setOpen(false); btn.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey, true); };
  }, [open, renaming]);
  // Mở menu: tiêu điểm vào ô thêm mã (việc hay làm nhất), không cuộn trang.
  useLayoutEffect(() => { if (open) input.current?.focus({ preventScroll: true }); }, [open]);
  useEffect(() => { if (!open) { setMsg(null); setRenaming(false); } }, [open]);

  const submit = () => {
    const { valid, invalid } = parseTickerInput(text);
    const added = valid.length ? wl.add(valid) : 0;
    const skipped = valid.length - added;
    setMsg([
      added ? `Đã thêm ${added} mã vào ★ ${wl.active.name}.` : null,
      skipped ? `${skipped} mã đã có hoặc vượt giới hạn ${MAX_WATCHLIST_TICKERS}.` : null,
      invalid.length ? `Sai định dạng: ${invalid.join(", ")}.` : null,
    ].filter(Boolean).join(" ") || null);
    setText("");
    if (added) onPick();
  };

  return (
    <div className="wl-menu-wrap" ref={wrap}>
      <button ref={btn} type="button" className={`scan-tool wl-caret${open ? " is-on" : ""}`} aria-haspopup="dialog" aria-expanded={open}
        aria-controls={open ? "watchlist-menu" : undefined} aria-label="Quản lý danh mục" title="Đổi danh mục · thêm mã · tạo / đổi tên / xoá"
        data-testid="watchlist-menu-btn" onClick={() => setOpen((v) => !v)}>
        <ChevronDown aria-hidden />
      </button>
      {open && (
        <div id="watchlist-menu" role="dialog" aria-label="Quản lý danh mục" className="scan-pop wl-menu" data-testid="watchlist-menu">
          <div className="wl-menu-title">Danh mục của tôi</div>
          <div className="wl-lists" role="group" aria-label="Chọn danh mục">
            {wl.lists.map((l) => {
              const on = l.id === wl.active.id;
              return on && renaming ? (
                <input key={l.id} autoFocus defaultValue={l.name} aria-label="Tên danh mục" className="wl-input wl-name"
                  onBlur={(e) => { wl.rename(e.target.value); setRenaming(false); }}
                  onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
              ) : (
                <button key={l.id} type="button" className={`wl-list${on ? " is-on" : ""}`} aria-pressed={on} data-testid={`wl-list-${l.id}`}
                  onClick={() => { wl.setActive(l.id); onPick(); setOpen(false); }}>
                  <span className="wl-list-name">★ {l.name}</span><span className="wl-list-n">{l.tickers.length}</span>
                </button>
              );
            })}
          </div>
          <form className="wl-add" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="Thêm mã: FPT, HPG, VNM…"
              aria-label="Thêm mã vào danh mục" className="wl-input" />
            <button type="submit" className="wl-add-btn" disabled={!text.trim()}>Thêm</button>
          </form>
          {msg && <div className="wl-muted" role="status">{msg}</div>}
          {!gatewayReady && <div className="wl-warn">Mã ngoài universe cần Market Gateway để được chấm điểm.</div>}
          <div className="wl-actions">
            <button type="button" onClick={() => { wl.create(`Danh mục ${wl.lists.length + 1}`); onPick(); }}>＋ Mới</button>
            <button type="button" onClick={() => setRenaming(true)}>Đổi tên</button>
            <button type="button" className="is-danger" onClick={() => { if (window.confirm(`Xoá danh mục "${wl.active.name}"?`)) wl.remove(); }}>Xoá danh mục</button>
          </div>
          <SyncLine />
        </div>
      )}
    </div>
  );
}
