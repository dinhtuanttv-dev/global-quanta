// T-253 (cờ taSeason) — bảng Mùa vụ dưới chart: mỗi năm trước một đường giá, chồng theo lịch tháng 1 đến tháng 12, cùng gốc 0% = giá đóng cửa cuối
// năm trước đó. Vùng tương đồng: các đường sáng lên trong khoảng các năm đi cùng chiều, ngoài vùng mờ đi.
// Trục là LỊCH, không theo khung nhìn của chart giá: đầu tháng 1 năm nay mới có vài phiên thì các năm trước vẫn thấy đủ.
import { memo, useEffect, useId, useMemo, useState } from "react";
import { X } from "lucide-react";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import { SLOTS, pctAt, slotDate, slotOf, slotText, type YearCurve, type Zone } from "../../../../lib/ta-command-center/season/seasonPath";
import { NOW_COLOR, chanceText, pctText, yearColor, yearsText, zoneWhen } from "./seasonModel";
import type { Season } from "./useSeason";
import "./season.css";

const MONTH_AT = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
const useWidth = () => {
  // T-256: khối đồ thị chỉ xuất hiện sau khi tải xong (và dựng lại khi đổi mã) -> đo theo phần tử đang gắn, không đo một lần lúc mở.
  const [el, ref] = useState<HTMLDivElement | null>(null), [w, setW] = useState(0);
  useEffect(() => { if (!el) return; const f = () => setW(el.clientWidth); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, [el]);
  return [ref, w] as const;
};
/** Bước vạch trục đẹp: 1, 2, 5 × 10^k, thêm 25 (từ hàng chục trở lên) để dải ±50% không chỉ còn một vạch. */
export function niceStep(span: number, ticks = 4): number { const raw = span / ticks, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p; return (m > 5 ? 10 : m > 2.5 || (m > 2 && p < 10) ? 5 : m > 2 ? 2.5 : m > 1 ? 2 : 1) * p; }
/** Dời các nhãn cuối đường cho khỏi đè nhau, giữ đúng thứ tự trên dưới. */
export function spread(ys: readonly number[], gap: number, lo: number, hi: number): number[] {
  const idx = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b]), out = [...ys];
  let prev = lo - gap;
  for (const i of idx) { out[i] = Math.max(ys[i], prev + gap); prev = out[i]; }
  let next = hi + gap;
  for (const i of [...idx].reverse()) { out[i] = Math.min(out[i], next - gap); next = out[i]; }
  return out;
}

export default function SeasonPanel({ s, ticker, tv, compact, onClose }: { s: Season; ticker: string; tv: TVChartManager | null; compact: boolean; onClose: () => void }) {
  const { data: d, prefs, set, status, today } = s, [box, W] = useWidth();
  const [hover, setHover] = useState<number | null>(null), [year, setYear] = useState<number | null>(null), [zi, setZi] = useState<number | null>(null);
  useEffect(() => { setZi(null); setYear(null); }, [ticker, prefs.mode]);
  // Con trỏ trên chart giá -> đánh dấu cùng ngày trong lịch.
  const [mark, setMark] = useState<number | null>(null);
  useEffect(() => { if (!tv) return; const off = tv.onPointer((at) => setMark(at ? slotOf(at.date) : null)); return () => { off(); setMark(null); }; }, [tv]);

  const zones = prefs.zones && d ? d.zones : NO_ZONES, soon = useMemo(() => (d ? zoneWhen(zones, today) : null), [d, zones, today]);
  const lines = useMemo(() => (d ? [...d.years.map((c) => ({ c, color: yearColor(c.year, d.current), now: false })), ...(d.now ? [{ c: d.now, color: NOW_COLOR, now: true }] : [])] : []), [d]);
  const many = lines.length > 7, H = compact ? 230 : 236, L = compact ? 6 : 44, R = compact ? 46 : many ? 10 : 92, T = 18, B = 20, pw = Math.max(0, W - L - R), ph = H - T - B, dims = useMemo(() => ({ W, H, L, R, T, B }), [W, H, L, R]);
  const geo = useMemo(() => {
    if (!lines.length || pw <= 0) return null;
    let lo = 0, hi = 0;
    for (const { c } of lines) for (let k = 0; k <= c.last; k++) { const v = pctAt(c, k); if (v < lo) lo = v; if (v > hi) hi = v; }
    const pad = (hi - lo) * 0.05 || 1; lo -= pad; hi += pad;
    const x = (slot: number) => L + (slot / (SLOTS - 1)) * pw, y = (v: number) => T + ((hi - v) / (hi - lo)) * ph, step = niceStep(hi - lo), ticks: number[] = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(Math.round(v * 1000) / 1000);
    const path = (c: YearCurve) => { let p = ""; for (let k = 0; k <= c.last; k++) p += `${k ? "L" : "M"}${x(k).toFixed(1)} ${y(pctAt(c, k)).toFixed(1)}`; return p; };
    return { x, y, ticks, paths: lines.map((l) => path(l.c)) };
  }, [lines, pw, ph]);

  const slot = hover ?? mark, zone = zi != null ? zones[zi] ?? null : null;
  const valueOf = (c: YearCurve): string => (zone ? (c.last >= zone.to ? pctText(Math.expm1(c.log[zone.to] - c.log[zone.from]) * 100) : "") : slot != null ? (slot <= c.last ? pctText(pctAt(c, slot)) : "") : pctText(pctAt(c, c.last)));
  const readout = zone ? `Trong vùng ${slotText(zone.from)} đến ${slotText(zone.to)}` : slot != null ? `Đầu năm tới ${slotText(slot)}` : d?.now ? `Cả năm (${d.current} tới ${slotText(d.now.last)})` : "Cả năm";
  const pickSlot = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), k = Math.round(((e.clientX - r.left - L) / Math.max(1, pw)) * (SLOTS - 1)), v = Math.max(0, Math.min(SLOTS - 1, k));
    setHover(v);
    const last = d?.now ? slotDate(Math.min(v, d.now.last), d.current) : null;
    if (last) tv?.syncNearest(v <= (d?.now?.last ?? -1) ? last : null);
  };
  const leave = () => { setHover(null); tv?.syncNearest(null); };
  const seg = (m: 5 | 10) => <button type="button" className="ws-btn" aria-pressed={prefs.mode === m} onClick={() => set({ mode: m })} data-season-mode={m}>{m} năm</button>;

  return (
    <section className="ws-season" aria-label={`Mùa vụ ${ticker}`} data-testid="season-panel">
      <header className="sea-head">
        <h3>Mùa vụ</h3>
        <span role="group" aria-label="Số năm so sánh" className="sea-seg">{seg(5)}{seg(10)}</span>
        <button type="button" className="ws-btn" aria-pressed={prefs.zones} onClick={() => set({ zones: !prefs.zones })} data-season-option="zones" title="Làm nổi các khoảng từ bốn tuần trở lên mà các năm đi cùng chiều">Vùng tương đồng</button>
        {prefs.zones && <button type="button" className="ws-btn" aria-pressed={prefs.onChart} onClick={() => set({ onChart: !prefs.onChart })} data-season-option="onChart" title="Tô các vùng này lên chart giá (khung Ngày, Tuần, Tháng)">Tô lên chart giá</button>}
        <span className="sea-base">0% là giá đóng cửa cuối năm trước của từng năm</span>
        <button type="button" className="ws-btn sea-x" onClick={onClose} aria-label="Đóng Mùa vụ" title="Đóng Mùa vụ" data-testid="season-close"><X className="w-3.5 h-3.5" /></button>
      </header>
      {status ? <p className="sea-status" role="status" data-testid="season-status">{status}</p> : d && (<>
        <div className="sea-years" role="group" aria-label="Các năm" data-testid="season-years">
          <span className="sea-read" aria-live="off">{readout}</span>
          {[...lines].reverse().map(({ c, color, now }) => (
            <button key={c.year} type="button" aria-pressed={year === c.year} onClick={() => { leave(); setYear(year === c.year ? null : c.year); }} data-season-year={c.year} title={now ? "Năm nay, tới phiên mới nhất" : `Chỉ làm nổi năm ${c.year}`}>
              <i style={{ background: color }} aria-hidden />{c.year}{now && !compact ? " nay" : ""} <b>{valueOf(c)}</b>
            </button>))}
        </div>
        <div ref={box} className="sea-plot" onPointerMove={pickSlot} onPointerDown={pickSlot} onPointerLeave={(e) => { if (e.pointerType !== "touch") leave(); }}>
          {geo && <Plot geo={geo} lines={lines} zones={zones} zi={zi} year={year} mode={prefs.mode} current={d.current} compact={compact} box={dims} onZone={setZi} />}
          {geo && soon && (zi == null || zi === soon.i) && <i className="sea-breath" data-dir={zones[soon.i].dir > 0 ? "up" : "down"} data-when={soon.when} style={{ left: geo.x(zones[soon.i].from), top: T, width: geo.x(zones[soon.i].to) - geo.x(zones[soon.i].from), height: ph }} aria-hidden />}
          {geo && slot != null && <svg className="sea-cross" width={W} height={H} aria-hidden><line x1={geo.x(slot)} x2={geo.x(slot)} y1={T} y2={H - B} />{lines.map((l) => slot <= l.c.last && (year == null || year === l.c.year) && <circle key={l.c.year} cx={geo.x(slot)} cy={geo.y(pctAt(l.c, slot))} r={3} fill={l.color} />)}</svg>}
        </div>
        {prefs.zones && zones.length > 0 && (
          <div className="sea-zones" role="group" aria-label="Vùng tương đồng" data-testid="season-zones">
            {zones.map((z, i) => (
              <button key={z.from} type="button" aria-pressed={zi === i} onClick={() => { leave(); setZi(zi === i ? null : i); }} data-dir={z.dir > 0 ? "up" : "down"}>
                <em aria-hidden>{z.dir > 0 ? "▲" : "▼"}</em><b>{slotText(z.from)} đến {slotText(z.to)}</b> {z.agree}/{z.n} năm {z.dir > 0 ? "tăng" : "giảm"}, trung vị {pctText(z.mid)}, từ {pctText(z.min)} đến {pctText(z.max)}
                {soon?.i === i && <span>{soon.when === "now" ? "đang diễn ra" : "sắp tới"}</span>}
              </button>))}
          </div>)}
        <p className="sea-note" data-testid="season-note">
          {d.missing.length > 0 && <>Chỉ có {d.years.length} trong {prefs.mode} năm: {yearsText(d.years.map((y) => y.year))}. Thiếu {yearsText(d.missing)} vì chưa niêm yết hoặc không đủ phiên. </>}
          {prefs.zones && <>{chanceText(d)} </>}Mô tả quá khứ, không phải tín hiệu.
        </p>
      </>)}
    </section>
  );
}
const NO_ZONES: Zone[] = [];

interface Line { c: YearCurve; color: string; now: boolean }
interface Geo { x: (slot: number) => number; y: (v: number) => number; ticks: number[]; paths: string[] }
/** Phần hình đứng yên. Tách riêng (memo) để rê chuột chỉ vẽ lại vạch chỉ ngày, không vẽ lại hàng chục đường. */
const Plot = memo(function Plot({ geo, lines, zones, zi, year, mode, current, compact, box, onZone }: { geo: Geo; lines: readonly Line[]; zones: readonly Zone[]; zi: number | null; year: number | null; mode: number; current: number; compact: boolean; box: { W: number; H: number; L: number; R: number; T: number; B: number }; onZone: (i: number | null) => void }) {
  const { W, H, L, R, T, B } = box, pw = W - L - R, ph = H - T - B, uid = useId().replace(/:/g, ""), zone = zi != null ? zones[zi] ?? null : null, nowLine = lines.find((l) => l.now);
  const labelled = !compact && lines.length <= 7, endY = labelled ? spread(lines.map((l) => geo.y(pctAt(l.c, l.c.last))), 14, T + 4, H - B - 4) : [];
  const zoneX = spread(zones.map((z) => (geo.x(z.from) + geo.x(z.to)) / 2), 46, L + 20, L + pw - 20), dim = (y: number) => year != null && y !== year;
  return (
    <svg width={W} height={H} role="img" aria-label={`Đường giá ${mode} năm trước ${current}, chồng theo lịch`} data-testid="season-svg">
      <defs>
        <clipPath id={`z${uid}`}>{(zone ? [zone] : zones).map((z) => <rect key={z.from} x={geo.x(z.from)} y={0} width={geo.x(z.to) - geo.x(z.from)} height={H} />)}</clipPath>
      </defs>
      {geo.ticks.map((v) => <g key={v}><line x1={L} x2={L + pw} y1={geo.y(v)} y2={geo.y(v)} className={v === 0 ? "sea-zero" : "sea-grid"} /><text x={compact ? L + pw + 6 : L - 7} y={geo.y(v) + 4} textAnchor={compact ? "start" : "end"} className="sea-tick">{pctText(v, 0)}</text></g>)}
      {MONTH_AT.map((m, i) => <g key={m}>{i > 0 && <line x1={geo.x(m)} x2={geo.x(m)} y1={T} y2={H - B} className="sea-grid" />}<text x={(geo.x(m) + geo.x(MONTH_AT[i + 1] ?? SLOTS)) / 2} y={H - 5} textAnchor="middle" className="sea-tick">{compact ? i + 1 : `Th${i + 1}`}</text></g>)}
      {zones.map((z, i) => (
        <g key={`${mode}-${z.from}`} className="sea-zone" data-dir={z.dir > 0 ? "up" : "down"} data-off={zi != null && zi !== i ? "" : undefined} data-testid="season-zone">
          <rect x={geo.x(z.from)} y={T} width={geo.x(z.to) - geo.x(z.from)} height={ph} onClick={() => onZone(zi === i ? null : i)} />
          <text x={zoneX[i]} y={12} textAnchor="middle">{z.dir > 0 ? "▲" : "▼"} {z.agree}/{z.n}</text>
        </g>))}
      {/* Lớp nền: ngoài vùng tương đồng các đường mờ đi. Lớp sáng: cùng đường, cắt theo vùng, có quầng. */}
      <g className="sea-lines" data-faded={zones.length ? "" : undefined}>
        {lines.map((l, i) => <path key={l.c.year} d={geo.paths[i]} stroke={l.color} strokeWidth={l.now ? 2.25 : 1.5} className={l.now ? "sea-now" : undefined} data-dim={dim(l.c.year) ? "" : undefined} data-pick={year === l.c.year ? "" : undefined} data-line-year={l.c.year} />)}
      </g>
      {zones.length > 0 && <g className="sea-lines sea-bright" clipPath={`url(#z${uid})`} aria-hidden>
        {lines.map((l, i) => (l.now ? null : <g key={l.c.year} data-dim={dim(l.c.year) ? "" : undefined}><path d={geo.paths[i]} stroke={l.color} strokeWidth={7} opacity={0.16} /><path d={geo.paths[i]} stroke={l.color} strokeWidth={2.25} /></g>))}
      </g>}
      {nowLine && <circle cx={geo.x(nowLine.c.last)} cy={geo.y(pctAt(nowLine.c, nowLine.c.last))} r={4} fill={NOW_COLOR} className="sea-dot" />}
      {labelled && lines.map((l, i) => <g key={l.c.year} opacity={dim(l.c.year) ? 0.35 : 1}><line x1={geo.x(l.c.last) + 2} x2={L + pw + 10} y1={geo.y(pctAt(l.c, l.c.last))} y2={endY[i]} stroke={l.color} strokeWidth={1} opacity={0.5} /><text x={L + pw + 13} y={endY[i] + 4} className="sea-end">{l.c.year} <tspan>{pctText(pctAt(l.c, l.c.last))}</tspan></text></g>)}
    </svg>
  );
});
