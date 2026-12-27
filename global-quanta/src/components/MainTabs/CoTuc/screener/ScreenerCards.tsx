// T-279 (27/12/2026) — Bộ lọc cổ phiếu trên điện thoại (< 768px): thẻ thay bảng 11 cột. Cùng dữ liệu, cùng thứ tự với DividendScreenerTable.
import { useState } from "react";
import { Star } from "lucide-react";
import { fieldStatus, fieldValue, getDaysUntil, type DividendStock } from "../../../../lib/quant-cotuc";
import { fmtPctValue, fmtPriceK, fmtVnd } from "../../../../lib/cotuc/format";
import type { ToRadarRow } from "../../../../lib/cotuc/to";
import { PayAgmLine, ToMark, type SortField } from "./DividendScreenerTable";

const STEP = 40;
const SORTS: [SortField, string][] = [["dividendYield", "Lợi suất 12 tháng"], ["score", "Hạng nhân tố"], ["pe", "P/E"], ["roe", "ROE"], ["price", "Giá"], ["ticker", "Mã"]];

export function ScreenerCards({ rows, sortField, sortAsc, onSortChange, onSelect, isPinned, onTogglePin, toByTicker, livePrices, liveChangePct }: {
  rows: DividendStock[]; sortField: string; sortAsc: boolean; onSortChange: (field: SortField, asc: boolean) => void; onSelect: (s: DividendStock) => void;
  isPinned: (t: string) => boolean; onTogglePin: (t: string) => void; toByTicker?: ReadonlyMap<string, ToRadarRow>;
  livePrices: Record<string, number>; liveChangePct: Record<string, number | null | undefined>;
}) {
  const [limit, setLimit] = useState(STEP);
  return (
    <div className="tw-scope space-y-1.5" data-testid="screener-cards">
      <div className="flex items-center gap-2 text-[11px] text-slate-400">
        <label htmlFor="cotuc-card-sort">Xếp theo</label>
        <select id="cotuc-card-sort" value={sortField} onChange={(e) => onSortChange(e.target.value as SortField, e.target.value === "ticker" || e.target.value === "pe")} className="cf-panel-input min-h-8 rounded-md px-2 text-[12px] text-cf-primary">
          {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button type="button" onClick={() => onSortChange(sortField as SortField, !sortAsc)} className="min-h-8 rounded-md border border-white/10 px-2 text-slate-200" aria-label={sortAsc ? "Đang tăng dần, bấm để đổi giảm dần" : "Đang giảm dần, bấm để đổi tăng dần"}>{sortAsc ? "▲ tăng" : "▼ giảm"}</button>
      </div>
      {rows.length === 0 && <p className="py-8 text-center text-[12px] text-slate-500">Không có mã nào phù hợp bộ lọc — nới lỏng ngưỡng hoặc bấm “Xoá lọc”.</p>}
      {rows.slice(0, limit).map((s) => {
        const price = livePrices[s.ticker] ?? (s.price > 0 ? s.price : null), chg = liveChangePct[s.ticker], to = toByTicker?.get(s.ticker);
        const d = s.exDividendDate ? getDaysUntil(s.exDividendDate) : null;
        const pe = fieldStatus(s, "pe") === "LOSS" ? "lỗ" : fieldValue(s, "pe") !== null ? `${s.pe.toFixed(1)}x` : "—", roe = fieldValue(s, "roe") !== null ? fmtPctValue(s.roe) : "—";
        return (
          <div key={s.ticker} className="flex items-stretch rounded-lg border border-white/10 bg-white/[0.02]" data-testid="screener-card">
            <button type="button" onClick={() => onSelect(s)} aria-label={`Mở hồ sơ ${s.ticker}`} className="min-w-0 flex-1 px-3 py-2 text-left">
              <span className="flex items-baseline gap-1.5">
                <span className="font-mono text-[14px] font-bold text-cyan-200">{s.ticker}</span>{to && <ToMark to={to} />}
                {s.yieldAnomaly && <span className="text-[11px] text-amber-300">⚠ lợi suất bất thường</span>}{s.dq?.trap && <span className="text-[11px] text-rose-300">bẫy?</span>}
                <span className="ml-auto font-mono text-[14px] font-bold text-emerald-300">{fieldStatus(s, "yield") === "MISSING" ? "—" : fmtPctValue(s.dividendYield)}</span>
              </span>
              <span className="flex items-baseline gap-2 text-[11px] text-slate-400">
                <span className="font-mono text-slate-200">{fmtPriceK(price)}</span>
                {typeof chg === "number" && <span className={`font-mono ${chg >= 0 ? "text-emerald-400/80" : "text-rose-400/80"}`}>{chg >= 0 ? "+" : "−"}{Math.abs(chg).toFixed(2)}%</span>}
                <span className="truncate">{s.sector}</span>
                <span className="ml-auto whitespace-nowrap font-mono">{(s.dividend12m ?? 0) > 0 ? `${fmtVnd(Math.round(s.dividend12m!))} đ/12T` : "không trả tiền 12T"}</span>
              </span>
              <span className="mt-0.5 flex flex-wrap items-baseline gap-x-3 text-[11px] text-slate-400">
                <span>GDKHQ <span className={`font-mono ${d !== null && d >= 0 && d <= 7 ? "text-rose-300" : "text-slate-200"}`}>{s.exDividendDate || "chưa có lịch"}</span>{d !== null && d >= 0 ? ` · còn ${d} ngày` : ""}</span>
                <span>P/E <span className="font-mono text-slate-200">{pe}</span></span><span>ROE <span className="font-mono text-slate-200">{roe}</span></span>
                {s.fm && <span title="Mô hình nhân tố FM-v1 — MÔ TẢ">Hạng <span className="font-mono text-slate-200">{Math.round(s.fm.pct * 100)} · Q{s.fm.quintile}</span></span>}
              </span>
              <PayAgmLine s={s} />
            </button>
            <button type="button" aria-label={isPinned(s.ticker) ? `Bỏ ghim ${s.ticker}` : `Ghim ${s.ticker}`} onClick={() => onTogglePin(s.ticker)} className={`w-10 shrink-0 ${isPinned(s.ticker) ? "text-amber-300" : "text-slate-600"}`}><Star className="mx-auto h-4 w-4" fill={isPinned(s.ticker) ? "currentColor" : "none"} /></button>
          </div>
        );
      })}
      {rows.length > limit && <button type="button" data-testid="cards-more" onClick={() => setLimit(limit + STEP)} className="min-h-10 w-full rounded-lg border border-white/10 text-[12px] text-slate-300">Hiện thêm {Math.min(STEP, rows.length - limit)} mã (còn {rows.length - limit})</button>}
    </div>
  );
}
