import { useEffect, useMemo, useRef, useState } from "react";
import type { SieuQuetStockItem } from "../../../hooks/useSieuQuetScanner";
import type { Basket } from "../../../hooks/useScannerBasket";
import { groupStats } from "./scannerTaxonomy";
import WatchlistMenu from "./WatchlistMenu";

export type GroupBy = "none" | "group" | "industry";

// U1 (27/11/2026): kiểu nút do .scan-seg (ScannerTables.css) đảm nhận theo aria-selected; ở đây chỉ còn trạng thái tắt.
const seg = (_on: boolean) => "disabled:opacity-40 disabled:cursor-not-allowed";
const fmt1 = (v: number | null) => (v === null ? "—" : v.toFixed(1));

/** Bộ lọc ngành 2 cấp (Nhóm ngành -> Ngành): đếm số mã + Smart Score TB trong rổ đang xem. */
function SectorFilter({ items, selected, onChange }: { items: SieuQuetStockItem[]; selected: Set<string>; onChange: (s: Set<string>) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement | null>(null);
  const stats = useMemo(() => groupStats(items), [items]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey, true); };
  }, [open]);

  const needle = q.trim().toLowerCase();
  const visible = stats
    .map((g) => ({ ...g, industries: g.industries.filter((i) => !needle || i.name.toLowerCase().includes(needle) || g.name.toLowerCase().includes(needle)) }))
    .filter((g) => g.industries.length);
  const toggle = (names: string[], on: boolean) => {
    const next = new Set(selected);
    for (const n of names) (on ? next.add(n) : next.delete(n));
    onChange(next);
  };
  const label = selected.size === 0 ? "Tất cả ngành" : selected.size === 1 ? [...selected][0] : `${selected.size} ngành`;

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="dialog" aria-expanded={open}
        className={`scan-tool max-w-[220px] ${selected.size ? "is-on" : ""}`}
        title="Lọc theo nhóm ngành / ngành">
        <span className="truncate">{label} ▾</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Lọc theo ngành" className="scan-pop absolute right-0 top-full mt-1.5 z-30 w-80 p-2">
          <div className="flex gap-1 mb-1.5">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm ngành…" aria-label="Tìm ngành"
              className="flex-1 h-8 text-[12.5px] bg-q-surface border border-q-line rounded-md px-2.5 text-slate-100 outline-none focus:border-q-accent/60" />
            <button type="button" onClick={() => onChange(new Set())} className="text-[12px] px-2.5 rounded-md text-slate-300 hover:text-slate-50 hover:bg-white/5">Tất cả</button>
          </div>
          <div className="text-[11.5px] text-slate-400 mb-1 flex justify-between px-1.5"><span>Ngành</span><span>số mã · Smart TB</span></div>
          <div className="max-h-80 overflow-y-auto pr-1">
            {visible.map((g) => {
              const names = g.industries.map((i) => i.name);
              const nSel = names.filter((n) => selected.has(n)).length;
              return (
                <div key={g.name} className="mb-1">
                  <label className="flex items-center gap-2 text-[12px] font-semibold text-slate-100 px-1.5 py-1 rounded-md hover:bg-white/5 cursor-pointer">
                    <input type="checkbox" checked={nSel === names.length} ref={(el) => { if (el) el.indeterminate = nSel > 0 && nSel < names.length; }}
                      onChange={(e) => toggle(names, e.target.checked)} className="accent-q-accent" />
                    <span className="flex-1">{g.name}</span>
                    <span className="text-slate-400 font-normal font-mono text-[11.5px]">{g.count} · {fmt1(g.avgScore)}</span>
                  </label>
                  {g.industries.map((i) => (
                    <label key={i.name} className="flex items-center gap-2 text-[12px] text-slate-300 pl-6 pr-1.5 py-1 rounded-md hover:bg-white/5 cursor-pointer">
                      <input type="checkbox" checked={selected.has(i.name)} onChange={(e) => toggle([i.name], e.target.checked)} className="accent-q-accent" />
                      <span className="flex-1 truncate">{i.name}</span>
                      <span className="text-slate-400 font-mono text-[11.5px]">{i.count} · {fmt1(i.avgScore)}</span>
                    </label>
                  ))}
                </div>
              );
            })}
            {!visible.length && <div className="text-[12px] text-slate-400 px-1.5 py-2">Không có ngành phù hợp.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

export interface ScannerToolbarProps {
  basket: Basket; onBasket: (b: Basket) => void; watchlistCount: number; gatewayReady: boolean;
  /** Tên danh mục đang chọn — hiện trên nút rổ khi đang xem rổ Danh mục. */
  watchlistName?: string;
  items: SieuQuetStockItem[]; industries: Set<string>; onIndustries: (s: Set<string>) => void;
  groupBy: GroupBy; onGroupBy: (g: GroupBy) => void;
}

/**
 * Góc phải Bảng Siêu Quét: rổ (Tất cả / VN30 / Danh mục), lọc ngành 2 cấp, gom nhóm.
 * PR-2 (18/12/2026): nút rổ Danh mục ghép với nút ▾ (WatchlistMenu) — đổi danh mục / thêm mã / tạo, đổi tên, xoá ở đó.
 * Đang xem rổ Danh mục: nút hiện tên danh mục, không lặp số mã ("N mã" đã ở thanh lệnh).
 */
export default function ScannerToolbar({ basket, onBasket, watchlistCount, watchlistName, gatewayReady, items, industries, onIndustries, groupBy, onGroupBy }: ScannerToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="wl-basket">
      <div role="tablist" aria-label="Rổ cổ phiếu" className="scan-seg">
        <button role="tab" aria-selected={basket === "ALL"} className={seg(basket === "ALL")} onClick={() => onBasket("ALL")}>Tất cả</button>
        <button role="tab" aria-selected={basket === "VN30"} className={seg(basket === "VN30")} onClick={() => onBasket("VN30")}
          disabled={!gatewayReady} title={gatewayReady ? "Rổ VN30 (thành phần từ SSI)" : "Cần Market Gateway"}>VN30</button>
        <button role="tab" aria-selected={basket === "WATCHLIST"} className={seg(basket === "WATCHLIST")} onClick={() => onBasket("WATCHLIST")}
          title="Danh mục tự chọn: Siêu Quét chấm điểm riêng · bấm ▾ để đổi danh mục hoặc thêm mã" data-testid="basket-watchlist">
          {basket === "WATCHLIST" && watchlistName ? <span className="wl-basket-name">★ {watchlistName}</span> : <>★ Danh mục{watchlistCount ? ` (${watchlistCount})` : ""}</>}</button>
      </div>
      <WatchlistMenu onPick={() => onBasket("WATCHLIST")} gatewayReady={gatewayReady} />
      </div>
      <SectorFilter items={items} selected={industries} onChange={onIndustries} />
      <select value={groupBy} onChange={(e) => onGroupBy(e.target.value as GroupBy)} aria-label="Gom nhóm"
        className="scan-tool scan-select">
        <option value="none">Không gom nhóm</option>
        <option value="group">Gom theo nhóm ngành</option>
        <option value="industry">Gom theo ngành</option>
      </select>
    </div>
  );
}
