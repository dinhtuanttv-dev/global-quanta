import { useRef, useState } from "react";
import RetryAlert from "./RetryAlert";
import { useMacroLive, useMacroSeries } from "./useMacroData";
import { PULSE_TILES, buildPulseTiles, factorCoverage, fmtDay, fmtDelta, fmtPct, fmtPeriod, fmtValue, provenanceRows, releaseNote, sparkPath, type MacroLiveResponse, type MacroLiveSeries, type MacroSeriesResponse, type PulseTile } from "./macroHubData";

function Tile({ t, l, asOf, liveDown }: { t: PulseTile; l?: MacroLiveSeries; asOf?: string; liveDown?: boolean }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const path = sparkPath(t.points);
  const note = releaseNote(l);
  const live = l?.live && l.live.closedPeriod === t.period ? l.live : null;
  // MV-L1: chấm "hiện tại" ở mép phải đường (cùng thang min–max với chuỗi tháng)
  const vals = t.points.map((p) => p.value);
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const liveY = live ? Math.min(30, Math.max(2, 32 - 2 - ((live.value - lo) / span) * 28)).toFixed(1) : null;
  return (
    <article className={`ta-card-2 min-w-0 p-3 ${note?.late ? "border-amber-400/35" : ""}`} style={{ minHeight: 132 }} data-testid={`pulse-${t.id}`}
      onKeyDown={(e) => { if (open && e.key === "Escape") { e.stopPropagation(); setOpen(false); btn.current?.focus(); } }}>
      {/* T-039 PR-06: tên không bị cắt thành "…" trên 390px — dòng tiêu đề được xuống hàng. */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <h4 className="flex min-w-0 items-center gap-1 text-[12px] font-semibold text-slate-100"><span className="break-words" data-testid={`pulse-label-${t.id}`}>{t.label}</span>
          <button ref={btn} type="button" aria-expanded={open} aria-controls={open ? `pulse-prov-${t.id}` : undefined} aria-label={`Nguồn gốc ${t.label}`} data-testid={`pulse-prov-btn-${t.id}`}
            onClick={() => setOpen((v) => !v)} className="shrink-0 rounded-full px-1 text-[11px] font-normal text-slate-400 hover:text-q-text">ⓘ</button></h4>
        {note ? <span className={`shrink-0 rounded px-1.5 text-[11px] ${note.late ? "bg-amber-950/60 text-amber-200" : "text-slate-500"}`} title={note.title} data-testid={`pulse-release-${t.id}`}>{note.text}</span>
          : <span className="shrink-0 text-[11px] text-slate-500">{t.sub}</span>}
      </div>
      <p className="mt-1.5 tabular-nums" style={{ fontSize: 22, fontWeight: 300, letterSpacing: "-0.02em", color: "var(--q-text)" }}>{fmtValue(t.value, t.digits)}{t.unit && <span className="ml-0.5 text-xs font-normal text-slate-400">{t.unit}</span>}</p>
      <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] tabular-nums">
        <span className="text-slate-300" title="So với tháng trước">{fmtDelta(t.delta, t.deltaUnit)}</span>
        <span className={t.stale ? "rounded bg-amber-950/60 px-1 text-amber-200" : "text-slate-500"} title={`${t.sub} · tháng đã đóng`}>{t.stale ? `cũ · ${fmtPeriod(t.period)}` : fmtPeriod(t.period)}</span>
      </div>
      {live && <p className="mt-1 flex items-baseline justify-between gap-2 text-[11px] tabular-nums" data-testid={`pulse-live-${t.id}`} title={`${live.source} · so với cuối tháng ${fmtPeriod(live.closedPeriod)}`}>
        <span className="text-slate-400">Hiện tại <b className="font-mono font-semibold text-q-text">{fmtValue(live.value, t.digits)}</b> <span className="text-slate-500">· {fmtDay(live.date)}</span></span>
        <span className="font-mono text-slate-300">{fmtPct(live.vsClosePct)}</span>
      </p>}
      {!live && l?.liveError && <p className="mt-1 text-[11px] text-amber-200" data-testid={`pulse-live-error-${t.id}`} title={l.liveError}>Giá ngày chưa lấy được — đang hiện tháng đã đóng</p>}
      {!live && !l?.liveError && liveDown && <p className="mt-1 text-[11px] text-slate-500" data-testid={`pulse-live-down-${t.id}`}>Chưa có giá ngày</p>}
      {open && <dl id={`pulse-prov-${t.id}`} data-testid={`pulse-prov-${t.id}`} className="mt-2 space-y-0.5 rounded-lg border border-white/10 bg-white/[0.03] p-2 text-[11px]">
        {provenanceRows(t, l, asOf).map((r) => <div key={r.k} className="flex gap-2"><dt className="w-24 shrink-0 text-slate-500">{r.k}</dt><dd className={r.warn ? "text-amber-200" : "text-slate-300"}>{r.v}</dd></div>)}
      </dl>}
      {path && <svg viewBox="0 0 120 32" preserveAspectRatio="none" className="mt-2 h-8 w-full" role="img" aria-label={`${t.label}: ${t.points.length} tháng gần nhất`}>
        <polyline points={path} fill="none" stroke="rgba(242,245,247,0.82)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {liveY !== null && <circle cx="118" cy={liveY} r="2.4" fill="#f8fafc" stroke="rgba(242,245,247,0.5)" strokeWidth="1.2" vectorEffect="non-scaling-stroke"><title>Hiện tại</title></circle>}
      </svg>}
    </article>
  );
}

/** T41-2: khung giữ chỗ cho chỉ số chưa có số liệu — không ước lượng, không ẩn; ghi độ phủ thật từ phản hồi. */
function EmptyTile({ id, label, sub, row }: { id: string; label: string; sub: string; row?: MacroSeriesResponse["series"][number] }) {
  const why = !row ? "Gateway không trả chuỗi này" : row.n === 0 ? "Nguồn chưa có số liệu tự động" : `Có ${row.n} điểm nhưng chưa có kỳ trong 25 tháng gần nhất`;
  return (
    <article className="ta-card-2 min-w-0 p-3" style={{ minHeight: 132 }} data-testid={`pulse-empty-${id}`} aria-label={`${label}: chưa có số liệu kỳ này`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <h4 className="text-[12px] font-semibold text-slate-100">{label}</h4>
        <span className="text-[11px] text-slate-500">{sub}</span>
      </div>
      <p className="mt-3 text-[12px]" style={{ color: "var(--q-text-2)" }}>Chưa có số liệu kỳ này</p>
      <p className="mt-1 text-[11px]" style={{ color: "var(--q-text-3)" }}>{why}. Không ước lượng thay thế.</p>
    </article>
  );
}

/** Nhịp vĩ mô: giá trị tháng đã đóng của các biến có số liệu thật + 24 tháng gần nhất. Tô màu trung tính: tăng/giảm tự nó không phải tốt/xấu. */
export default function MacroPulse() {
  const { data, error, isLoading, mutate } = useMacroSeries();
  const { data: liveDoc, error: liveErr, mutate: mutateLive } = useMacroLive();
  const liveSeries = liveDoc && typeof liveDoc === "object" && "series" in liveDoc ? liveDoc.series : undefined;
  const overdue = liveDoc && Array.isArray(liveDoc.overdue) ? liveDoc.overdue : [];
  const tiles = buildPulseTiles(data);
  const cover = factorCoverage(data);
  return (
    <section aria-labelledby="mh-pulse" className="scroll-mt-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="mh-pulse" className="text-xs font-semibold text-slate-100">Nhịp vĩ mô</h3>
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {overdue.length > 0 && <span className="text-[11px] text-amber-200" role="status" data-testid="pulse-overdue">{overdue.length} nguồn chậm công bố: {overdue.map((o) => `${o.nameVi} kỳ ${fmtPeriod(o.nextPeriod)} (${o.overdueDays} ngày)`).join(" · ")}</span>}
          {data && <span className="text-[11px] text-slate-500" data-testid="pulse-coverage">Có số liệu tự động {cover.have}/{cover.total} biến · số chính là tháng đã đóng{liveSeries ? ", dòng “Hiện tại” là giá ngày mới nhất" : ""}</span>}
        </span>
      </div>
      {/* T41-2: lỗi = GlassAlert + Thử lại (gọi lại đúng khoá); còn bộ đệm thì nói rõ đang hiện dữ liệu lần trước. */}
      {error && !data && <RetryAlert testId="pulse-error" title="Không tải được số liệu tháng" detail={error.message} onRetry={() => mutate?.()} />}
      {error && data && <RetryAlert testId="pulse-refresh-error" title="Không cập nhật được số tháng — đang hiện dữ liệu lần trước" detail={error.message} onRetry={() => mutate?.()} />}
      {liveErr && !liveDoc && <div className="mb-2"><RetryAlert testId="pulse-live-failed" title={`Không tải được giá ngày: ${liveErr.message}.${tiles.length > 0 ? " Số tháng đã đóng vẫn hiện bình thường." : ""}`} onRetry={() => mutateLive?.()} /></div>}
      {isLoading && !data && <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 2xl:grid-cols-6" aria-busy="true">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-28 animate-pulse rounded-lg bg-white/[0.04]" />)}</div>}
      {/* T41-2: khi đã có tài liệu, luôn giữ đủ 6 khung theo thứ tự cố định; chỉ số thiếu ghi "Chưa có số liệu kỳ này" + độ phủ. */}
      {data && <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 2xl:grid-cols-6">{PULSE_TILES.map((def) => {
        const t = tiles.find((x) => x.id === def.id);
        return t ? <Tile key={def.id} t={t} l={liveSeries?.[def.id]} asOf={data.asOf} liveDown={!!liveErr && !liveDoc} />
          : <EmptyTile key={def.id} id={def.id} label={def.label} sub={def.sub} row={data.series.find((s) => s.id === def.id)} />;
      })}</div>}
      {cover.missing.length > 0 && <p className="mt-2 text-[11px] leading-relaxed text-slate-500" data-testid="pulse-missing">Chưa có nguồn mở cập nhật tự động: {cover.missing.join(", ")}. Các biến này không được ước lượng thay thế.</p>}
    </section>
  );
}
