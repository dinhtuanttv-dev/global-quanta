import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { useRadarModel } from '../../hooks/useRadarModel';
import { useWatchlists } from '../../hooks/useWatchlists';
import { useSmartNews } from '../../hooks/useSmartNews';
import { CORE_MIN, type ScoredTicker } from '../../lib/radarModel';
import { layoutRadar, arcPath, placeRingLabels, polar, radiusForScore, CX, CY, R_MAX, VIEW_W, VIEW_H, type LayoutNode } from '../../lib/radarLayout';
import Card, { AiChip } from './Card';
import { useRadarHistory } from '../../hooks/useRadarHistory';
import { previousSnapshot, radarEvents, scoreTrails, toSnapItems, type RadarEvent, type SnapItem } from '../../lib/radarHistory';
import { browserNotify, vnToday } from '../../lib/priceAlerts';
import { CONVERGENCE_LABELS } from '../../types';
import { useRadarSignals } from '../../hooks/useRadarSignals';
import type { RadarSignalItem, RadarSignals } from '../../services/marketDataClient';
import { buyTimingFreshness } from '../../hooks/useGatewayBuyTimeline';
import { useEliteTiming } from '../../hooks/elite10/useEliteTiming';
// BỘ NÃO THỜI ĐIỂM CT3 (20/11/2026, quyết định Q2): tiêu chí 6 giữ nguyên; vòng phụ đứt nét cho cửa sổ cổ tức W1–W5 (MÔ TẢ) để khớp với tiêu chí 6.
import { useTimingBrain } from '../../hooks/elite10/useTimingBrain';
import { laneOf, W_LANE_NOTE } from '../../lib/timing-brain';
import { buyWindowEvents, pickRadarBuyRows, upcomingBuyChips, SOON_SESSIONS, CHIP_SESSIONS, RADAR_CRITERIA_VERSION, type RadarBuyInfo, type RadarBuyRing } from '../../lib/radarTimeline';
import { fmtOffset, fmtRatioPct } from '../../lib/cotuc/format';
import { newsInfoByTicker, rimTone } from '../../lib/newsSignals';
import { ELITE_HL_LIST_ID, setRadarSource, useRadarSource } from '../../lib/radarSource';

// ELITE COMMAND RADAR — ★ Danh mục được chọn, chấm hội tụ 6 tiêu chí bằng dữ liệu thật.
//   Góc = nhóm ngành · Bán kính = điểm hội tụ (tâm = 6/6, vùng vàng = Core ≥ 4/6) · Kích thước = Smart Score
//   Ký hiệu = trạng thái (🛡 ổn định / ⚡ bứt phá / ⚠ cảnh báo) · Viền = cảm xúc tin 3 ngày · Vòng nhấp nháy = tin quan trọng trong 24 giờ.
// Lịch sử (kho Gateway trên Railway — RD-1 20/11/2026): ảnh chụp mỗi ngày giao dịch -> vệt chuyển động 5 ngày, thanh tua lại, sự kiện radar (vào/ra Core…).
// Lớp tín hiệu dòng tiền (giai đoạn 3): ◆ Stealth 20 (tín hiệu duy nhất đã qua kiểm định có lợi thế, kèm bằng chứng),
// ý đồ IFE (chỉ tham khảo — chưa có lợi thế), xác suất mô hình thích ứng (chỉ khi mô hình đạt kiểm định).
// Lớp ⏱ Điểm mua (Timeline tab Cổ tức): CHỈ mã đang có trên Radar — vòng quanh chấm (xanh = trong vùng mua, vàng = ≤ 5 phiên,
// nét đứt = gần đạt kiểm định), dòng tooltip, khối giải trình, dải "điểm mua 10 phiên tới", sự kiện + thông báo (chỉ bậc đạt
// kiểm định), bộ lọc "chỉ mã có điểm mua". Mã trong Timeline mà không có trên Radar KHÔNG được đưa vào.
// Màu: chuẩn kính dùng chung (.q-glass — tab Tổng quan / Kỹ thuật): nhấn trắng đơn sắc (Core, điều khiển), xanh ngọc = bứt phá,
// xanh lá / đỏ (tăng/giảm, tin tốt/xấu), vàng CHỈ cho cảnh báo / sắp tới hạn.
// RD-R1 (06/12/2026, docs/radar-upgrade/01): chữ trên radar là lớp HTML 11px phủ lên SVG (SVG chỉ còn hình) — trước đó chữ SVG co còn 4,5–6,4px.

const UP = '#34d399', DOWN = '#fb7185', AMBER = '#f59e0b', CYAN = '#9fb4c4';
/** Core = màu nhấn của chuẩn kính (trắng), bứt phá = xanh ngọc kính — vàng chỉ còn cho cảnh báo. */
const CORE_C = '#f2f5f7', MINT = '#8ce0cd';
const STATE_GLYPH: Record<string, string> = { stable: '🛡', breakout: '⚡', caution: '⚠' };
const SHORT_GROUP: Record<string, string> = {
  'Xây dựng & Vật liệu': 'XD & VL', 'Công nghệ & Viễn thông': 'CN & VT', 'Nguyên vật liệu': 'Nguyên liệu',
  'Bất động sản': 'BĐS', 'Chưa phân nhóm': 'Khác',
};
const groupLabel = (g: string) => SHORT_GROUP[g] ?? g;
/** Lề ngang của khung SVG cho nhãn nhóm ngành ở mép trái/phải (RD-R1: 56 -> 66 vì nhãn nay là chữ thật 11px, tên dài xuống 2 dòng). */
const PAD_X = 66;
const W_TOT = VIEW_W + 2 * PAD_X;
/** Vị trí % của một điểm toạ độ radar trên lớp chữ HTML (khớp viewBox, co giãn cùng SVG). */
const at = (x: number, y: number, anchor: 'start' | 'middle' | 'end' = 'middle', v: 'middle' | 'top' = 'middle'): CSSProperties => ({
  left: `${((x + PAD_X) / W_TOT) * 100}%`, top: `${(y / VIEW_H) * 100}%`,
  transform: `translate(${anchor === 'start' ? '0' : anchor === 'end' ? '-100%' : '-50%'}, ${v === 'top' ? '0' : '-50%'})`,
});
const pct = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`);

function Evidence({ x }: { x: ScoredTicker }) {
  const lack = Math.max(0, CORE_MIN - x.score);
  return (
    <div className="mt-2 rounded-lg p-2.5" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
      <div className="flex items-baseline justify-between mb-1.5">
        <div className="text-[11px] tracking-wider text-slate-500 font-semibold">GIẢI TRÌNH HỘI TỤ — VÌ SAO TIN MÃ NÀY</div>
        <div className="font-mono text-[11px] font-semibold text-q-text">{x.score}/6</div>
      </div>
      <div className="text-[13px] font-semibold text-slate-100 mb-1.5">
        {x.ticker}
        <span className="ml-1.5 text-[11px] font-normal text-slate-500">{x.item?.companyName ?? ''}</span>
      </div>
      <ul className="space-y-1">
        {x.evidence.map((e) => (
          <li key={e.label} className="flex gap-1.5 text-[11px] leading-snug">
            <span className="w-3 shrink-0 text-center font-semibold" style={{ color: e.status === 'pass' ? UP : e.status === 'fail' ? DOWN : '#64748b' }}
              aria-label={e.status === 'pass' ? 'đạt' : e.status === 'fail' ? 'không đạt' : 'chưa có dữ liệu'}>
              {e.status === 'pass' ? '✓' : e.status === 'fail' ? '✗' : '…'}
            </span>
            <span className={e.status === 'pass' ? 'text-slate-200' : 'text-slate-500'}>
              <b className="font-medium">{e.label}</b> — {e.text}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-1.5 text-[11px] text-slate-400">
        {x.score >= CORE_MIN ? <>Đang ở <b className="text-q-text">Core</b>.</> : <>Còn thiếu <b className="text-q-text">{lack}</b> tiêu chí để vào Core.</>}
      </div>
    </div>
  );
}

const fmtDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const NOTIFY_KINDS = new Set(['enter_core', 'leave_core', 'stealth_on', 'turn_caution']);
const NOTIFIED_KEY = 'gq.radar.notified';
const BUY_ONLY_KEY = 'gq.radar.buyOnly';

/** Thông báo vào vùng mua / sắp tới vùng mua — mỗi vùng mua một lần (khoá gắn ngày bắt đầu vùng mua). */
function notifyBuyEvents(events: ReturnType<typeof buyWindowEvents>) {
  if (!events.length) return;
  let seen: string[] = [];
  try { seen = JSON.parse(window.localStorage.getItem(NOTIFIED_KEY) ?? '[]'); } catch { /* bỏ qua */ }
  const fresh = events.filter((e) => !seen.includes(e.notifyKey));
  if (!fresh.length) return;
  for (const e of fresh) browserNotify('ELITE COMMAND RADAR · ⏱ Điểm mua', e.text, `radar-${e.notifyKey}`);
  try { window.localStorage.setItem(NOTIFIED_KEY, JSON.stringify([...seen, ...fresh.map((e) => e.notifyKey)].slice(-300))); } catch { /* bỏ qua */ }
}

/** Thông báo trình duyệt cho sự kiện quan trọng — mỗi (ngày, mã, loại) một lần. */
function notifyEvents(date: string, events: RadarEvent[]) {
  let seen: string[] = [];
  try { seen = JSON.parse(window.localStorage.getItem(NOTIFIED_KEY) ?? '[]'); } catch { /* bỏ qua */ }
  const fresh = events.filter((e) => NOTIFY_KINDS.has(e.kind) && !seen.includes(`${date}|${e.kind}|${e.ticker}`));
  if (!fresh.length) return;
  for (const e of fresh) browserNotify('ELITE COMMAND RADAR', e.text, `radar-${date}-${e.kind}-${e.ticker}`);
  try { window.localStorage.setItem(NOTIFIED_KEY, JSON.stringify([...seen, ...fresh.map((e) => `${date}|${e.kind}|${e.ticker}`)].slice(-300))); } catch { /* bỏ qua */ }
}

const VIOLET = '#c9d1d8';
const pctNum = (v: number | null | undefined, d = 0) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(d)}%`);
const zTxt = (z: number | null | undefined) => (z === null || z === undefined ? '—' : `${z >= 0 ? '+' : ''}${z.toFixed(2).replace('.', ',')}`);
const stealthText = (dir: number) => (dir > 0 ? 'tích luỹ âm thầm' : 'phân phối âm thầm');

/** Câu bằng chứng của Stealth 20 từ vòng phản hồi (z cụm = đã tính chồng lấn ngày × mã). */
function stealthProof(sig: RadarSignals): string {
  const e = sig.evidence.STEALTH_20;
  const a = e.all;
  if (!a) return 'Chưa đủ dữ liệu kiểm định.';
  const base = `đúng chiều ${pctNum(a.hitRate)} so với nền ${pctNum(a.baseline)} sau T+${a.horizon} (${a.n.toLocaleString('vi-VN')} lần, z cụm ${zTxt(a.zClustered)})`;
  const r = e.regime;
  return r && sig.regime ? `${base}; riêng thị trường ${sig.regime === 'SIDEWAY' ? 'đi ngang' : sig.regime === 'UPTREND' ? 'tăng' : 'giảm'}: ${pctNum(r.hitRate)} vs ${pctNum(r.baseline)}, z ${zTxt(r.zClustered)}` : base;
}

/** Lớp tín hiệu của mã đang chọn (trong phần giải trình). */
function SignalLayer({ x, sig }: { x: RadarSignalItem | null; sig: RadarSignals }) {
  const edge = sig.evidence.STEALTH_20.verdict === 'edge';
  return (
    <div className="mt-2 pt-2 border-t border-white/5">
      <div className="text-[11px] tracking-wider font-semibold mb-1" style={{ color: VIOLET }}>LỚP TÍN HIỆU DÒNG TIỀN (AI)</div>
      {!x ? <div className="text-[11px] text-slate-500">Chưa có dữ liệu dòng tiền cho mã này (tầng nghiên cứu bổ sung dần mỗi đêm).</div> : (
        <ul className="space-y-0.5 text-[11px]">
          <li>
            <span style={{ color: x.stealth20.on ? (x.stealth20.direction > 0 ? UP : DOWN) : '#64748b' }}>◆</span>{' '}
            <b className="font-medium text-slate-200">Stealth 20</b>{' '}
            <span className="text-slate-400">z {zTxt(x.stealth20.z)} (ngưỡng ±{sig.stealthThreshold})</span>
            {x.stealth20.on
              ? <> — <b style={{ color: x.stealth20.direction > 0 ? UP : DOWN }}>đang bật: {stealthText(x.stealth20.direction)}</b> <span className="text-slate-500">({fmtDate(x.stealth20.date!)})</span></>
              : <span className="text-slate-500"> — chưa bật</span>}
            <span className="text-slate-500">{edge ? ' · đã kiểm định có lợi thế' : ' · chưa đạt kiểm định'}</span>
          </li>
          <li className="text-slate-400">
            ◐ Ý đồ dòng tiền (HMM): {x.intent ? <b className="font-medium" style={{ color: x.intent.direction > 0 ? UP : DOWN }}>{x.intent.label} {pctNum(x.intent.p)}</b> : 'trung tính'}
            <span className="text-slate-500"> · chỉ tham khảo, chưa có lợi thế thống kê</span>
          </li>
          <li className="text-slate-400">
            ✦ Mô hình thích ứng: {x.adaptive.length
              ? x.adaptive.map((a) => <b key={a.horizon} className="font-medium mr-1.5" style={{ color: VIOLET }}>T+{a.horizon} {pctNum(a.prob)}</b>)
              : <span className="text-slate-500">chưa đạt kiểm định ngoài mẫu — không hiển thị xác suất</span>}
          </li>
        </ul>
      )}
    </div>
  );
}

const BUY_KIND = { DIVIDEND: 'Chu kỳ cổ tức', EARNINGS: 'Mùa vụ KQKD' } as const;
const BUY_STATUS = { IN_WINDOW: 'ĐANG TRONG VÙNG MUA', UPCOMING: 'SẮP TỚI ĐIỂM MUA', PASSED: 'ĐÃ QUA VÙNG MUA' } as const;
const RING_COLOR: Record<RadarBuyRing, string> = { in: UP, soon: AMBER, near: '#94a3b8', later: CYAN };
const BUY_BASIS: Record<string, string> = { CONFIRMED: 'đã xác nhận', ESTIMATED: 'ước tính', ANNOUNCED: 'đã công bố', HISTORICAL_LAG: 'ước theo độ trễ lịch sử', DEADLINE_ONLY: 'theo hạn pháp lý' };

/** Khối giải trình điểm mua của mã đang chọn (chỉ khi mã có trên Radar và có vùng mua trong Timeline). */
function BuyLayer({ info }: { info: RadarBuyInfo }) {
  const r = info.row;
  const color = RING_COLOR[info.ring];
  return (
    <div className="mt-2 pt-2 border-t border-white/5" aria-label="Điểm mua tối ưu" data-testid="radar-buy-layer">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[11px] tracking-wider font-semibold" style={{ color }}>⏱ ĐIỂM MUA TỐI ƯU · {BUY_KIND[r.kind].toUpperCase()}</div>
        <span className="text-[11px] font-semibold" style={{ color }}>{BUY_STATUS[r.status]}</span>
      </div>
      <div className="text-[11px] text-slate-200 mt-0.5">
        {r.windowLabel} — vùng mua <b className="font-mono">{fmtDate(r.entryFromDate)} → {fmtDate(r.entryToDate)}</b>
        <span className="text-slate-500 font-mono"> ({fmtOffset(r.entryFrom)}…{fmtOffset(r.entryTo)}) · thoát {fmtDate(r.exitDate)}</span>
        {r.status === 'UPCOMING' && <span className="text-slate-400"> · còn {r.sessionsToEntry} phiên</span>}
      </div>
      <div className="text-[11px] text-slate-400">{r.eventLabel} {fmtDate(r.eventDate)} ({BUY_BASIS[r.eventDateBasis] ?? r.eventDateBasis})</div>
      <div className="text-[11px] font-mono mt-0.5">
        <span className="text-q-text">thắng {Math.round(r.winRate * 100)}%</span> <span className="text-slate-500">/ {r.nEvents} đợt</span>
        {r.probability !== null && <span className="text-slate-400"> · xác suất {Math.round(r.probability * 100)}%</span>}
        <span style={{ color: r.netExpectancy >= 0 ? UP : DOWN }}> · kỳ vọng {fmtRatioPct(r.netExpectancy, { signed: true })}</span>
        <span className="text-slate-500"> (cận dưới {fmtRatioPct(r.netExpectancyLcb, { signed: true })})</span>
      </div>
      {r.tier === 'NEAR'
        ? <div className="text-[11px] text-amber-300/80">Gần đạt kiểm định — còn thiếu: {r.missing.join('; ')}. Chỉ để theo dõi.</div>
        : <div className="text-[11px] text-emerald-300/80">✓ Đạt kiểm định (≥ 8 đợt, q-value FDR, cận dưới lợi nhuận ròng &gt; 0).</div>}
    </div>
  );
}

function SnapEvidence({ v, date }: { v: SnapItem; date: string }) {
  return (
    <div className="mt-2 rounded-lg p-2.5" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
      <div className="flex items-baseline justify-between mb-1.5">
        <div className="text-[11px] tracking-wider text-slate-500 font-semibold">HỘI TỤ NGÀY {fmtDate(date)}</div>
        <div className="font-mono text-[11px] font-semibold text-q-text">{v.s}/6</div>
      </div>
      <div className="text-[13px] font-semibold text-slate-100 mb-1">{v.t}</div>
      <ul className="space-y-0.5">
        {CONVERGENCE_LABELS.map((label, i) => {
          const c = v.pass?.[i] ?? '-';
          // Ảnh chụp trước khi đổi bộ tiêu chí: tiêu chí 6 khi đó là "thuộc rổ 17 mã cổ tức".
          if (i === 5 && (v.cv ?? 1) < 2) label = 'Cổ tức (tiêu chí cũ: thuộc rổ 17 mã)';
          return (
            <li key={label} className="flex gap-1.5 text-[11px]">
              <span className="w-3 text-center font-semibold" style={{ color: c === '1' ? UP : c === '0' ? DOWN : '#64748b' }}>{c === '1' ? '✓' : c === '0' ? '✗' : '…'}</span>
              <span className={c === '1' ? 'text-slate-200' : 'text-slate-500'}>{label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Bề rộng hiển thị thật của phần tử (ResizeObserver) — để xếp nhãn 11px không đè nhau. */
function useWidth(ref: React.RefObject<Element>, fallback: number): number {
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => { const v = el.getBoundingClientRect().width; if (v > 0) setW(v); };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

/** Phần tử đang nằm trong khung nhìn VÀ tab trình duyệt đang hiện (IntersectionObserver + Page Visibility). */
function useOnScreen(ref: React.RefObject<Element>): boolean {
  const [inView, setInView] = useState(true);
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden');
  useEffect(() => {
    const el = ref.current;
    const onVis = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVis);
    if (!el || typeof IntersectionObserver === 'undefined') return () => document.removeEventListener('visibilitychange', onVis);
    const io = new IntersectionObserver((es) => setInView(es.some((e) => e.isIntersecting)), { rootMargin: '64px' });
    io.observe(el);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', onVis); };
  }, [ref]);
  return inView && visible;
}

export default function EliteCommandRadar() {
  const { selectedTicker, selectTicker } = useAppStore();
  const live = useAppStore((s) => s.livePrices);
  const { lists, setRadarList } = useWatchlists();
  const source = useRadarSource();
  const isHl = source === 'elite-hl';
  const listMark = isHl ? '◆' : '★'; // ◆ = danh mục Elite HL chính thức, ★ = danh mục tự tạo
  const model = useRadarModel();
  const { scored, core, risk, digest, missingSources, listName, listId, tickers } = model;
  const news = useSmartNews(tickers);
  const [hover, setHover] = useState<string | null>(null);

  const coreSet = useMemo(() => new Set(core.map((n) => n.ticker)), [core]);
  const byTicker = useMemo(() => new Map(scored.map((x) => [x.ticker, x])), [scored]);

  // Lớp tín hiệu dòng tiền (Stealth 20 / IFE / mô hình thích ứng).
  const signals = useRadarSignals(tickers);
  const sig = signals.data;
  // Lớp ⏱ Điểm mua — chỉ mã đang có trên Radar (tickers = ★ danh mục Radar đang hiển thị).
  // B3: Timeline qua Gateway (bản gần nhất khi Project A lỗi, số phiên tính lại theo hôm nay).
  const timeline = useEliteTiming();
  // Hiệu năng (đo 24/10: vạch quét quay vô hạn buộc trình duyệt vẽ lại MỖI khung hình kể cả khi Radar ngoài màn hình -> kéo chart
  // trên điện thoại chậm 4× tụt còn ~15 khung/giây): chỉ chạy animation khi Radar đang hiện trên màn hình và tab trình duyệt đang mở.
  const svgRef = useRef<SVGSVGElement>(null);
  const animate = useOnScreen(svgRef);
  const buyMap = useMemo(() => pickRadarBuyRows(timeline.data?.rows ?? [], tickers), [timeline.data, tickers]);
  const brain = useTimingBrain();
  const wMap = useMemo(() => (brain.vm ? pickRadarBuyRows(brain.vm.rows.filter((r) => laneOf(r) === 'DIV_W') as unknown as Parameters<typeof pickRadarBuyRows>[0], tickers) : new Map<string, RadarBuyInfo>()), [brain.vm, tickers]);
  const buyChips = useMemo(() => upcomingBuyChips(buyMap), [buyMap]);
  const buyEvents = useMemo(() => buyWindowEvents(buyMap), [buyMap]);
  const [buyOnly, setBuyOnly] = useState<boolean>(() => { try { return window.localStorage.getItem(BUY_ONLY_KEY) === '1'; } catch { return false; } });
  const toggleBuyOnly = () => setBuyOnly((v) => { try { window.localStorage.setItem(BUY_ONLY_KEY, v ? '0' : '1'); } catch { /* bỏ qua */ } return !v; });
  useEffect(() => { notifyBuyEvents(buyEvents); }, [buyEvents]);

  const stealthMap = useMemo(() => {
    if (!sig) return null;
    const m = new Map<string, number>();
    for (const [t, v] of Object.entries(sig.items)) if (v) m.set(t, v.stealth20.on ? v.stealth20.direction : 0);
    return m;
  }, [sig]);

  // Lịch sử: chỉ lưu khi đủ 6 nguồn (thiếu nguồn -> điểm thấp giả -> sự kiện "rời Core" giả) và lớp tín hiệu đã tải xong.
  const snapItems = useMemo(() => toSnapItems(scored, coreSet, live, stealthMap), [scored, coreSet, live, stealthMap]);
  const ready = !model.loading && missingSources.length === 0 && scored.some((x) => x.item) && !signals.isLoading;
  const history = useRadarHistory(listName, snapItems, ready);
  const [viewDate, setViewDate] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => { setViewDate(null); setPlaying(false); }, [listName]);
  const pastDates = useMemo(() => history.snapshots.map((s) => s.date).filter((d) => d !== history.today), [history.snapshots, history.today]);
  const replay = viewDate ? history.snapshots.find((s) => s.date === viewDate) ?? null : null;
  const curDate = replay?.date ?? history.today ?? vnToday(); // N2: ngày giờ VN (trước đây UTC — lệch 1 ngày 00:00–06:59)
  const viewItems: SnapItem[] = replay ? replay.items : snapItems;
  const viewMap = useMemo(() => new Map(viewItems.map((i) => [i.t, i])), [viewItems]);
  // Bộ lọc "⏱ chỉ mã có điểm mua": chỉ ẩn bớt chấm trên Radar hiện tại; không đổi danh mục, không đổi ảnh chụp lịch sử.
  const shownItems = buyOnly && !replay ? viewItems.filter((i) => buyMap.has(i.t)) : viewItems;
  const layoutKey = shownItems.map((i) => `${i.t}:${i.s}:${i.g}:${i.sm}:${i.core ? 1 : 0}`).join('|');
  const layout = useMemo(() => layoutRadar(shownItems.map((i) => ({
    ticker: i.t, score: i.s, group: i.g ?? 'Chưa phân nhóm', smart: i.sm, core: i.core,
  }))), [layoutKey]);
  const viewCv = replay ? replay.items[0]?.cv ?? 1 : RADAR_CRITERIA_VERSION;
  const trails = useMemo(() => scoreTrails(history.snapshots, curDate, 5, viewCv), [history.snapshots, curDate, viewCv]);
  const prevSnap = useMemo(() => previousSnapshot(history.snapshots, curDate), [history.snapshots, curDate]);
  const events = useMemo(() => (replay || ready ? radarEvents(prevSnap?.items, viewItems) : []), [replay, ready, prevSnap, viewItems]);
  useEffect(() => { if (!replay && events.length) notifyEvents(curDate, events); }, [replay, events, curDate]);

  // ▶ Tua: chạy qua các ngày đã lưu rồi về hiện tại.
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setViewDate((d) => {
        const i = d ? pastDates.indexOf(d) : -1;
        const next = d === null ? pastDates[0] ?? null : pastDates[i + 1] ?? null;
        if (next === null) setPlaying(false);
        return next;
      });
    }, 1200);
    return () => clearInterval(id);
  }, [playing, pastDates]);

  // Tin: cảm xúc trung bình 3 ngày (viền) và tin quan trọng 24 giờ (vòng nhấp nháy).
  // Tài liệu 20: cùng hàm và ngưỡng với bảng Danh mục Elite HL (lib/newsSignals) — giá trị không đổi.
  const newsInfo = useMemo(() => newsInfoByTicker(news.data?.items ?? [], Date.now()), [news.data]);

  const stealthEdge = sig?.evidence.STEALTH_20.verdict === 'edge';
  const stealthOn = sig ? Object.entries(sig.items).filter(([, v]) => v?.stealth20.on)
    .sort((a, b) => Math.abs(b[1]!.stealth20.z ?? 0) - Math.abs(a[1]!.stealth20.z ?? 0)) : [];
  const intents = sig ? Object.values(sig.items).filter((v) => v?.intent) : [];
  const noFlow = sig ? Object.values(sig.items).filter((v) => !v).length : 0;
  const selected = selectedTicker && !replay ? byTicker.get(selectedTicker) ?? null : null;
  const selectedSnap = selectedTicker && replay ? viewMap.get(selectedTicker) ?? null : null;
  const tip = hover ? layout.nodes.find((n) => n.ticker === hover) ?? null : null;
  const groups = new Set(layout.nodes.map((n) => n.group)).size;
  const coreR = (radiusForScore(CORE_MIN) + radiusForScore(CORE_MIN - 1)) / 2;
  const svgW = useWidth(svgRef, 330);
  const ringLabels = useMemo(() => placeRingLabels(layout.nodes, svgW / W_TOT, { selected: selectedTicker }), [layout, svgW, selectedTicker]);

  const node = (n: LayoutNode) => {
    const v = viewMap.get(n.ticker)!;
    const st = v.st;
    const smart = v.sm;
    const ni = replay ? undefined : newsInfo.get(n.ticker);
    const tone = rimTone(ni);
    const rim = tone === "up" ? UP : tone === "down" ? DOWN : null;
    const isSel = selectedTicker === n.ticker;
    const buy = replay ? undefined : buyMap.get(n.ticker);
    const label = `${n.ticker}: ${v.s}/6 tiêu chí${n.core ? ', Core' : ''}, Smart ${smart?.toFixed(1) ?? '—'}, nhóm ${n.group}${v.sg ? `, Stealth 20 ${stealthText(v.sg)}` : ''}${buy ? `, điểm mua: ${BUY_STATUS[buy.row.status].toLowerCase()}` : ''}`;
    const ringR = n.dot + (n.core ? 9 : 5);
    // Vùng chạm vô hình (chấm Ring chỉ 5–11px khi hiển thị) — không lớn hơn khoảng cách tối thiểu giữa hai chấm của bố cục.
    const hitR = Math.max(n.dot + 5, 12);
    return (
      <g key={n.ticker} transform={`translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})`} role="button" tabIndex={0} aria-label={label} aria-pressed={isSel}
        className="cursor-pointer focus:outline-none radar-node"
        onClick={() => selectTicker(n.ticker)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectTicker(n.ticker); } }}
        onMouseEnter={() => setHover(n.ticker)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(n.ticker)} onBlur={() => setHover(null)}>
        <circle r={hitR} fill="transparent" data-hit="1" />
        {ni?.hot && <circle r={n.dot + 4} fill="none" stroke={rim ?? AMBER} strokeWidth={1.5} className="radar-pulse" />}
        {buy && (
          <circle r={ringR} fill="none" stroke={RING_COLOR[buy.ring]} data-buy-ring={buy.ring}
            strokeWidth={buy.ring === 'in' ? 1.8 : buy.ring === 'soon' ? 1.5 : 1}
            strokeDasharray={buy.ring === 'near' ? '2 2' : buy.ring === 'later' ? '1 3' : undefined}
            opacity={buy.ring === 'near' || buy.ring === 'later' ? 0.6 : 0.95}
            className={buy.ring === 'in' ? 'radar-buy-pulse' : undefined} />
        )}
        {!replay && wMap.get(n.ticker) && buy?.row.kind !== 'DIVIDEND' && (
          <circle r={ringR + 3} fill="none" stroke="#94a3b8" strokeWidth={0.9} strokeDasharray="1 2" opacity={0.7} data-w-ring={wMap.get(n.ticker)!.row.status}>
            <title>{`${n.ticker}: cửa sổ cổ tức W1–W5 ${wMap.get(n.ticker)!.row.status === 'IN_WINDOW' ? 'đang mở' : `mở ${fmtDate(wMap.get(n.ticker)!.row.entryFromDate)}`} — MÔ TẢ. ${W_LANE_NOTE}`}</title>
          </circle>
        )}
        {v.sg ? (
          <rect x={-2.8} y={-2.8} width={5.6} height={5.6} transform={`translate(${-(n.dot + 2.5)} ${-(n.dot - 1)}) rotate(45)`}
            fill={stealthEdge ? (v.sg > 0 ? UP : DOWN) : 'none'} stroke={v.sg > 0 ? UP : DOWN} strokeWidth={1.2} className="radar-stealth" />
        ) : null}
        {n.core ? (
          <>
            <circle r={n.dot + 6} fill={CORE_C} opacity={0.1} />
            <circle r={n.dot} fill="#0b1014" stroke={st === 'caution' ? DOWN : CORE_C} strokeWidth={isSel ? 3 : 1.6} />
            {rim && <circle r={n.dot + 2.5} fill="none" stroke={rim} strokeWidth={1.2} opacity={0.9} />}
          </>
        ) : (
          <>
            <circle r={n.dot} fill={st === 'caution' ? DOWN : st === 'breakout' ? MINT : CYAN} opacity={0.35 + Math.min(0.55, (smart ?? 40) / 160)}
              stroke={isSel ? '#f8fafc' : rim ?? 'none'} strokeWidth={isSel ? 2 : rim ? 1.4 : 0} />
          </>
        )}
      </g>
    );
  };

  // Vệt chuyển động: điểm hội tụ các ngày trước trên cùng hướng (gần tâm hơn = mạnh lên).
  const trail = (n: LayoutNode) => {
    const arr = trails.get(n.ticker);
    const now = viewMap.get(n.ticker)?.s;
    if (!arr?.length || now === undefined || arr.every((s) => s === now)) return null;
    const pts = arr.map((s) => polar(n.angle, radiusForScore(s)));
    const color = arr[arr.length - 1] < now ? UP : arr[arr.length - 1] > now ? DOWN : '#94a3b8';
    return (
      <g key={`trail-${n.ticker}`} aria-hidden="true" className="radar-trail">
        <polyline points={[...pts, { x: n.x, y: n.y }].map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} fill="none" stroke={color} strokeWidth={1.2} strokeOpacity={0.55} strokeDasharray="3 2" />
        {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={1.8} fill={color} opacity={0.2 + (0.5 * (i + 1)) / pts.length} />)}
      </g>
    );
  };

  const header = (
    <select value={isHl ? ELITE_HL_LIST_ID : listId} onChange={(e) => { if (e.target.value === ELITE_HL_LIST_ID) setRadarSource('elite-hl'); else { setRadarSource('watchlist'); setRadarList(e.target.value); } }} aria-label="Danh mục hiển thị trên Radar" data-testid="radar-source"
      className="w-full text-[12px] bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-q-text-2">
      <option value={ELITE_HL_LIST_ID}>◆ Danh mục Elite HL (chính thức{isHl ? ` · ${tickers.length}` : ''})</option>
      {lists.map((l) => <option key={l.id} value={l.id}>★ {l.name} ({l.tickers.length})</option>)}
    </select>
  );

  const coreCount = viewItems.filter((i) => i.core).length;
  // G8: số liệu chưa đủ nguồn hiển thị "—" (không in "Core 0" như số thật).
  const partial = !replay && (model.loading || missingSources.length > 0);
  const hotCount = [...newsInfo.values()].filter((v) => v.hot).length;
  const filteredEmpty = buyOnly && !replay && viewItems.length > 0 && shownItems.length === 0;
  const kpis: { k: string; v: string; sub?: string; tid: string }[] = [
    { k: 'Mã', v: String(tickers.length), sub: buyOnly && !replay ? `lọc ${shownItems.length}` : undefined, tid: 'radar-kpi-n' },
    { k: 'Core', v: partial ? '—' : String(coreCount), sub: partial ? (model.loading ? 'đang tải' : `thiếu ${missingSources.length} nguồn`) : `≥${CORE_MIN}/6`, tid: 'radar-kpi-core' },
    { k: 'Ngành', v: String(groups), tid: 'radar-kpi-groups' },
    { k: 'Tin 24h', v: replay ? '—' : news.data ? String(hotCount) : '—', sub: !replay && !news.data ? (news.error ? 'lỗi tải' : 'đang tải') : 'quan trọng', tid: 'radar-kpi-news' },
  ];

  return (
    <Card id="radar" title={<>Elite Command Radar <AiChip /></>} className="radar-block">
      <div className="mb-2">{header}</div>
      {tickers.length ? (
        <>
          <div className="radar-kpis" data-testid="radar-kpis" aria-label={`${listMark} ${listName}: ${tickers.length} mã`}>
            {kpis.map((c) => (
              <div key={c.k} className="radar-kpi" data-testid={c.tid}>
                <div className="ta-label">{c.k}</div>
                <div className="radar-kpi-val">{c.v}</div>
                {c.sub && <div className="text-[11px] text-q-text-3 truncate">{c.sub}</div>}
              </div>
            ))}
          </div>
          {!replay && (risk || digest) && (
            <div className="mt-2 text-[12px] leading-snug" data-testid="radar-summary">
              {risk && (
                <b style={{ color: risk.level === 'high' ? DOWN : risk.level === 'medium' ? AMBER : UP }} className="font-medium">
                  Rủi ro tập trung: {risk.level === 'low' ? 'Thấp' : risk.level === 'medium' ? 'Trung bình' : 'Cao'}.
                </b>
              )}{risk && <span className="text-q-text-2"> {risk.note}</span>}
              {digest && <div className="text-q-text-2 mt-0.5">{digest.text}</div>}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {replay && <span className="ta-chip">⏮ Đang xem {fmtDate(replay.date)}</span>}
            {!replay && (
              <button type="button" onClick={toggleBuyOnly} aria-pressed={buyOnly} data-testid="radar-buy-only"
                title="Chỉ hiện các mã của danh mục này đang có vùng mua trong Timeline (tab Cổ tức)"
                className={`ta-chip ${buyOnly ? 'ta-chip-mint' : 'hover:text-q-text'}`}>
                ⏱ Chỉ mã có điểm mua ({buyMap.size})
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="text-[12px] text-q-text-2 mb-1">
          {isHl ? <span data-testid="radar-hl-empty">{model.sourceError ? `Không tải được ${listName} (${model.sourceError}).` : model.loading ? `Đang tải ${listName}…` : `${listName} hiện không có mã đang giữ (100% tiền mặt).`}</span> : <span>{listMark} {listName} đang trống — bấm ☆ cạnh mã trong Bảng Siêu Quét hoặc tìm mã (phím /) để thêm.</span>}
        </div>
      )}

      <div className="relative mt-1" data-testid="radar-stage">
        <svg ref={svgRef} viewBox={`${-PAD_X} 0 ${VIEW_W + 2 * PAD_X} ${VIEW_H}`} className={`w-full block ${animate ? '' : 'radar-paused'}`} role="group" aria-label="Elite Command Radar: góc theo nhóm ngành, bán kính theo điểm hội tụ">
          <defs>
            <radialGradient id="radarCore" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={CORE_C} stopOpacity={0.1} />
              <stop offset="100%" stopColor={CORE_C} stopOpacity={0.02} />
            </radialGradient>
          </defs>
          <circle cx={CX} cy={CY} r={R_MAX} fill="rgba(255,255,255,0.015)" stroke="rgba(255,255,255,0.14)" />
          {[0, 1, 2, 3, 5, 6].map((s) => (
            <circle key={s} cx={CX} cy={CY} r={radiusForScore(s)} fill="none" stroke="rgba(255,255,255,0.08)" strokeDasharray="2 4" />
          ))}
          <circle cx={CX} cy={CY} r={coreR} fill="url(#radarCore)" stroke="rgba(242,245,247,0.4)" strokeDasharray="3 3" />
          {layout.slices.length > 1 && layout.slices.map((sl) => {
            const p = polar(sl.a0, R_MAX);
            return (
              <g key={sl.group}>
                <line x1={CX} y1={CY} x2={p.x} y2={p.y} stroke="rgba(255,255,255,0.08)" />
                <path d={arcPath(sl.a0 + 1, sl.a1 - 1, R_MAX + 3)} fill="none" stroke="rgba(242,245,247,0.32)" strokeWidth={2} />
              </g>
            );
          })}
          <g className="radar-sweep" style={{ transformOrigin: `${CX}px ${CY}px` }}>
            <line x1={CX} y1={CY} x2={CX} y2={CY - R_MAX} stroke="rgba(242,245,247,0.3)" strokeWidth={1.5} />
          </g>
          {layout.nodes.map(trail)}
          {layout.nodes.filter((n) => !n.core).map(node)}
          {layout.nodes.filter((n) => n.core).map(node)}
        </svg>
        {/* Lớp chữ HTML 11px phủ lên SVG (G1) — không nhận chuột: bấm / rê vẫn vào chấm SVG bên dưới. */}
        <div className="radar-labels" aria-hidden="true" data-testid="radar-labels">
          <span className="radar-lbl radar-lbl-core" style={at(CX, CY - coreR + 9)}>CORE ≥{CORE_MIN}/6</span>
          {layout.slices.length > 1 && layout.slices.map((sl) => {
            const mid = (sl.a0 + sl.a1) / 2;
            const lp = polar(mid, R_MAX + 10);
            // Nhãn bên phải căn trái, bên trái căn phải (không bị cắt ở mép khung); tên dài xuống 2 dòng.
            const anchor = lp.x > CX + 25 ? 'start' : lp.x < CX - 25 ? 'end' : 'middle';
            return <span key={sl.group} className={`radar-lbl radar-lbl-sector is-${anchor}`} style={at(lp.x, Math.max(8, Math.min(VIEW_H - 8, lp.y)), anchor)}>{groupLabel(sl.group)} · {sl.count}</span>;
          })}
          {layout.nodes.map((n) => {
            const st = viewMap.get(n.ticker)?.st ?? 'stable';
            const sel = selectedTicker === n.ticker;
            return (
              <Fragment key={n.ticker}>
                {n.core && <span className="radar-lbl radar-lbl-tk is-core" style={at(n.x, n.y)}>{n.ticker}</span>}
                {!n.core && ringLabels.has(n.ticker) && <span className={`radar-lbl radar-lbl-tk${sel ? ' is-sel' : ''}`} style={at(n.x, n.y + n.dot + 1, 'middle', 'top')}>{n.ticker}</span>}
                {(n.core || st !== 'stable') && <span className="radar-lbl radar-lbl-glyph" style={at(n.x + (n.core ? 0 : n.dot + 4), n.y - n.dot - (n.core ? 7 : 3))}>{STATE_GLYPH[st]}</span>}
              </Fragment>
            );
          })}
        </div>
        {filteredEmpty && (
          <div className="absolute inset-0 grid place-items-center" data-testid="radar-filter-empty">
            <div className="ta-float px-3 py-2 text-center text-[12px] text-q-text-2 max-w-[240px]">
              Không mã nào trong {listMark} {listName} có vùng mua lúc này.
              <button type="button" onClick={toggleBuyOnly} className="ta-chip mt-2 mx-auto">Hiện lại tất cả mã</button>
            </div>
          </div>
        )}
        {tip && (() => {
          const x = replay ? null : byTicker.get(tip.ticker) ?? null;
          const v = viewMap.get(tip.ticker)!;
          const price = (replay ? null : live[tip.ticker]?.price) ?? v.p ?? null;
          const chg = (replay ? null : live[tip.ticker]?.changePct) ?? v.c ?? null;
          // Khung SVG nới PAD_X đơn vị mỗi bên (nhãn nhóm ngành) -> quy đổi theo bề rộng thật; tooltip (176px) luôn nằm trong thẻ.
          const left = ((tip.x + PAD_X) / (VIEW_W + 2 * PAD_X)) * 100, top = (tip.y / VIEW_H) * 100;
          return (
            <div role="tooltip" className="ta-float absolute z-20 pointer-events-none px-2.5 py-1.5 text-[11px] w-44"
              style={{ left: `clamp(0px, calc(${left}% - 88px), calc(100% - 176px))`, top: `calc(${top}% + ${tip.dot + 6}px)` }}>
              <div className="flex justify-between"><b className="text-slate-100 font-mono">{tip.ticker}</b><span className="text-q-text font-mono">{v.s}/6</span></div>
              <div className="text-slate-400 truncate">{x?.item?.industry ?? tip.group}{replay ? ` · ${fmtDate(replay.date)}` : ''}</div>
              <div className="flex justify-between font-mono">
                <span className="text-slate-200">{price ? price.toLocaleString('vi-VN') : '—'}</span>
                <span style={{ color: (chg ?? 0) >= 0 ? UP : DOWN }}>{pct(chg)}</span>
              </div>
              <div className="text-slate-400">Smart <span className="text-q-text">{v.sm?.toFixed(1) ?? '—'}</span>{x ? ` · RS ${x.item?.rsRating?.toFixed(0) ?? '—'}` : ''}</div>
              {v.sg ? <div style={{ color: v.sg > 0 ? UP : DOWN }}>◆ Stealth 20: {stealthText(v.sg)}</div> : null}
              {!replay && buyMap.get(tip.ticker) && (() => {
                const b = buyMap.get(tip.ticker)!;
                const r = b.row;
                return (
                  <div style={{ color: RING_COLOR[b.ring] }}>
                    ⏱ {r.kind === 'DIVIDEND' ? 'Cổ tức' : 'KQKD'} {r.windowId.toUpperCase()} · {fmtDate(r.entryFromDate)}→{fmtDate(r.entryToDate)}
                    <span className="text-slate-400"> · thắng {Math.round(r.winRate * 100)}% · {fmtRatioPct(r.netExpectancy, { signed: true })}{r.tier === 'NEAR' ? ' · gần đạt' : ''}</span>
                  </div>
                );
              })()}
              {!replay && sig?.items[tip.ticker]?.intent && (() => { const it = sig.items[tip.ticker]!.intent!; return <div className="text-slate-400">◐ {it.label} {pctNum(it.p)}</div>; })()}
            </div>
          );
        })()}
      </div>

      {/* D5 / G5: giải trình mã đang chọn nằm NGAY dưới radar (trước đây ở cuối thẻ, cách ~900px). */}
      {(selectedSnap && replay) || selected ? (
        <div className="radar-focus" data-testid="radar-focus">
          {selectedSnap && replay && <SnapEvidence v={selectedSnap} date={replay.date} />}
          {selected && <Evidence x={selected} />}
          {selected && sig && <SignalLayer x={sig.items[selected.ticker] ?? null} sig={sig} />}
          {selected && buyMap.get(selected.ticker) && <BuyLayer info={buyMap.get(selected.ticker)!} />}
        </div>
      ) : null}
      {selectedTicker && !selected && !replay && tickers.length > 0 && (
        <div className="mt-2 text-[11px] text-slate-400">{isHl ? <>{selectedTicker} không thuộc {listName} (danh mục do quy tắc HL chọn).</> : <>☆ {selectedTicker} chưa có trong {listMark} {listName} — bấm <b className="text-q-text">Quan tâm</b> ở Action Center để Radar chấm hội tụ.</>}</div>
      )}
      <details className="radar-legend mt-2" data-testid="radar-legend">
        <summary className="ta-chip cursor-pointer select-none w-fit">ⓘ Chú giải radar</summary>
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-q-text-3 mt-1.5">
        <span><span style={{ color: CORE_C }}>◯</span> Core ≥{CORE_MIN}/6 (vòng trắng nét đứt) <span className="rounded border border-white/15 px-1 text-slate-400" data-testid="radar-core-desc" title="Điểm hội tụ 6 tiêu chí và ngưỡng Core chưa qua kiểm định đăng ký trước — chỉ mô tả, không phải tín hiệu có lợi thế đã chứng minh">MÔ TẢ</span></span>
        <span>Gần tâm = nhiều tiêu chí (tâm 6/6 → mép 0/6, mỗi vòng đứt = 1 tiêu chí)</span>
        <span>Góc = nhóm ngành</span>
        <span>To = Smart cao</span>
        <span><span style={{ color: CYAN }}>●</span> ổn định · <span style={{ color: MINT }}>●</span> ⚡ bứt phá · <span style={{ color: DOWN }}>●</span> ⚠ cảnh báo (Down-Trend / F-Score thấp)</span>
        <span>Viền <span style={{ color: UP }}>xanh</span>/<span style={{ color: DOWN }}>đỏ</span> = tin 3 ngày</span>
        {sig && <span><span style={{ color: UP }}>◆</span>/<span style={{ color: DOWN }}>◆</span> Stealth 20 tích luỹ/phân phối{stealthEdge ? ' (đã kiểm định)' : ' (rỗng = chưa đạt kiểm định)'}</span>}
        <span>⏱ vòng <span style={{ color: UP }}>xanh</span> = trong vùng mua · <span style={{ color: AMBER }}>vàng</span> = ≤ {SOON_SESSIONS} phiên · nét đứt = gần đạt kiểm định</span>
        <span data-testid="radar-timeline-note">Tiêu chí 6 dùng vùng "đạt kiểm định" của Timeline — rà soát 07/11: tỷ lệ đạt ngang dữ liệu giả, chỉ tham khảo lịch.</span>
        <span>Vòng chấm chấm ngoài = cửa sổ cổ tức W1–W5 (MÔ TẢ) — tiêu chí 6 chấm theo Timeline gốc (còn W1–W5), vòng điểm mua theo Timeline Elite (TO-v1) — cố ý theo quyết định Q2 20/11.</span>
        </div>
      </details>
      {sig && !replay && (
        <div className="ta-card-2 mt-2 px-2.5 py-2" aria-label="Tín hiệu dòng tiền">
          <div className="flex items-baseline justify-between gap-2">
            <div className="ta-label flex flex-wrap items-center gap-x-1.5 gap-y-0.5" style={{ color: VIOLET }}>
              <span>TÍN HIỆU DÒNG TIỀN · ◆ STEALTH 20</span>{stealthEdge && <span className="ta-chip ta-chip-mint whitespace-nowrap shrink-0" data-testid="radar-stealth-edge">ĐÃ KIỂM ĐỊNH</span>}
            </div>
            {sig.asOf && <span className="text-[11px] text-slate-500 font-mono shrink-0">phiên {fmtDate(sig.asOf)}</span>}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{stealthProof(sig)}.</div>
          {stealthOn.length ? (
            <div className="flex flex-wrap gap-1 mt-1">
              {stealthOn.map(([t, v]) => (
                <button key={t} type="button" onClick={() => selectTicker(t)} title={`${t}: Stealth 20 z ${zTxt(v!.stealth20.z)} — ${stealthText(v!.stealth20.direction)}`}
                  className="text-[11px] px-1.5 py-0.5 rounded border font-mono hover:bg-white/5"
                  style={{ color: v!.stealth20.direction > 0 ? UP : DOWN, borderColor: v!.stealth20.direction > 0 ? 'rgba(52,211,153,0.4)' : 'rgba(251,113,133,0.4)' }}>
                  ◆ {t} {v!.stealth20.direction > 0 ? '▲' : '▼'} {zTxt(v!.stealth20.z)}
                </button>
              ))}
            </div>
          ) : <div className="text-[11px] text-slate-500 mt-1">Không mã nào trong {listMark} {listName} đang bật Stealth 20 ({sig.freshFrom ? `từ ${fmtDate(sig.freshFrom)}` : '3 phiên gần nhất'}).</div>}
          <div className="text-[11px] text-slate-500 mt-1 leading-snug">
            ◐ Ý đồ HMM: <span style={{ color: UP }}>Gom {intents.filter((v) => v!.intent!.direction > 0).length}</span> · <span style={{ color: DOWN }}>Xả {intents.filter((v) => v!.intent!.direction < 0).length}</span> mã — chỉ tham khảo (chưa có lợi thế thống kê).
            {' '}✦ Mô hình thích ứng: {sig.adaptiveModels.some((m) => m.active)
              ? `đang dùng T+${sig.adaptiveModels.filter((m) => m.active).map((m) => m.horizon).join('/')}`
              : 'chưa đạt kiểm định ngoài mẫu (không hiển thị xác suất)'}.
            {noFlow > 0 && ` ${noFlow} mã chưa có dữ liệu dòng tiền (bổ sung dần mỗi đêm).`}
          </div>
        </div>
      )}
      {signals.error && !replay && <div className="mt-1 text-[11px] text-slate-500">Lớp tín hiệu dòng tiền tạm thời không tải được.</div>}

      {!replay && tickers.length > 0 && (
        <div className="ta-card-2 mt-2 px-2.5 py-2" aria-label="Điểm mua sắp tới" data-testid="radar-buy-strip">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <div className="ta-label" style={{ color: VIOLET }}>⏱ ĐIỂM MUA {CHIP_SESSIONS} PHIÊN TỚI · {listMark} {listName}</div>
            <span className="text-[11px] text-slate-500">Timeline tab Cổ tức · chỉ mã trên Radar</span>
          </div>
          {timeline.data && buyTimingFreshness(timeline.meta) && (
            <div className={`text-[11px] mt-0.5 ${timeline.meta?.stale ? 'text-amber-300' : 'text-slate-500'}`} data-testid="radar-buy-source">{buyTimingFreshness(timeline.meta)!.text}</div>
          )}
          {timeline.loading && !timeline.data ? <div className="text-[11px] text-slate-500 mt-1">Đang tải Timeline điểm mua…</div>
            : timeline.error && !timeline.data ? <div className="text-[11px] text-amber-300/80 mt-1" data-testid="radar-buy-error" title={timeline.error}>Timeline điểm mua tạm thời không tải được — không có nghĩa là không có điểm mua.</div>
            : buyChips.length ? (
              <div className="flex flex-wrap gap-1 mt-1">
                {buyChips.map(({ row: r, ring }) => (
                  <button key={r.id} type="button" onClick={() => selectTicker(r.ticker)} data-testid="radar-buy-chip"
                    title={`${r.ticker} · ${r.windowLabel} · ${fmtDate(r.entryFromDate)}→${fmtDate(r.entryToDate)} · thắng ${Math.round(r.winRate * 100)}%${r.tier === 'NEAR' ? ` · gần đạt: ${r.missing.join('; ')}` : ''}`}
                    className="text-[11px] px-1.5 py-0.5 rounded border font-mono hover:bg-white/5"
                    style={{ color: RING_COLOR[ring], borderColor: `${RING_COLOR[ring]}66`, borderStyle: r.tier === 'NEAR' ? 'dashed' : 'solid' }}>
                    {r.status === 'IN_WINDOW' ? '●' : '⏱'} {r.ticker} {r.kind === 'DIVIDEND' ? 'CT' : 'KQ'} {r.status === 'IN_WINDOW' ? 'trong vùng' : `${r.sessionsToEntry}p`}
                  </button>
                ))}
              </div>
            ) : <div className="text-[11px] text-slate-500 mt-1">Không mã nào trong {listMark} {listName} có vùng mua trong {CHIP_SESSIONS} phiên tới{buyMap.size ? ` (${buyMap.size} mã có vùng mua xa hơn)` : ''}.</div>}
          {buyEvents.length > 0 && (
            <ul className="mt-1 space-y-0.5" aria-label="Sự kiện điểm mua">
              {buyEvents.map((e) => (
                <li key={e.notifyKey}>
                  <button type="button" onClick={() => selectTicker(e.ticker)} className="text-left text-[11px] hover:underline" style={{ color: e.kind === 'enter_buy_window' ? UP : AMBER }}>
                    {e.kind === 'enter_buy_window' ? '◎' : '⏳'} {e.text}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {history.enabled && (
        <div className="ta-card-2 mt-2 px-2.5 py-2" data-testid="radar-history">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="text-[11px] tracking-wider text-slate-500 font-semibold shrink-0">LỊCH SỬ</span>
            {pastDates.length > 0 ? (
              <>
                <button type="button" onClick={() => { if (playing) setPlaying(false); else { setViewDate(null); setPlaying(true); } }}
                  aria-label={playing ? 'Dừng tua' : 'Tua lại các ngày đã lưu'} className="text-q-text hover:text-q-text w-4 shrink-0">{playing ? '⏸' : '▶'}</button>
                <input type="range" min={0} max={pastDates.length} step={1} aria-label="Tua lại lịch sử Radar"
                  value={replay ? pastDates.indexOf(replay.date) : pastDates.length}
                  aria-valuetext={replay ? `Ngày ${fmtDate(replay.date)}` : 'Hiện tại'}
                  onChange={(e) => { setPlaying(false); const i = Number(e.target.value); setViewDate(i >= pastDates.length ? null : pastDates[i]); }}
                  className="flex-1 min-w-0 accent-q-accent" />
                <span className="font-mono text-slate-300 shrink-0 w-14 text-right">{replay ? fmtDate(replay.date) : 'Hiện tại'}</span>
              </>
            ) : <span className="flex-1 text-slate-500">Lịch sử bắt đầu từ hôm nay — mỗi ngày giao dịch lưu 1 ảnh chụp.</span>}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {history.error ? <span className="text-rose-300">Không tải được lịch sử: {history.error}</span>
              : history.saveError ? <span className="text-rose-300">Chưa lưu được ảnh chụp: {history.saveError}</span>
              : history.saving ? 'Đang lưu ảnh chụp hôm nay…'
              : !ready ? 'Chờ đủ 6 nguồn dữ liệu rồi mới lưu ảnh chụp hôm nay.'
              : history.today && history.snapshots.some((s) => s.date === history.today)
                ? `Đã lưu ảnh chụp ${fmtDate(history.today)} · ${history.snapshots.length} ngày · kho Gateway, xem được trên mọi máy đã đăng nhập.`
                : history.loading ? 'Đang tải lịch sử…' : 'Sẽ lưu ảnh chụp hôm nay sau ít giây.'}
            {trails.size > 0 && ' Vệt đứt = điểm 5 ngày trước (xanh: mạnh lên, đỏ: yếu đi).'}
          </div>
        </div>
      )}

      {history.enabled && (replay || ready) && (
        <div className="mt-2">
          <div className="text-[11px] tracking-wider text-slate-500 font-semibold mb-0.5">
            SỰ KIỆN RADAR {prevSnap ? <span className="font-normal tracking-normal">· {replay ? fmtDate(replay.date) : 'hiện tại'} so với {fmtDate(prevSnap.date)}</span> : null}
          </div>
          {events.length ? (
            <ul className="space-y-0.5">
              {events.slice(0, 8).map((e) => (
                <li key={`${e.kind}-${e.ticker}`}>
                  <button type="button" onClick={() => selectTicker(e.ticker)} className="text-left text-[11px] hover:underline"
                    style={{ color: e.tone === 'up' ? UP : e.tone === 'down' ? DOWN : '#cbd5e1' }}>
                    {e.kind === 'enter_core' ? '◎' : e.kind === 'leave_core' ? '○' : e.kind === 'stealth_on' ? '◆' : e.tone === 'up' ? '▲' : '▼'} {e.text}
                  </button>
                </li>
              ))}
              {events.length > 8 && <li className="text-[11px] text-slate-500">+{events.length - 8} sự kiện khác</li>}
            </ul>
          ) : (
            <div className="text-[11px] text-slate-500">{prevSnap ? 'Không có thay đổi đáng kể (vào/ra Core, ±2 tiêu chí, đổi trạng thái).' : 'Chưa có ảnh chụp ngày trước để so sánh.'}</div>
          )}
        </div>
      )}

      {missingSources.length > 0 && <div className="mt-1 text-[11px] text-slate-500">Đang chờ dữ liệu: {missingSources.join(', ')} (chưa tính là "không đạt").</div>}
    </Card>
  );
}
