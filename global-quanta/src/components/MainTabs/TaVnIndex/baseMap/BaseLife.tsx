// Nền đang ở đâu và còn sống bao lâu (T-269, cờ mtfBaseLife): thanh vị trí, hạn sống nếu giá đứng yên, hình có phần giả định, thanh thử giá.
// Phép tính nằm ở quant-core/base-map/life.ts. Chỉ MÔ TẢ: hạn sống không phải dự báo.
import { useMemo, useState } from "react";
import { makeVnTradingCalendar } from "../../../../lib/cotuc/vn-trading-calendar";
import { addTradingSessions } from "../../../../lib/obsidian/review";
import { tickDown, tickUp } from "../../../../lib/quant-core/base-map/ladderMoney";
import { LIFE_CAP, baseLedger, baseLife, keepPrice, type BaseLifeRow } from "../../../../lib/quant-core/base-map/life";
import type { StepsDoc } from "../../../../lib/quant-core/base-map/steps";
import type { BaseMapDoc } from "../../../../lib/quant-core/base-map/types";
import type { Venue } from "../../../../lib/price-action/market";
import { dateVi, numVi } from "../shared/analysisUi";
import { useWidth } from "./StepMap";
import { spreadAxis, type MapBase } from "./stepMapModel";

const CALENDAR = makeVnTradingCalendar(null);
/** Số phiên tới vẽ trên hình; và mức "sắp hết hạn" (tự chọn để tô màu, chưa kiểm định). */
export const AHEAD = 45, SOON = 20;
const pc = (x: number) => `${numVi(Math.abs(x) * 100, 1)}%`, signed = (x: number) => `${x < 0 ? "−" : "+"}${pc(x)}`;
const where = (r: number) => (r < 1 / 3 ? "gần đáy" : r < 2 / 3 ? "ở giữa nền" : "gần đỉnh");
export type Life = number | null | undefined;
const lifeText = (l: Life) => (l === undefined ? "chưa tính được" : l === null ? `còn trên ${LIFE_CAP} phiên` : `mất ở phiên thứ ${l}`);

/** Tiêu đề thật: nền nào, giá ở đâu trong nền, còn hạn bao lâu. */
export function lifeTitle(b: MapBase, close: number, life: Life, unit: "giá" | "điểm"): string {
  const r = (close - b.low) / (b.pivot - b.low);
  return `${b.label.split(" · ")[0]}: ${unit} ${where(r)}${life === undefined ? "" : life === null ? ", chưa có hạn gần" : life <= SOON ? ", sắp hết hạn" : `, còn hạn ${life - 1} phiên`}`;
}
/** Giai đoạn lấy từ Cấu trúc MTF thì quy tắc dốc MA150 không quyết định nền còn hay mất: không tính. */
export const lifeOf = (doc: StepsDoc, i: number, base: BaseMapDoc | null, price: number): Life => (base?.current && base.stage.source === "ma" ? baseLife(closes(doc, i), price, base.config) : undefined);
const closes = (doc: StepsDoc, i: number) => doc.bars.slice(0, i + 1).map((b) => b.close);

interface Props { doc: StepsDoc; i: number; base: BaseMapDoc; b: MapBase; /** Chỉ số nến đầu của hình. */ from: number; venue: Venue | null; digits?: 0 | 2 }

function LifeMap({ doc, i, base, b, from, price, life, stops, digits, say }: Omit<Props, "venue"> & { digits: 0 | 2; price: number; life: Life; stops: boolean; say: string }) {
  const [ref, W] = useWidth(), wide = W >= 620, H = wide ? 400 : 290, right = W - (wide ? 88 : 70), T = 24, bottom = H - 26, m = base.config.stageMa, px = (v: number) => numVi(v, digits);
  const past = useMemo(() => closes(doc, i), [doc, i]), n = i - from + 1, last = past[i], ahead = life !== undefined, total = n - 1 + (ahead ? AHEAD : 0);
  const ma = useMemo(() => {
    const all = ahead ? [...past, ...Array<number>(AHEAD).fill(price)] : past, out: (number | null)[] = [];
    let s = 0;
    all.forEach((x, k) => { s += x - (k >= m ? all[k - m] : 0); if (k >= from) out.push(k >= m - 1 ? s / m : null); });
    return out;
  }, [past, price, from, m, ahead]);
  const at = useMemo(() => new Map(base.dates.map((d, k) => [d, base.stop.series[k]])), [base]), stop = stops ? doc.dates.slice(from, i + 1).map((d) => at.get(d) ?? null) : [];
  const shown = past.slice(from), all = [...shown, b.low, b.pivot, ...(ahead ? [price] : []), ...ma.filter((x): x is number => x != null), ...stop.filter((x): x is number => x != null)], lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.05 || 1;
  const X = (k: number) => 4 + (total ? k / total : 1) * (right - 10), Y = (p: number) => T + ((hi + pad - p) / (hi - lo + 2 * pad)) * (bottom - T), f = (v: number) => v.toFixed(1);
  const path = (a: readonly (number | null)[]) => a.map((p, k) => (p == null ? "" : `${k && a[k - 1] != null ? "L" : "M"}${f(X(k))} ${f(Y(p))}`)).join("");
  const x0 = X(n - 1), dies = life != null && life <= AHEAD ? life : null, xe = ahead ? X(n - 1 + (dies ?? AHEAD)) : x0, flip = xe > right - 90, mk = ma.findIndex((v, k) => v != null && k >= n * 0.16);
  const axis = spreadAxis([{ y: Y(last), rank: 3, text: px(last), cls: "bm-now" }, { y: Y(b.pivot), rank: 2, text: px(b.pivot), cls: "bm-strong" }, { y: Y(b.low), rank: 2, text: px(b.low), cls: "bm-strong" }], 20);
  return (
    <div className="bm-map" ref={ref} data-testid="bm-life-map">
      <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label={say}>
        {ahead ? <rect x={x0} y={T - 8} width={X(total) - x0} height={bottom - T + 8} className="bm-ahead" /> : null}
        <rect x={X(b.from)} y={Y(b.pivot)} width={Math.max(6, xe - X(b.from))} height={Y(b.low) - Y(b.pivot)} rx="5" className="bm-boxed" /><text x={X(b.from) + 9} y={Y(b.pivot) + 18} className="bm-t bm-halo">{xe - X(b.from) < 150 ? b.label.split(" · ")[0] : b.label}</text>
        <path d={path(ma)} className="bm-ma" />{mk >= 0 ? <text x={X(mk)} y={Y(ma[mk]!) + 17} className="bm-halo bm-ma-t">MA{m}</text> : null}
        {stops ? <path d={path(stop)} className="bm-stop bm-thin" data-testid="bm-stop-line" /> : null}
        <path d={path(shown)} className="bm-price" />
        {ahead ? <path d={`M${f(x0)} ${f(Y(last))}V${f(Y(price))}H${f(xe)}`} className="bm-flat" /> : null}
        <circle cx={x0} cy={Y(last)} r="4.5" className="bm-end" />
        {dies ? <g data-testid="bm-dies"><line x1={xe} x2={xe} y1={T - 6} y2={bottom} className="bm-die" /><circle cx={xe} cy={Y(price)} r="6" className="bm-die bm-die-dot" /><text x={flip ? xe - 5 : xe + 8} y={T + 5} textAnchor={flip ? "end" : "start"} className="bm-halo bm-ma-t bm-b">Mất ở phiên {dies}</text></g> : null}
        {axis.map((a) => <g key={a.cls + a.text}>{a.cls === "bm-now" ? <rect x={right + 2} y={a.y - 10} width={W - right - 4} height="20" rx="5" className="bm-now-bg" /> : null}<text x={right + 8} y={a.y + 4.5} className={a.cls}>{a.text}</text></g>)}
        <text x="4" y={H - 6} className="bm-t">{dateVi(doc.dates[from])}</text><text x={x0} y={H - 6} textAnchor="end" className="bm-t">{wide ? dateVi(doc.dates[i]) : dateVi(doc.dates[i]).slice(0, 5)}</text>
        {ahead && right - x0 > 80 ? <text x={right - 2} y={H - 6} textAnchor="end" className="bm-t">{wide ? `${AHEAD} phiên tới` : `+${AHEAD} phiên`}</text> : null}
      </svg>
    </div>
  );
}

/** Đặt `key` theo mã và phiên: đổi mã thì thanh thử giá về giá hiện tại. */
export default function BaseLife({ doc, i, base, b, from, venue, digits = 0 }: Props) {
  const px = (v: number) => numVi(v, digits), index = digits === 2, unit = index ? "điểm" : "giá", close = doc.bars[i].close, up = (p: number) => (index ? p : tickUp(venue, p)), [price, setPrice] = useState(close), [stops, setStops] = useState(false);
  const r = Math.max(0, Math.min(1, (close - b.low) / (b.pivot - b.low))), life = useMemo(() => lifeOf(doc, i, base, close), [doc, i, base, close]), test = useMemo(() => lifeOf(doc, i, base, price), [doc, i, base, price]), soon = life != null && life <= SOON;
  const more = useMemo(() => {
    if (life === undefined) return "Giai đoạn đang lấy theo Cấu trúc MTF hoặc thiếu nến, nên không tính được hạn theo MA150.";
    if (life != null && life <= SOON) { const k = keepPrice(closes(doc, i), b.pivot, SOON, base.config), q = k == null ? null : up(k); return `Khoảng ${dateVi(addTradingSessions(doc.dates[i].slice(0, 10), life, CALENDAR)).slice(0, 5)}. ${q == null ? `Dù ${unit} lên sát đỉnh nền rồi đứng yên, nền vẫn mất trong ${SOON} phiên.` : `Muốn còn nền sau ${SOON} phiên, ${unit} cần đứng từ ${px(q)} (${signed(q / close - 1)}).`}`; }
    const low = lifeOf(doc, i, base, b.low);
    return low == null ? `Kể cả khi ${unit} về đáy nền.` : `Nếu ${unit} về đáy nền rồi đứng yên: ${lifeText(low)}.`;
  }, [life, doc, i, base, b.pivot, b.low]); // eslint-disable-line react-hooks/exhaustive-deps -- phần còn lại suy ra từ doc và i
  // Không cho kéo tới vùng mà nền đổi vì lý do khác: vượt đỉnh (phá vỡ) hoặc sâu quá mức cho phép.
  const dn = (p: number) => (index ? p : tickDown(venue, p)), min = up(Math.max(Math.min(b.low, close) * 0.94, b.pivot * (1 - base.config.maxDepthPct / 100))), max = Math.max(close, dn(b.pivot)), step = (max - min) / 200;
  const hits = base.stop.hits, days = base.stop.series.filter((x) => x != null).length;
  return (
    <>
      <div className="bm-pos">
        <div data-testid="bm-pos"><h3>Vị trí trong nền</h3>
          <div className="bm-bar" aria-hidden="true"><span /><span /><span /><b style={r > 0.65 ? { right: `${(1 - r) * 100}%` } : { left: `max(0px, calc(${r * 100}% - 20px))` }}>{px(close)} hiện tại</b><i style={{ left: `${r * 100}%` }} /></div>
          <div className="bm-ends"><span data-testid="bm-low">Đáy của nền<strong>{px(b.low)}</strong>thấp hơn {pc(1 - b.low / close)}</span><span data-testid="bm-pivot">Đỉnh của nền (pivot)<strong>{px(b.pivot)}</strong>cao hơn {pc(b.pivot / close - 1)}</span></div></div>
        <div data-testid="bm-life" data-soon={soon || undefined}><h3>Hạn sống của nền, nếu {unit} đứng yên</h3>
          <strong className="bm-big">{life === undefined ? "Chưa tính được" : life === null ? `Trên ${LIFE_CAP} phiên` : `Mất ở phiên thứ ${life}`}</strong>
          {life !== undefined ? <div className="bm-lifebar" aria-hidden="true"><i style={{ width: `${((life ?? LIFE_CAP) / LIFE_CAP) * 100}%` }} /></div> : null}
          <p className="bm-dim">{more}</p></div>
      </div>
      <LifeMap doc={doc} i={i} base={base} b={b} from={from} price={price} life={test} stops={stops} digits={digits} say={`${lifeTitle(b, close, life, unit)}. Đáy ${px(b.low)}, đỉnh ${px(b.pivot)}, hiện tại ${px(close)}.`} />
      {life !== undefined ? <>
        <p className="bm-dim">Theo quy tắc của bảng, nền mất khi MA{base.config.stageMa} dốc xuống quá {numVi(base.config.slopeDownPct, 1)}% trong {base.config.slopeLen} phiên. Vùng bên phải giả định {unit} đứng yên, không phải dự báo.</p>
        <div className="bm-what"><label htmlFor="bm-try-price">Kéo thử: {unit} các phiên tới đứng ở</label><output htmlFor="bm-try-price" data-testid="bm-try-out">{px(price)} ({price === close ? `${unit} hiện tại` : signed(price / close - 1)}): {lifeText(test)}</output>
          <input id="bm-try-price" type="range" min={min} max={max} step="any" value={price} aria-valuetext={`${px(price)}, ${lifeText(test)}`}
            onKeyDown={(e) => { const s = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0; if (!s) return; e.preventDefault(); setPrice((p) => { const q = p + s * step * 2; return Math.max(min, Math.min(max, s > 0 ? up(q) : dn(q))); }); }}
            onChange={(e) => { const p = Number(e.target.value); setPrice(Math.abs(p / close - 1) < 0.002 ? close : Math.max(min, Math.min(max, up(p)))); }} /></div>
      </> : null}
      {b.stop != null ? <div className="bm-refs"><span data-testid="bm-wrong">{index ? "Mức theo dõi" : "Cắt lỗ tham chiếu"} {px(b.stop)}, {b.stop <= close ? "thấp" : "cao"} hơn {pc(b.stop / close - 1)}. Mức này sát giá: đã bị chạm {hits} lần trong {days} phiên.</span><button type="button" className="ws-btn" aria-pressed={stops} onClick={() => setStops(!stops)}>Hiện trên hình</button></div> : null}
    </>
  );
}

const FATE = { up: "Phá lên", lost: "Mất", deep: "Quá sâu", open: "Đang sống" } as const, MAX = 8;
/** Sổ đời nền: cả nền phá lên lẫn nền đã mất. */
export function BaseLedger({ doc, i, base }: { doc: StepsDoc; i: number; base: BaseMapDoc | null }) {
  const rows = useMemo(() => (base ? baseLedger(base, doc.bars.slice(0, i + 1)) : null), [base, doc, i]);
  if (!rows?.length || !base) return null;
  const n = (f: BaseLifeRow["fate"]) => rows.filter((r) => r.fate === f).length, t = (d: string) => Date.parse(d.slice(0, 10)), t0 = t(rows[0].start), span = Math.max(1, t(doc.dates[i]) - t0), first = base.stage.segments.find((s) => s.stage !== "NA")?.from, c = base.config;
  return (
    <section className="bm-card" data-testid="bm-ledger" aria-label="Sổ đời nền">
      <div><h3 className="bm-h">Sổ đời nền: {[`${n("up")} phá lên`, `${n("lost")} mất`, ...(n("deep") ? [`${n("deep")} quá sâu`] : []), ...(n("open") ? ["1 đang sống"] : [])].join(", ")}</h3><p className="bm-dim">Mọi nền đủ {c.minWeeks} tuần{first ? ` từ ${dateVi(first)}` : ""}, kể cả nền đã mất.{rows.length > MAX ? ` Bảng ghi ${MAX} nền gần nhất.` : ""}</p></div>
      <div className="bm-lane" aria-hidden="true">{rows.map((r) => <i key={r.start} data-fate={r.fate} style={{ left: `${((t(r.start) - t0) / span) * 100}%`, width: `calc(${((t(r.end) - t(r.start)) / span) * 100}% - 2px)` }} />)}</div>
      <table className="bm-ledger"><thead><tr><th scope="col">Bắt đầu</th><th scope="col">Độ sâu</th><th scope="col">Kết cục</th><th scope="col">Giá sau đó</th></tr></thead>
        <tbody>{rows.slice(-MAX).reverse().map((r) => <tr key={r.start} data-fate={r.fate}><th scope="row">{dateVi(r.start)}<small>{r.weeks} tuần</small></th><td>{numVi(r.depthPct, 1)}%</td><td><span>{FATE[r.fate]}</span><small>{r.fate === "open" ? "tới " : ""}{dateVi(r.end)}</small></td>
          <td>{r.after ? r.after.bars ? <>{signed(r.after.pct / 100)}<small>sau {r.after.bars} phiên</small></> : <>vừa phá vỡ</> : <>{r.gapPct < 0 ? "thấp hơn" : "cao hơn"} {pc(r.gapPct / 100)}<small>so với đỉnh nền</small></>}</td></tr>)}</tbody></table>
      <p className="bm-ev">Trên 103 mã, 2013 tới 2020, trong 732 nền đủ 4 tuần đã phá lên hoặc mất: 72 trên 100 phá lên, 28 mất. Phá lên không có nghĩa là lãi.</p>
    </section>
  );
}
