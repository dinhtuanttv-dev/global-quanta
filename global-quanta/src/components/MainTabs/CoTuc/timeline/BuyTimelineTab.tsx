import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { useBuyTimeline } from '../../../../hooks/useBuyTimeline';
import { useBoardQuotes } from '../../../../hooks/useBoardQuotes';
import { useDecisionStates } from '../../../../hooks/useCotucDecision';
import type { TimelineRow } from '../../../../lib/cotuc/buy-timeline';
import { ddmm, ddmmyyyy, fmtOffset, fmtPriceK, fmtRatioPct, weekdayVi } from '../../../../lib/cotuc/format';
import { buildView, conclusionOf, daysBetween, evidenceText, freshCoverage, groupByWeek, groupOf, HORIZONS, isEstimated, noNoticeYet, plainWindow, quoteView, type Tone } from '../../../../lib/cotuc/timelineView';
import { useIsMobile } from '../../KetNoiTheGioi/ui/KntgSection';

/**
 * Lịch sự kiện & khung thời gian (trước 28/12/2026: "Timeline điểm mua tối ưu"). T-282 + T-283, người dùng duyệt và mở khoá F0 ngày 28/12.
 * Vì sao đổi (T-281): bậc "gần đạt" không dự báo được, nên chỉ còn là dòng lịch theo NGÀY SỰ KIỆN, không có tỷ lệ thắng / kỳ vọng.
 * Số liệu lịch sử chỉ hiện ở mã đạt kiểm định và ghi rõ là so với VN-Index. Ngày ước tính luôn có dấu "≈". Dữ liệu nguồn không đổi.
 */
const TONE: Record<Tone, string> = { ok: 'border-emerald-400/50 bg-emerald-400/15 text-emerald-300', warn: 'border-amber-400/40 bg-amber-400/10 text-amber-300', muted: 'border-white/10 text-slate-400' };
const KIND = { DIVIDEND: 'Cổ tức', EARNINGS: 'KQKD' } as const;
const BASIS: Record<string, string> = { CONFIRMED: 'đã xác nhận', ANNOUNCED: 'đã công bố', ESTIMATED: 'ước theo chu kỳ', HISTORICAL_LAG: 'ước theo các quý trước', DEADLINE_ONLY: 'theo hạn nộp' };
type Quotes = ReturnType<typeof useBoardQuotes>['quotes'];
const STEP = 40;
const TH = 'px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 border-b border-white/10';
const TD = 'px-2 py-1.5 border-b border-white/5 align-top';
const approx = (r: TimelineRow, iso: string) => `${isEstimated(r) ? '≈' : ''}${ddmm(iso)}`;

function Chip({ tone, children, title }: { tone: Tone; children: ReactNode; title?: string }) {
  return <span title={title} className={`inline-flex whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${TONE[tone]}`}>{children}</span>;
}
function Price({ q }: { q: Quotes[string] | undefined }) {
  const v = quoteView(q);
  return (
    <span className="font-mono tabular-nums text-[12px] text-slate-200" title={v.ref ? 'Chưa khớp lệnh: giá tham chiếu' : undefined}>
      {fmtPriceK(v.price)}{v.ref && <span className="ml-1 font-sans text-[11px] text-slate-400">TC</span>}
      {v.pct !== null && <span className={`ml-1 text-[11px] ${v.pct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{v.pct >= 0 ? '+' : '−'}{Math.abs(v.pct).toFixed(2)}%</span>}
    </span>
  );
}
function EventText({ r, today }: { r: TimelineRow; today: string }) {
  return (
    <>
      <span className="text-slate-300">{r.kind === 'DIVIDEND' ? 'GDKHQ' : r.eventLabel}</span>{' '}
      <span className={`font-mono tabular-nums font-semibold text-slate-100 ${isEstimated(r) ? 'underline decoration-dashed decoration-slate-500 underline-offset-4' : ''}`} title={isEstimated(r) ? 'Ngày ước tính, có thể lệch' : undefined}>{approx(r, r.eventDate)}</span>
      <span className="text-slate-400"> · {BASIS[r.eventDateBasis] ?? r.eventDateBasis}</span>
      {noNoticeYet(r, today) && <span className="block text-amber-300">sát ngày mà chưa có công bố, nhiều khả năng sẽ lùi</span>}
    </>
  );
}
/** Số gốc của động cơ: chỉ trong phần mở rộng. Dòng chưa đạt kiểm định không có tỷ lệ thắng / kỳ vọng. */
function Detail({ r, asOf }: { r: TimelineRow; asOf: string | null }) {
  const tested = r.tier === 'VALIDATED';
  return (
    <div className="space-y-0.5 text-[11px] text-slate-400" data-testid={`timeline-detail-${r.ticker}`}>
      <div>Khung {r.windowId.toUpperCase()} · {plainWindow(r.windowLabel)}: {fmtOffset(r.entryFrom)}…{fmtOffset(r.entryTo)}, thoát {fmtOffset(r.exitOffset)} (phiên so với ngày sự kiện), tức {approx(r, r.entryFromDate)} → {approx(r, r.entryToDate)}, thoát {approx(r, r.exitDate)}.</div>
      {tested
        ? <div>Số lịch sử chỉ đo cho lệnh mua phiên cuối khung ({approx(r, r.entryToDate)}). Cận dưới 90%: {fmtRatioPct(r.netExpectancyLcb, { signed: true })}. q trong mã: {r.fdrQValue.toFixed(3)}. Đã co về 0 theo số đợt, trừ phí 0,45%.</div>
        : <div>Còn thiếu: {r.missing.length ? r.missing.join('; ') : 'chưa qua cổng kiểm định'}. Kiểm ngược tới 2024: nhóm này không hơn ngày ngẫu nhiên, nên không hiện tỷ lệ thắng.</div>}
      {asOf && <div>Quyết định tính ngày {ddmmyyyy(asOf)}.</div>}
    </div>
  );
}

export function BuyTimelineTab({ onSelectTicker, onOpenView, universe = null, className }: {
  onSelectTicker?: (ticker: string) => void; onOpenView?: (view: 'kqkd-calendar' | 'calendar-v3') => void;
  /** Danh mục đang theo dõi; null = chưa biết (không ẩn mã nào). */
  universe?: ReadonlySet<string> | null; className?: string;
}) {
  const { data, loading, error, retry } = useBuyTimeline();
  const decisions = useDecisionStates();
  const mobile = useIsMobile();
  const [kind, setKind] = useState<'ALL' | TimelineRow['kind']>('ALL');
  const [days, setDays] = useState(30);
  const [showPast, setShowPast] = useState(false);
  const [includeOutside, setIncludeOutside] = useState(false);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(STEP);

  const today = data?.today ?? '';
  const view = useMemo(() => buildView(data?.rows ?? [], today, universe, { kind, q, includeOutside }), [data, today, universe, kind, q, includeOutside]);
  const all = useMemo(() => buildView(data?.rows ?? [], today, universe, { kind: 'ALL', q: '', includeOutside: false }), [data, today, universe]);
  // Đang tìm một mã thì bỏ giới hạn ngày: người dùng muốn thấy mã đó, không phải "không có".
  const calendar = useMemo(() => view.calendar.filter((r) => q.trim() || daysBetween(today, r.eventDate) <= days), [view, today, days, q]);
  const shownCal = mobile ? calendar.slice(0, limit) : calendar;
  const weekTotal = useMemo(() => new Map(groupByWeek(calendar).map((w) => [w.key, w.rows.length])), [calendar]);
  const past = showPast ? view.past : [];
  const symbols = useMemo(() => [...new Set([...view.tested, ...shownCal, ...past].map((r) => r.ticker))], [view, shownCal, past]); // eslint-disable-line react-hooks/exhaustive-deps
  const quotes = useBoardQuotes(symbols, { flushMs: 1000 }).quotes;
  const coverage = useMemo(() => freshCoverage(decisions.states, universe), [decisions.states, universe]);
  const asOfOf = (r: TimelineRow) => (r.kind === 'DIVIDEND' ? decisions.byTicker.get(r.ticker)?.asOf ?? null : null);
  const staleOf = (r: TimelineRow) => { const a = asOfOf(r); return a && coverage && daysBetween(a, coverage.latest) >= 3 ? a : null; };

  const inWindow = all.tested.filter((r) => r.status === 'IN_WINDOW'), next = all.tested.find((r) => r.status === 'UPCOMING');
  const reset = () => { setKind('ALL'); setQ(''); setDays(9999); };
  const nothing = !view.tested.length && !calendar.length && !past.length;
  const btn = 'min-h-8 rounded-md border px-2.5 text-[11px] font-semibold max-md:min-h-10';
  const seg = (on: boolean) => `${btn} ${on ? 'border-white/30 bg-white/10 text-slate-100' : 'border-white/10 text-slate-400 hover:text-slate-200'}`;

  const ticker = (r: TimelineRow) => (
    <>
      <button type="button" onClick={() => onSelectTicker?.(r.ticker)} aria-label={`Mở hồ sơ ${r.ticker}`} className="text-left font-mono text-[13px] font-semibold hover:underline max-md:min-h-8 max-md:min-w-16" style={{ color: 'var(--q-text, #f2f5f7)' }}>{r.ticker}</button>
      <span className="block max-w-[9rem] truncate text-[11px] text-slate-400">{r.sector ?? 'chưa có ngành'}</span>
      {staleOf(r) && <span className="block text-[11px] text-amber-300">tính ngày {ddmm(staleOf(r))}</span>}
    </>
  );
  const history = (r: TimelineRow) => <span className="font-mono tabular-nums text-slate-100">{Math.round(r.winRate * r.nEvents)}/{r.nEvents} đợt</span>;
  const more = (r: TimelineRow) => (
    <button type="button" aria-expanded={open === r.id} aria-label={`Chi tiết ${r.ticker}`} onClick={() => setOpen(open === r.id ? null : r.id)} className="min-h-7 min-w-7 rounded border border-white/10 text-[13px] text-slate-300 hover:text-slate-100 max-md:min-h-10 max-md:min-w-10">{open === r.id ? '▾' : '▸'}</button>
  );
  const rowAttrs = (r: TimelineRow) => ({ 'data-testid': 'timeline-row', 'data-status': r.status, 'data-tier': r.tier, 'data-ticker': r.ticker });

  const card = (r: TimelineRow) => {
    const c = conclusionOf(r, today), tested = r.tier === 'VALIDATED';
    return (
      <div key={r.id} {...rowAttrs(r)} className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-[12px]">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">{ticker(r)}</div>
          <Price q={quotes[r.ticker]} />
          {more(r)}
        </div>
        <div className="mt-0.5 text-[11px]"><EventText r={r} today={today} /></div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
          {(tested || groupOf(r, today) !== 'CALENDAR') && <Chip tone={c.tone}>{c.text}</Chip>}
          {tested ? <span>khung {approx(r, r.entryFromDate)} → {approx(r, r.entryToDate)} · {history(r)} hơn VN-Index · {fmtRatioPct(r.netExpectancy, { signed: true })} so với VN-Index sau phí</span> : <span>{r.eventDate >= today ? `còn ${daysBetween(today, r.eventDate)} ngày · ` : ''}{evidenceText(r)}</span>}
        </div>
        {open === r.id && <div className="mt-1.5 border-t border-white/5 pt-1.5"><Detail r={r} asOf={asOfOf(r)} /></div>}
      </div>
    );
  };
  const expanded = (r: TimelineRow, span: number) => open === r.id && <tr><td colSpan={span} className="border-b border-white/5 bg-white/[0.02] px-2 py-2"><Detail r={r} asOf={asOfOf(r)} /></td></tr>;

  const testedTable = (rows: TimelineRow[], label: string) => (mobile ? <div className="space-y-1.5">{rows.map(card)}</div> : (
    <table className="w-full border-separate border-spacing-0 text-[12px]" aria-label={label}>
      <thead><tr>
        <th scope="col" className={`${TH} text-left`}>Mã · ngành</th><th scope="col" className={`${TH} text-left`}>Sự kiện</th><th scope="col" className={`${TH} text-left`}>Khung vào</th>
        <th scope="col" className={`${TH} text-right`} title="Số đợt trước mà cổ phiếu tăng hơn VN-Index sau phí; không phải số lần có lãi">Hơn VN-Index</th>
        <th scope="col" className={`${TH} text-right`} title="Trung bình mức vượt VN-Index mỗi đợt, đã trừ phí và co về 0; không phải lãi tuyệt đối">Mức vượt</th>
        <th scope="col" className={`${TH} text-right`}>Giá</th><th scope="col" className={`${TH} text-left`}>Kết luận</th><th scope="col" className={TH}><span className="sr-only">Chi tiết</span></th>
      </tr></thead>
      <tbody>{rows.map((r) => { const c = conclusionOf(r, today), tested = r.tier === 'VALIDATED'; return (
        <Fragment key={r.id}>
          <tr {...rowAttrs(r)} className="hover:bg-white/[0.03]">
            <td className={TD}>{ticker(r)}</td><td className={`${TD} text-[11px]`}><EventText r={r} today={today} /></td>
            <td className={TD}><span className="whitespace-nowrap font-mono tabular-nums text-slate-100">{approx(r, r.entryFromDate)} → {approx(r, r.entryToDate)}</span><span className="block text-[11px] text-slate-400">{plainWindow(r.windowLabel)}</span></td>
            <td className={`${TD} text-right`}>{tested ? history(r) : <span className="text-[11px] text-slate-400">{evidenceText(r)}</span>}</td>
            <td className={`${TD} text-right font-mono tabular-nums ${tested ? 'text-slate-100' : 'text-slate-500'}`}>{tested ? fmtRatioPct(r.netExpectancy, { signed: true }) : '—'}</td>
            <td className={`${TD} whitespace-nowrap text-right`}><Price q={quotes[r.ticker]} /></td><td className={TD}><Chip tone={c.tone}>{c.text}</Chip></td><td className={`${TD} text-right`}>{more(r)}</td>
          </tr>
          {expanded(r, 8)}
        </Fragment>); })}</tbody>
    </table>
  ));

  return (
    <section className={`tw-scope space-y-3 rounded-xl p-4 max-md:p-3 ${className ?? ''}`} aria-label="Lịch sự kiện và khung thời gian" data-testid="event-timeline"
      style={{ background: 'rgba(13,17,26,0.75)', border: '1px solid rgba(255,255,255,0.06)' }}>
      <header className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <h3 className="text-sm font-semibold text-slate-100">Lịch sự kiện & khung thời gian</h3>
        <span className="rounded border border-sky-400/40 px-1.5 text-[11px] font-semibold text-sky-300" title="Thống kê quá khứ, chưa được kiểm định là dùng để mua bán có lợi">MÔ TẢ, CHƯA KIỂM ĐỊNH</span>
        {data && <span className="ml-auto text-[11px] text-slate-400">hôm nay {weekdayVi(today)} {ddmm(today)}{coverage ? ` · dữ liệu tính ${ddmm(coverage.latest)}` : ''}</span>}
      </header>

      {loading && !data && <p role="status" className="text-[12px] text-slate-400">Đang tải lịch…</p>}
      {error && (
        <div role="alert" data-testid="timeline-error" className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-400/[0.06] px-3 py-2 text-[12px] text-amber-200">
          {data ? 'Không cập nhật được, đang hiện bản tải trước đó' : 'Không tải được lịch'} ({error.slice(0, 80)}).
          <button type="button" onClick={() => retry?.()} className={`${btn} border-amber-400/40 text-amber-100`}>Thử lại</button>
        </div>
      )}

      {data && (
        <>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-slate-200" data-testid="timeline-today">
            <b>Hôm nay:</b>{' '}
            {inWindow.length
              ? <>{inWindow.map((r) => `${r.ticker} (${conclusionOf(r, today).text.replace('Trong khung · ', '')})`).join(', ')} đang trong khung vào.</>
              : 'không có mã đạt kiểm định nào đang trong khung vào.'}
            {next && <span className="text-slate-400"> Gần nhất: <button type="button" onClick={() => onSelectTicker?.(next.ticker)} className="font-mono font-semibold text-slate-100 hover:underline">{next.ticker}</button>, khung mở {approx(next, next.entryFromDate)} (còn {next.sessionsToEntry} phiên).</span>}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {([['ALL', 'Mọi loại'], ['DIVIDEND', KIND.DIVIDEND], ['EARNINGS', KIND.EARNINGS]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} data-testid={`timeline-kind-${k}`} onClick={() => setKind(k)} className={seg(kind === k)}>{l}</button>)}
            <span className="mx-1 h-4 w-px bg-white/10" aria-hidden="true" />
            {HORIZONS.map(([l, n]) => <button key={n} type="button" aria-pressed={days === n} data-testid={`timeline-h-${n}`} onClick={() => { setDays(n); setLimit(STEP); }} className={seg(days === n)}>{l}</button>)}
            <button type="button" aria-pressed={showPast} data-testid="timeline-past" onClick={() => setShowPast(!showPast)} className={seg(showPast)}>Đã qua {view.past.length}</button>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Lọc mã…" aria-label="Lọc theo mã"
              className="ml-auto min-h-8 w-28 max-md:ml-0 max-md:flex-1 rounded-md border border-white/10 bg-black/30 px-2 font-mono text-[12px] text-slate-200 placeholder:text-slate-500 focus:border-white/40 focus:outline-none max-md:min-h-10" />
          </div>

          {data.rows.length === 0 && <p data-testid="timeline-empty" className="text-[12px] text-slate-400">Nguồn chưa có dòng nào cho hôm nay.</p>}
          {data.rows.length > 0 && nothing && <p data-testid="timeline-empty" className="text-[12px] text-slate-400">Không có dòng nào khớp bộ lọc. <button type="button" onClick={reset} className={`${btn} border-white/20 text-slate-200`}>Xoá lọc</button></p>}

          {view.tested.length > 0 && (
            <div data-testid="timeline-tested">
              <h4 className="mb-1 text-[12px] font-semibold text-slate-200">Đạt kiểm định lịch sử <span className="font-normal text-slate-400">· {view.tested.length} mã</span></h4>
              {testedTable(view.tested, 'Mã đạt kiểm định lịch sử')}
              <p className="mt-1 text-[11px] text-slate-400">Đạt ngưỡng thống kê trong quá khứ, nhưng kiểm ngược tới 2024 chưa chứng minh được là hơn mua mã đó vào một ngày bất kỳ. Không phải khuyến nghị.</p>
            </div>
          )}

          {calendar.length > 0 && (
            <div data-testid="timeline-calendar">
              <h4 className="mb-1 text-[12px] font-semibold text-slate-200">Lịch sự kiện <span className="font-normal text-slate-400">· {calendar.length} sự kiện{q.trim() ? '' : days < 9999 ? ` trong ${days} ngày` : ''}</span></h4>
              <p className="mb-1.5 text-[11px] text-slate-400">Chỉ gồm mã có khung thời gian lịch sử, để theo dõi, không phải điểm mua. Lịch đủ mã:{' '}
                <button type="button" onClick={() => onOpenView?.('kqkd-calendar')} className="text-slate-200 underline underline-offset-2">Lịch công bố KQKD</button>,{' '}
                <button type="button" onClick={() => onOpenView?.('calendar-v3')} className="text-slate-200 underline underline-offset-2">Lịch sự kiện cổ tức</button>.</p>
              {groupByWeek(shownCal).map((w) => (
                <div key={w.key} className="mb-2" data-testid="timeline-week">
                  <div className="rounded bg-white/[0.04] px-2 py-1 text-[11px] font-semibold text-slate-300">Tuần {ddmm(w.key)}–{ddmm(w.end)} <span className="font-normal text-slate-400">· {weekTotal.get(w.key)} sự kiện</span></div>
                  {mobile ? <div className="mt-1.5 space-y-1.5">{w.rows.map(card)}</div> : (
                    <table className="w-full table-fixed border-separate border-spacing-0 text-[12px]" aria-label={`Sự kiện tuần ${ddmm(w.key)}`}>
                      <colgroup><col style={{ width: '15%' }} /><col style={{ width: '43%' }} /><col style={{ width: '22%' }} /><col style={{ width: '15%' }} /><col style={{ width: '5%' }} /></colgroup>
                      <thead className="sr-only"><tr><th scope="col">Mã</th><th scope="col">Sự kiện</th><th scope="col">Bằng chứng</th><th scope="col">Giá</th><th scope="col">Chi tiết</th></tr></thead>
                      <tbody>{w.rows.map((r) => (
                        <Fragment key={r.id}>
                          <tr {...rowAttrs(r)} className="hover:bg-white/[0.03]">
                            <td className={TD}>{ticker(r)}</td><td className={`${TD} text-[11px]`}><EventText r={r} today={today} /><span className="text-slate-400"> · còn {daysBetween(today, r.eventDate)} ngày</span></td>
                            <td className={`${TD} text-[11px] text-slate-400`}>{evidenceText(r)}</td><td className={`${TD} whitespace-nowrap text-right`}><Price q={quotes[r.ticker]} /></td><td className={`${TD} text-right`}>{more(r)}</td>
                          </tr>
                          {expanded(r, 5)}
                        </Fragment>))}</tbody>
                    </table>
                  )}
                </div>
              ))}
              {shownCal.length < calendar.length && <button type="button" data-testid="timeline-more" onClick={() => setLimit(limit + STEP)} className={`${btn} w-full border-white/10 text-slate-300`}>Hiện thêm (còn {calendar.length - shownCal.length})</button>}
            </div>
          )}

          {past.length > 0 && <div data-testid="timeline-past-list"><h4 className="mb-1 text-[12px] font-semibold text-slate-300">Đã qua khung vào <span className="font-normal text-slate-400">· {past.length} dòng</span></h4>{testedTable(past, 'Dòng đã qua khung vào')}</div>}

          {data.stale && (
            <p role="status" className="text-[11px] text-amber-300" data-testid="buy-timeline-stale">
              Đang dùng bản lưu gần nhất (dữ liệu {data.asOf.decisions ? ddmmyyyy(new Date(Date.parse(data.asOf.decisions) + 7 * 3_600_000).toISOString()) : '—'}{data.ageSessions != null ? `, ${data.ageSessions} phiên trước` : ''}). Trạng thái và số phiên đã tính lại theo hôm nay.
            </p>
          )}
          <div className="space-y-0.5 border-t border-white/5 pt-2 text-[11px] text-slate-400" data-testid="timeline-note">
            {coverage && <p>Quyết định cổ tức: {coverage.fresh}/{coverage.total} mã được tính ngày {ddmm(coverage.latest)}. Mã còn lại chưa đủ lịch sử hoặc chưa được tính lại.</p>}
            {view.outside.length > 0 && <p>{view.outside.length} dòng thuộc mã đã rời danh mục theo dõi, số liệu có thể cũ{includeOutside ? ' (đang hiện)' : ''}. <button type="button" data-testid="timeline-outside" aria-pressed={includeOutside} onClick={() => setIncludeOutside(!includeOutside)} className="text-slate-200 underline underline-offset-2">{includeOutside ? 'Ẩn đi' : 'Vẫn hiện'}</button></p>}
            {data.dropped > 0 && <p>{data.dropped} dòng sai định dạng từ nguồn đã bị bỏ.</p>}
            <p>Dấu ≈ là ngày ước tính. Ngày công bố KQKD thường lệch 1–3 phiên; GDKHQ ước tính có thể lệch nhiều tuần. Phiên giao dịch tính theo lịch nghỉ.</p>
          </div>
        </>
      )}
    </section>
  );
}

export default BuyTimelineTab;
