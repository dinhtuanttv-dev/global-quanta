// IH5 (16/12/2026): bảng bộ lọc Vai đầu vai ngược (tab con trong CAN SLIM, cạnh "Cốc tay cầm"). Chỉ hiện khi Gateway bật FEATURE_IHS.
// Bấm mã -> dòng phụ: mẫu hình mô phỏng (IhsSketch) + checklist độ chuẩn mẫu + mức giá. Mô tả, chưa kiểm định (prereg IHS-r1).
import { Fragment, useState } from "react";
import { Activity, AlertCircle, Info, RefreshCw } from "lucide-react";
import { useIhsFilter } from "../../../../hooks/useIhsFilter";
import { useTaSeries } from "../../../../hooks/useTaSeries";
import { isIhsStatus, type IhsResult } from "../../../../lib/ta-command-center/ihs/ihsTypes";
import IhsStatusBadge, { IhsKindBadge } from "./IhsStatusBadge";
import IhsChecklist from "./IhsChecklist";
import IhsSketch from "./IhsSketch";
import ScanAge from "../ScanAge";

const fmtP = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : new Intl.NumberFormat("vi-VN", { maximumFractionDigits: v >= 1000 ? 0 : 2 }).format(v));
const fmtB = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(v / 1e9)} tỷ`);

function DeepIhs({ r, onSelectTicker }: { r: IhsResult; onSelectTicker: (t: string) => void }) {
  const series = useTaSeries(r.ticker);
  const g = r.ihs;
  return (
    <div className="p-3 space-y-3 bg-black/20" data-testid="ihs-deep">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <b className="text-slate-100">{r.ticker}</b>
        <span className="text-slate-400">{r.name ?? ""}{r.sector ? ` · ${r.sector}` : ""}</span>
        <IhsStatusBadge status={r.status} title={g.statusLabel} />
        <IhsKindBadge kind={r.kind} />
        <span className="text-slate-500">{g.variant === "COMPLEX" ? "Phức hợp" : "Đơn"} · {g.patternBars} phiên · đầu sâu {g.headDepthPct ?? "—"}% · tỉ lệ thời gian {g.timeRatio ?? "—"}</span>
        <button type="button" className="ml-auto text-slate-200 underline underline-offset-2 hover:text-white" onClick={() => onSelectTicker(r.ticker)}>Mở chart →</button>
      </div>
      {series.isLoading && !series.bars.length
        ? <div className="text-[10.5px] text-slate-500 py-6 text-center">Đang tải nến…</div>
        : series.error && !series.bars.length
          ? <div className="text-[10.5px] text-rose-300 py-6 text-center">Không tải được nến của {r.ticker}.</div>
          : <IhsSketch bars={series.bars} ihs={g} ticker={r.ticker} />}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px]">
        <Fact label="Đường cổ" value={fmtP(g.neck)} />
        <Fact label="Mức phá vỡ (+3%)" value={fmtP(g.trigger)} />
        <Fact label="LAST FULL DAY" value={fmtP(g.stops?.type3)} sub={g.stops?.type3Fallback ? "không có phiên dưới cổ → đáy vai phải" : g.stops?.type3Date} />
        <Fact label="Phủ nhận mẫu" value={fmtP(g.stops?.type4 ?? g.rightShoulder.price)} />
        <Fact label="Mục tiêu chiều cao" value={fmtP(g.target)} />
        <Fact label="KL phá vỡ / TB50" value={g.breakout?.volRatio != null ? `${g.breakout.volRatio.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}×` : "—"} sub="không bắt buộc (Kibar)" />
        <Fact label="Ngày phá vỡ" value={g.breakout?.date ?? "—"} sub={g.daysSinceBreakout != null ? `${g.daysSinceBreakout} phiên trước` : undefined} />
        <Fact label="GTGD TB20" value={fmtB(r.liquidity.avgValue20)} />
      </div>
      <IhsChecklist items={g.checklist} std={g.std} />
    </div>
  );
}

function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-md border border-white/5 px-2 py-1">
      <div className="text-slate-500">{label}</div>
      <div className="text-slate-100 tabular-nums font-semibold">{value}</div>
      {sub && <div className="text-slate-500 text-[10.5px]">{sub}</div>}
    </div>
  );
}

export default function IhsFilterPanel({ onSelectTicker }: { onSelectTicker: (ticker: string) => void }) {
  const { data, error, isLoading, refresh } = useIhsFilter(true);
  const [open, setOpen] = useState<string | null>(null);
  const rows = (data?.results ?? []).filter((r) => isIhsStatus(r.status));
  return (
    <section className="ta-filter-panel rounded-xl p-3 space-y-2.5" aria-label="Vai đầu vai ngược" data-testid="ihs-panel">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[10.5px] font-bold text-slate-300 flex items-center gap-1.5">
          <Activity className="w-3 h-3 text-slate-400" /> Vai đầu vai ngược
          <span className="normal-case font-normal text-amber-300/90 border border-amber-400/30 rounded-full px-1.5" data-testid="ihs-label">{data?.evidence?.label ?? "Mô tả, chưa kiểm định"}</span>
        </h2>
        <button type="button" onClick={() => void refresh()} aria-label="Làm mới Vai đầu vai ngược" className="text-slate-400 hover:text-slate-200">
          <RefreshCw className={`w-3 h-3 ${isLoading ? "animate-spin" : ""}`} />
        </button>
      </header>
      <p className="text-[10.5px] text-slate-500 leading-relaxed flex items-start gap-1">
        <Info className="w-3 h-3 shrink-0 mt-px" />
        {data?.evidence?.reason ?? "Mẫu Vai đầu vai ngược theo quy tắc Tech Charts; chưa kiểm định lợi thế."}
        {data && <> · {data.scannedCount}/{data.universeCount} mã · <ScanAge dataAsOf={data.dataAsOf} generatedAt={data.generatedAt} /></>}
      </p>
      {error && <p className="text-[11px] text-rose-300 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> {error.message}</p>}
      {data && !rows.length && <p className="text-[11px] text-slate-400" data-testid="ihs-empty">Hôm nay không có mã nào đang hình thành hoặc phá vỡ mẫu vai đầu vai ngược.</p>}
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] tabular-nums" data-testid="ihs-table">
            <thead className="text-slate-500 text-left">
              <tr className="border-b border-white/10">
                <th className="py-1 pr-2">Mã</th><th className="pr-2">Trạng thái</th><th className="pr-2">Loại</th>
                <th className="pr-2 text-right">Giá</th><th className="pr-2 text-right">Đường cổ</th><th className="pr-2 text-right">Phá vỡ +3%</th>
                <th className="pr-2 text-right">Dừng lỗ</th><th className="pr-2 text-right">Mục tiêu</th><th className="pr-2 text-right">Độ chuẩn</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Fragment key={r.ticker}>
                  <tr className={`border-b border-white/5 cursor-pointer hover:bg-white/5 ${open === r.ticker ? "bg-white/5" : ""}`} onClick={() => setOpen((c) => (c === r.ticker ? null : r.ticker))} data-ticker={r.ticker}>
                    <td className="py-1 pr-2 font-bold text-slate-100">{r.ticker}</td>
                    <td className="pr-2"><IhsStatusBadge status={r.status} title={r.statusLabel} /></td>
                    <td className="pr-2"><IhsKindBadge kind={r.kind} /></td>
                    <td className="pr-2 text-right">{fmtP(r.metrics.close)}</td>
                    <td className="pr-2 text-right">{fmtP(r.ihs.neck)}</td>
                    <td className="pr-2 text-right">{fmtP(r.ihs.trigger)}</td>
                    <td className="pr-2 text-right text-rose-300">{fmtP(r.ihs.stops?.type3 ?? r.ihs.rightShoulder.price)}</td>
                    <td className="pr-2 text-right text-emerald-300">{fmtP(r.ihs.target)}</td>
                    <td className="pr-2 text-right">{r.ihs.std != null ? `${r.ihs.std}%` : "—"}</td>
                  </tr>
                  {open === r.ticker && (
                    <tr className="border-b border-white/5"><td colSpan={9} className="p-0"><DeepIhs r={r} onSelectTicker={onSelectTicker} /></td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[10.5px] text-slate-500">{data?.disclaimer ?? "Bộ lọc kỹ thuật để tham khảo, không phải khuyến nghị đầu tư."}</p>
    </section>
  );
}
