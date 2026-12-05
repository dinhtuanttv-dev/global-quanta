import { useEffect, useState, useSyncExternalStore } from "react";
import { MoreHorizontal, PencilLine, Pin, X } from "lucide-react";
import { watchlistSyncStatus } from "../../../lib/watchlistSync";
import type { SieuQuetStockItem } from "../../../hooks/useSieuQuetScanner";
import { MAX_WATCHLIST_TICKERS, parseTickerInput, useWatchlists } from "../../../hooks/useWatchlists";
import { basketSummary } from "./scannerTaxonomy";

const fmt1 = (v: number | null) => (v === null ? "—" : v.toFixed(1));

/** Dải tóm tắt điểm của rổ đang xem (VN30 / danh mục / bộ lọc ngành). */
export function BasketSummary({ items, title }: { items: SieuQuetStockItem[]; title: string }) {
  const s = basketSummary(items);
  if (!s.n) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-400 mb-2 px-2 py-1 rounded" style={{ background: "rgba(34,211,238,0.05)", border: "1px solid rgba(34,211,238,0.12)" }}>
      <span className="text-slate-100 font-semibold">{title}</span>
      <span>{s.n} mã{s.outside ? ` (${s.outside} ngoài universe)` : ""}</span>
      <span>Smart TB <b className="text-slate-100">{fmt1(s.avgSmart)}</b></span>
      <span title="Điểm cơ bản / kỹ thuật trung bình">FA {fmt1(s.avgFa)} · TA {fmt1(s.avgTa)}</span>
      <span>RS TB {fmt1(s.avgRs)}</span>
      <span title="Số mã Up-Trend (giá > MA20 > MA50)">▲ Up-Trend {s.upTrend}/{s.n}</span>
      {s.breakout > 0 && <span>⚡ Breakout {s.breakout}</span>}
      {s.foreign > 0 && <span>🌍 NN mua ròng {s.foreign}</span>}
      {s.top.length > 0 && <span>Mạnh nhất: <b className="text-slate-200">{s.top.join(", ")}</b></span>}
      {s.groups.length > 1 && <span>Tỷ trọng: {s.groups.map((g) => `${g.name} ${Math.round(g.share * 100)}%`).join(" · ")}</span>}
    </div>
  );
}

/**
 * Quản lý danh mục tự chọn ngay trên bảng (OG2 05/12/2026, docs/overview-glass/00 §2 B9 — chuẩn kính):
 * hàng 1 = chọn danh mục + menu "⋯" (tạo / đổi tên / xoá) · ô thêm mã; hàng 2 = chip CHỈ có mã (ghim = chấm vàng, có ghi chú = chấm trắng,
 * lỗi dữ liệu = viền đỏ ⚠). Bấm chip mở menu nhỏ: ghim / ghi chú / bỏ khỏi danh mục — thay 3 biểu tượng trên mỗi chip trước đây.
 */
export default function WatchlistBar({ notFound, insufficient, loading, gatewayReady }: { notFound: string[]; insufficient: string[]; loading: boolean; gatewayReady: boolean }) {
  const wl = useWatchlists();
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [menu, setMenu] = useState(false);
  const [openChip, setOpenChip] = useState<string | null>(null);
  const pinned = new Set(wl.active.pinned ?? []);

  // Đóng menu khi bấm ra ngoài / Esc.
  useEffect(() => {
    if (!menu && !openChip) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as Element)?.closest?.(".wl-pop, .wl-menu-btn, .wl-chip")) { setMenu(false); setOpenChip(null); }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [menu, openChip]);

  const submit = () => {
    const { valid, invalid } = parseTickerInput(text);
    const added = valid.length ? wl.add(valid) : 0;
    const skipped = valid.length - added;
    setMsg([
      added ? `Đã thêm ${added} mã.` : null,
      skipped ? `${skipped} mã đã có hoặc vượt giới hạn ${MAX_WATCHLIST_TICKERS}.` : null,
      invalid.length ? `Sai định dạng: ${invalid.join(", ")}.` : null,
    ].filter(Boolean).join(" ") || null);
    setText("");
  };

  const tickers = [...wl.active.tickers].sort((a, b) => Number(pinned.has(b)) - Number(pinned.has(a)));
  return (
    <div className="wl-bar" data-testid="watchlist-bar">
      <div className="wl-head">
        {renaming ? (
          <input autoFocus defaultValue={wl.active.name} aria-label="Tên danh mục" className="wl-input wl-name"
            onBlur={(e) => { wl.rename(e.target.value); setRenaming(false); }}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(false); }} />
        ) : (
          <select value={wl.active.id} onChange={(e) => wl.setActive(e.target.value)} aria-label="Chọn danh mục" className="wl-select scan-select">
            {wl.lists.map((l) => <option key={l.id} value={l.id}>★ {l.name} ({l.tickers.length})</option>)}
          </select>
        )}
        <div className="wl-menu-wrap">
          <button type="button" className="wl-menu-btn" aria-haspopup="menu" aria-expanded={menu} aria-label="Thao tác danh mục" title="Tạo / đổi tên / xoá danh mục"
            onClick={() => { setMenu((v) => !v); setOpenChip(null); }}><MoreHorizontal aria-hidden /></button>
          {menu && (
            <div className="wl-pop scan-pop" role="menu" data-testid="watchlist-menu">
              <button type="button" role="menuitem" onClick={() => { wl.create(`Danh mục ${wl.lists.length + 1}`); setMenu(false); }}>＋ Mới</button>
              <button type="button" role="menuitem" onClick={() => { setRenaming(true); setMenu(false); }}>Đổi tên</button>
              <button type="button" role="menuitem" className="is-danger" onClick={() => { setMenu(false); if (window.confirm(`Xoá danh mục "${wl.active.name}"?`)) wl.remove(); }}>Xoá danh mục</button>
            </div>
          )}
        </div>
        <form className="wl-add" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Thêm mã: FPT, HPG, VNM…" aria-label="Thêm mã vào danh mục" className="wl-input" />
          <button type="submit" className="wl-add-btn">Thêm</button>
        </form>
      </div>
      {tickers.length > 0 ? (
        <div className="wl-chips">
          {tickers.map((t) => {
            const bad = notFound.includes(t) ? "không tìm thấy" : insufficient.includes(t) ? "chưa đủ 50 phiên dữ liệu" : null;
            const note = wl.active.notes?.[t] ?? null;
            const isPinned = pinned.has(t);
            const open = openChip === t;
            return (
              <span key={t} className="wl-chip-wrap">
                <button type="button" className={`wl-chip${bad ? " is-bad" : ""}${open ? " is-open" : ""}`} aria-haspopup="menu" aria-expanded={open} data-testid={`wl-chip-${t}`}
                  title={[isPinned ? "Đã ghim" : null, bad, note ? `Ghi chú: ${note}` : null, "Bấm để ghim / ghi chú / bỏ mã"].filter(Boolean).join(" · ")}
                  onClick={() => { setOpenChip(open ? null : t); setMenu(false); }}>
                  {isPinned && <i className="wl-dot is-pin" aria-label="đã ghim" />}
                  {t}{bad ? " ⚠" : ""}
                  {note && <i className="wl-dot is-note" aria-label="có ghi chú" />}
                </button>
                {open && (
                  <span className="wl-pop scan-pop" role="menu" data-testid={`wl-chip-menu-${t}`}>
                    {note && <span className="wl-note">{note}</span>}
                    <button type="button" role="menuitem" aria-pressed={isPinned} aria-label={isPinned ? `Bỏ ghim ${t}` : `Ghim ${t} lên đầu`}
                      onClick={() => { wl.togglePin(t); setOpenChip(null); }}><Pin aria-hidden />{isPinned ? "Bỏ ghim" : "Ghim lên đầu"}</button>
                    <button type="button" role="menuitem" aria-label={`Ghi chú cho ${t}`}
                      onClick={() => { setOpenChip(null); const v = window.prompt(`Ghi chú / lý do theo dõi mã ${t}:`, note ?? ""); if (v !== null) wl.setNote(t, v); }}><PencilLine aria-hidden />Ghi chú</button>
                    <button type="button" role="menuitem" className="is-danger" aria-label={`Bỏ ${t} khỏi danh mục`}
                      onClick={() => { wl.removeTicker(t); setOpenChip(null); }}><X aria-hidden />Bỏ khỏi danh mục</button>
                  </span>
                )}
              </span>
            );
          })}
          {loading && <span className="wl-muted">Đang chấm điểm mã ngoài universe…</span>}
        </div>
      ) : (
        <div className="wl-muted">Danh mục trống — nhập mã ở ô bên phải, hoặc bấm ☆ cạnh mã bất kỳ trong bảng (tab Tất cả / VN30).</div>
      )}
      {msg && <div className="wl-muted">{msg}</div>}
      {!gatewayReady && <div className="wl-warn">Mã ngoài universe cần Market Gateway để được chấm điểm.</div>}
      <SyncLine />
    </div>
  );
}

/** Trạng thái đồng bộ ★ Danh mục theo tài khoản (mọi máy đã đăng nhập thấy cùng danh mục). */
function SyncLine() {
  const st = useSyncExternalStore(watchlistSyncStatus.subscribe, watchlistSyncStatus.get, watchlistSyncStatus.get);
  if (st.mode === 'off') return null;
  const at = st.at ? new Date(st.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : null;
  const text = st.mode === 'synced' ? `☁ Đã đồng bộ theo tài khoản${at ? ` · ${at}` : ""} — mọi máy đăng nhập thấy cùng danh mục`
    : st.mode === 'syncing' ? "☁ Đang đồng bộ danh mục…"
    : st.mode === 'signed-out' ? "Chưa đăng nhập: danh mục chỉ lưu trên máy này"
    : `☁ Chưa đồng bộ được (${st.error ?? "lỗi"}) — sẽ thử lại`;
  return <div data-testid="watchlist-sync" className={st.mode === 'error' ? "wl-warn" : "wl-muted"}>{text}</div>;
}
