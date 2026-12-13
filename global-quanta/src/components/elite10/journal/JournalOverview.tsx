// Nhật ký (J5 + J6): tổng quan kết quả, đường lãi lỗ tích luỹ, kỷ luật theo quy tắc tự đặt, từng vòng giao dịch và MAE / MFE.
// Dưới 30 vòng đã đóng: chỉ hiện số lượng, không hiện tỷ lệ thắng, kỳ vọng hay hệ số lợi nhuận (mẫu quá nhỏ để các tỷ lệ đó có nghĩa).
import { useState } from "react";
import { getOhlcv } from "../../../services/marketDataClient";
import { MIN_TRADES_FOR_RATES, equityCurve, excursion, type Episode, type Excursion, type JournalStats, type RuleReport } from "../../../lib/quant-core/journal";
import { EVIDENCE_VI } from "../../../lib/quant-core/phaseCore/evidence";
import { fmtDateVi, fmtNum, fmtPct, fmtVnd } from "./useJournal";

function Tile({ label, value, sub, testId }: { label: string; value: string; sub?: string; testId?: string }) {
  return (
    <div className="rounded-md border border-white/10 bg-white/[0.02] p-2" data-testid={testId}>
      <p className="text-[11px] font-semibold text-slate-500">{label}</p>
      <p className="font-mono text-[15px] font-bold text-slate-100">{value}</p>
      {sub && <p className="text-[11px] text-slate-500">{sub}</p>}
    </div>
  );
}

function Sparkline({ points }: { points: { date: string; equity: number }[] }) {
  if (points.length < 2) return <p className="text-[12px] text-slate-500">Cần ít nhất 2 ngày chốt lãi lỗ để vẽ đường tích luỹ.</p>;
  const w = 320, h = 64;
  const ys = [0, ...points.map((p) => p.equity)];
  const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const x = (i: number) => (i / (points.length - 1)) * w;
  const y = (v: number) => h - ((v - lo) / span) * h;
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.equity).toFixed(1)}`).join(" ");
  const last = points[points.length - 1].equity;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full max-w-md" role="img" aria-label={`Lãi lỗ tích luỹ, hiện ${fmtVnd(last)}`} data-testid="journal-equity">
      <line x1={0} x2={w} y1={y(0)} y2={y(0)} stroke="currentColor" className="text-white/15" strokeDasharray="3 3" />
      <path d={d} fill="none" strokeWidth={1.5} className={last >= 0 ? "stroke-emerald-400" : "stroke-rose-400"} />
    </svg>
  );
}

const pnlInk = (v: number) => (v > 0 ? "text-emerald-300" : v < 0 ? "text-rose-300" : "text-slate-300");

export default function JournalOverview({ episodes, stats, rules }: { episodes: Episode[]; stats: JournalStats; rules: RuleReport }) {
  const [exc, setExc] = useState<Record<string, Excursion | null>>({});
  const [excBusy, setExcBusy] = useState(false);
  const [excErr, setExcErr] = useState<string | null>(null);
  const curve = equityCurve(episodes);
  const recent = episodes.slice().sort((a, b) => (b.exitDate ?? "9999").localeCompare(a.exitDate ?? "9999") || b.entryDate.localeCompare(a.entryDate)).slice(0, 50);
  const enough = stats.enough;

  /** MAE / MFE: tải nến danh nghĩa (chưa điều chỉnh) của tối đa 20 vòng gần nhất — cùng thước với giá khớp trong file. */
  const loadExcursion = async () => {
    setExcBusy(true); setExcErr(null);
    const target = recent.slice(0, 20);
    const byTicker = new Map<string, Episode[]>();
    for (const e of target) byTicker.set(e.ticker, [...(byTicker.get(e.ticker) ?? []), e]);
    const out: Record<string, Excursion | null> = {};
    let failed = 0;
    for (const [ticker, list] of byTicker) {
      const from = list.reduce((m, e) => (e.entryDate < m ? e.entryDate : m), list[0].entryDate);
      try {
        const r = await getOhlcv(ticker, { from, adjusted: false });
        for (const e of list) out[e.key] = excursion(e, r.bars);
      } catch { failed++; for (const e of list) out[e.key] = null; }
    }
    setExc(out); setExcBusy(false);
    if (failed) setExcErr(`Không tải được giá của ${failed} mã.`);
  };

  if (!episodes.length) return <p className="text-[12px] text-slate-400" data-testid="journal-overview-empty">Chưa có lệnh nào. Vào mục Lệnh để nhập sổ lệnh.</p>;

  return (
    <div className="space-y-3" data-testid="journal-overview">
      <p className="text-[11px] text-slate-500">Mức bằng chứng: {EVIDENCE_VI.MO_TA} — thống kê từ lệnh của chính bạn, không phải kiểm định.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile label="Vòng đã đóng" value={String(stats.n)} sub={`${stats.nOpen} vòng đang mở`} testId="journal-n" />
        <Tile label="Lãi lỗ đã chốt" value={fmtVnd(stats.totalPnl)} sub={`phí ${fmtVnd(stats.totalFees)} · thuế ${fmtVnd(stats.totalTaxes)}`} />
        <Tile label="Sụt giảm lớn nhất" value={fmtVnd(stats.maxDrawdown)} sub="trên lãi lỗ đã chốt" />
        <Tile label="Giữ trung bình" value={stats.avgHoldingDays == null ? "—" : `${fmtNum(stats.avgHoldingDays, 1)} ngày`} />
        {enough ? (
          <>
            <Tile label="Tỷ lệ thắng" value={fmtPct(stats.winRate)} sub={`${stats.wins} thắng · ${stats.losses} thua`} testId="journal-winrate" />
            <Tile label="Kỳ vọng mỗi vòng" value={fmtVnd(stats.expectancy)} />
            <Tile label="Hệ số lợi nhuận" value={fmtNum(stats.profitFactor)} sub="tổng lãi / tổng lỗ" />
            <Tile label="R trung bình" value={stats.avgR == null ? "—" : `${fmtNum(stats.avgR)}R`} sub={`${stats.nR} vòng có cắt lỗ`} />
          </>
        ) : (
          <div className="col-span-2 rounded-md border border-white/10 p-2 text-[12px] text-slate-400 sm:col-span-4" data-testid="journal-not-enough">
            Có {stats.n} vòng đã đóng ({stats.wins} thắng, {stats.losses} thua). Tỷ lệ thắng, kỳ vọng và hệ số lợi nhuận chỉ hiện khi đủ {MIN_TRADES_FOR_RATES} vòng — mẫu nhỏ hơn thì các tỷ lệ này dao động quá mạnh để dựa vào.
          </div>
        )}
      </div>

      <div className="rounded-lg border border-white/10 p-2">
        <p className="mb-1 text-[12px] font-semibold text-slate-200">Lãi lỗ tích luỹ theo ngày chốt</p>
        <Sparkline points={curve} />
      </div>

      <div className="rounded-lg border border-white/10 p-2 text-[12px] text-slate-300" data-testid="journal-rules">
        <p className="mb-1 text-[12px] font-semibold text-slate-200">Kỷ luật theo quy tắc bạn đặt</p>
        {rules.checked ? (
          <p>{rules.clean}/{rules.checked} vòng đã đóng giữ đủ quy tắc{rules.checked >= MIN_TRADES_FOR_RATES && rules.adherence != null ? ` (${fmtPct(rules.adherence, 0)})` : ""}.
            {" "}Thiếu cắt lỗ: {rules.counts.NO_STOP} · rủi ro quá mức: {rules.counts.RISK_TOO_BIG} · bình quân giá xuống: {rules.counts.AVERAGING_DOWN} · quá số vị thế: {rules.counts.TOO_MANY_POSITIONS} · cắt lỗ muộn: {rules.counts.SOLD_BELOW_STOP}.</p>
        ) : <p>Chưa có vòng nào đóng để đối chiếu.</p>}
      </div>

      <div className="overflow-x-auto rounded-lg border border-white/10 p-2">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] font-semibold text-slate-200">Các vòng giao dịch gần nhất</p>
          <button type="button" className="min-h-[28px] rounded border border-white/15 px-2 text-[12px] text-slate-200 hover:border-white/30 disabled:opacity-50" disabled={excBusy} onClick={() => void loadExcursion()} data-testid="journal-mae-load">
            {excBusy ? "Đang tải giá…" : "Tính MAE / MFE (20 vòng)"}
          </button>
        </div>
        {excErr && <p className="text-[12px] text-amber-300">{excErr}</p>}
        <table className="w-full text-[12px] text-slate-300">
          <thead><tr className="text-left text-[11px] text-slate-500"><th>Mã</th><th>Vào</th><th>Ra</th><th className="text-right">Lãi lỗ</th><th className="text-right">%</th><th className="text-right">R</th><th className="text-right">MAE / MFE</th><th>Ghi chú</th></tr></thead>
          <tbody>
            {recent.map((e) => {
              const v = rules.byEpisode.get(e.key) ?? [];
              const x = exc[e.key];
              return (
                <tr key={e.key} className="border-t border-white/5 align-top" data-testid="journal-episode">
                  <td className="py-1 pr-2 font-semibold text-slate-100">{e.ticker}</td>
                  <td className="pr-2 font-mono">{fmtDateVi(e.entryDate)}</td>
                  <td className="pr-2 font-mono">{e.status === "open" ? `Đang mở ${e.openQty.toLocaleString("vi-VN")}` : fmtDateVi(e.exitDate)}</td>
                  <td className={`pr-2 text-right font-mono ${pnlInk(e.realizedPnl)}`}>{fmtVnd(e.realizedPnl)}</td>
                  <td className="pr-2 text-right font-mono">{fmtPct(e.returnPct)}</td>
                  <td className="pr-2 text-right font-mono">{e.rMultiple == null ? "—" : fmtNum(e.rMultiple)}</td>
                  <td className="pr-2 text-right font-mono">{x === undefined ? "" : x === null ? "—" : `${fmtPct(x.maePct)} / ${fmtPct(x.mfePct)}`}</td>
                  <td className="text-[11px] text-slate-400">
                    {e.setup && <span className="mr-1 text-slate-300">{e.setup}</span>}
                    {v.map((r) => <span key={r.code} className="mr-1 block text-rose-300">{r.textVi}</span>)}
                    {e.warnings.map((w, i) => <span key={`${w.code}${i}`} className="mr-1 block text-amber-300">{w.textVi}</span>)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
