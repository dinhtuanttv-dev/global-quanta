// Sau phá vỡ và lúc thoát lệnh (T-270, cờ mtfBaseExit): cuộc đua hai mốc, đồng hồ T+2, thủng mức bán khi hàng còn khoá.
// Phép tính nằm ở quant-core/base-map/exit.ts. Chỉ MÔ TẢ giá đã có; chỉ dùng cho cổ phiếu.
import { useMemo, useState, type ReactNode } from "react";
import { makeVnTradingCalendar } from "../../../../lib/cotuc/vn-trading-calendar";
import { addTradingSessions } from "../../../../lib/obsidian/review";
import type { Venue } from "../../../../lib/price-action/market";
import type { HeldLot, PlanSeries } from "../../../../lib/quant-core/base-map/birth";
import { exitClock, lockRisk, raceOf, RACE, type ExitClock, type Race } from "../../../../lib/quant-core/base-map/exit";
import { COST, tickUp } from "../../../../lib/quant-core/base-map/ladderMoney";
import type { StepsDoc } from "../../../../lib/quant-core/base-map/steps";
import type { BaseMapDoc } from "../../../../lib/quant-core/base-map/types";
import { dateVi, numVi } from "../shared/analysisUi";
import { lotRows, planSeries, type MineInput } from "./mineCalc";
import { useWidth } from "./StepMap";
import { spreadAxis } from "./stepMapModel";

const CALENDAR = makeVnTradingCalendar(null), px = (v: number) => numVi(v, 0), pc = (x: number) => `${numVi(Math.abs(x) * 100, 1)}%`, signed = (x: number) => `${x < 0 ? "−" : "+"}${pc(x)}`, dm = (d: string) => dateVi(d).slice(0, 5), f = (v: number) => v.toFixed(1);
const net = (buy: number, out: number) => (out * (1 - COST.sell)) / (buy * (1 + COST.buy)) - 1;
const WORD = { up: "+20%", down: "−8%", none: "Không chạm mốc nào", live: "Đang đua", wait: "Vừa phá vỡ" } as const, MAX = 8;
/** Số phiên lùi lại trên thanh chọn ngày mua, và các mức bán để thử. */
export const BACK = 40, CUTS = [5, 8, 10] as const;

interface Run { n: number; date: string; r: Race }
function RaceMap({ runs, say }: { runs: readonly Run[]; say: string }) {
  const [ref, W] = useWidth(), wide = W >= 620, H = wide ? 320 : 260, right = W - (wide ? 100 : 72), T = 14, bottom = H - 26, all = runs.flatMap((x) => x.r.path), hi = Math.min(0.34, Math.max(0.24, ...all.map((v) => v + 0.02))), lo = Math.min(-0.12, ...all.map((v) => v - 0.02));
  const X = (k: number) => 4 + (k / RACE.bars) * (right - 14), Y = (v: number) => T + ((hi - Math.min(v, hi)) / (hi - lo)) * (bottom - T);
  return (
    <div className="bm-map" ref={ref} data-testid="bm-race-map">
      <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label={say}>
        <rect x="4" y={T} width={X(3) - 4} height={bottom - T} className="bm-ahead" />{wide ? <text x={X(3) + 6} y={bottom - 6} className="bm-t">hàng còn khoá</text> : null}
        <line x1="4" x2={right} y1={Y(RACE.up)} y2={Y(RACE.up)} className="bm-goal" /><line x1="4" x2={right} y1={Y(0)} y2={Y(0)} className="bm-next bm-faint" /><line x1="4" x2={right} y1={Y(-RACE.down)} y2={Y(-RACE.down)} className="bm-stop" />
        <text x={right + 8} y={Y(RACE.up) + 4.5} className="bm-strong">+20%</text><text x={right + 8} y={Y(0) + 4.5} className="bm-t">giá mua</text><text x={right + 8} y={Y(-RACE.down) + 4.5} className="bm-bad">−8%</text>
        {runs.map(({ n, r }) => { const k = r.path.length - 1, x = X(k), y = Y(r.path[k]); return <g key={n} data-race={r.state}><path d={r.path.map((v, j) => `${j ? "L" : "M"}${f(X(j))} ${f(Y(v))}`).join("")} className="bm-run" /><circle cx={x} cy={y} r="10" className="bm-run-dot" /><text x={x} y={y + 4} textAnchor="middle" className="bm-n1">{n}</text></g>; })}
        <text x="4" y={H - 6} className="bm-t">Phá vỡ</text><text x={right} y={H - 6} textAnchor="end" className="bm-t">{RACE.bars} phiên</text>
      </svg>
    </div>
  );
}

/** Mỗi lần phá vỡ nền: +20% hay −8% trước. */
export function BaseRace({ doc, i, base }: { doc: StepsDoc; i: number; base: BaseMapDoc | null }) {
  const runs = useMemo((): Run[] => { const bars = doc.bars.slice(0, i + 1), at = new Map(bars.map((b, k) => [b.date, k])); return (base?.bases ?? []).filter((b) => b.kind === "base").flatMap((b) => { const k = at.get(b.endDate!); return k == null ? [] : [{ date: b.endDate!, r: raceOf(bars, k) }]; }).map((x, k) => ({ ...x, n: k + 1 })); }, [doc, i, base]);
  if (!runs.length) return null;
  const n = (s: Race["state"]) => runs.filter((x) => x.r.state === s).length, live = runs.find((x) => x.r.state === "live"), last = live?.r.path[live.r.path.length - 1] ?? 0, shown = runs.slice(-MAX);
  const title = live ? `Cuộc đua hai mốc: phiên ${live.r.bars} trên ${RACE.bars}, đang ${signed(last)}` : `Cuộc đua hai mốc: ${runs.length} lần phá vỡ, ${n("up")} chạm +20% trước, ${n("down")} chạm −8% trước`;
  return (
    <section className="bm-card" data-testid="bm-race" aria-label="Cuộc đua hai mốc">
      <div><h3 className="bm-h">{title}</h3><p className="bm-dim">Số trên hình khớp số trong bảng. Mua giả định ở giá mở cửa phiên sau phá vỡ. Xét từ phiên bán được (T+2), tối đa {RACE.bars} phiên. Cùng phiên chạm cả hai thì tính −8%.{runs.length > MAX ? ` Chỉ hiện ${MAX} lần gần nhất.` : ""}</p></div>
      <RaceMap runs={shown} say={title} />
      <table className="bm-ledger bm-races"><thead><tr><th scope="col">Phá vỡ</th><th scope="col">Mốc chạm trước</th><th scope="col">Sau</th></tr></thead>
        <tbody>{[...shown].reverse().map(({ n: k, date, r }) => <tr key={date} data-fate={r.state === "down" ? "lost" : undefined}><th scope="row">{k}. {dateVi(date)}<small>{r.entry == null ? "chưa có giá mua" : `mua ${px(r.entry)}`}</small></th>
          <td><span>{WORD[r.state]}</span><small>{r.state === "live" ? `cao nhất ${signed(r.hi)}, thấp nhất ${signed(r.lo)}` : r.state === "wait" ? "tính từ phiên sau" : `${dateVi(doc.dates[r.end])}${r.state === "none" ? `, ${signed(r.path[r.path.length - 1])}` : ""}`}</small></td>
          <td>{r.bars} phiên{r.state === "live" ? <small>còn {RACE.bars - r.bars}</small> : null}</td></tr>)}</tbody></table>
      <p className="bm-ev">Đo 465 lần phá vỡ, 2013 tới 2020: 38,3% chạm +20% trước, 43,4% chạm −8% trước, 18,3% không chạm mốc nào. Chưa trừ phí, chưa phải bằng chứng có lãi.</p>
    </section>
  );
}

interface Trade { /** Phiên mua; = i + 1 khi mua phiên tới. */ from: number; price: number; stop0: number; plan: PlanSeries | null; qty?: number }
function ClockMap({ doc, i, t, c, venue, say }: { doc: StepsDoc; i: number; t: Trade; c: ExitClock; venue: Venue | null; say: string }) {
  const [ref, W] = useWidth(), wide = W >= 620, H = wide ? 290 : 250, right = W - (wide ? 88 : 70), a = Math.max(0, t.from - 6, i - 119), T = 22, bottom = H - 26, close = doc.bars.slice(a, i + 1).map((b) => b.close), stops = c.stops.map((s) => tickUp(venue, s)), last = stops[stops.length - 1], now = close[close.length - 1];
  const all = [...close, ...stops, t.price, ...(c.out != null ? [c.out] : [])], lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.12 || 1, X = (k: number) => 6 + ((k - a) / (i - a + 3)) * (right - 12), Y = (p: number) => T + ((hi + pad - p) / (hi - lo + 2 * pad)) * (bottom - T);
  const seen = t.from >= a, xb = X(Math.max(a, t.from)), axis = spreadAxis([{ y: Y(now), rank: 3, text: px(now), cls: "bm-now" }, { y: Y(last), rank: 2, text: px(last), cls: "bm-bad" }], 20);
  const line = stops.map((s, k) => ({ x: X(t.from + k), s, k: t.from + k })).filter((p) => p.k >= a), tail = c.hit == null ? right : X(c.hit) + 10;
  const dot = (k: number, p: number, text: string, cls: string, dy: number, end: boolean) => <g className={cls}><circle cx={X(k)} cy={Y(p)} r="6" className="bm-spot" /><text x={X(k) + (end ? -10 : 10)} y={Y(p) + dy} textAnchor={end ? "end" : "start"} className="bm-halo bm-spot-t">{text}</text></g>;
  return (
    <div className="bm-map" ref={ref} data-testid="bm-clock-map">
      <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label={say}>
        {seen ? <><rect x={xb} y={T - 8} width={X(t.from + 2) - xb} height={bottom - T + 8} className="bm-ahead bm-lock" /><text x={xb} y={T + 4} textAnchor={xb > right - 90 ? "end" : "start"} className="bm-t bm-halo">hàng còn khoá</text></> : null}
        <path d={`${line.map((p, k) => `${k ? "H" : "M"}${f(p.x)}${k ? `V${f(Y(p.s))}` : ` ${f(Y(p.s))}`}`).join("")}H${f(tail)}`} className="bm-stop" />
        <path d={close.map((p, k) => `${k ? "L" : "M"}${f(X(a + k))} ${f(Y(p))}`).join("")} className="bm-price" />
        {seen ? dot(t.from, t.price, "Mua", "", 4.5, true) : null}{c.hit != null && c.hit >= a ? dot(c.hit, doc.bars[c.hit].close, "Thủng", "bm-hit", 18, true) : null}{c.out != null && c.sell! >= a ? dot(c.sell!, c.out, "Bán được", "bm-sold", -8, false) : null}
        {axis.map((x) => <g key={x.cls}>{x.cls === "bm-now" ? <rect x={right + 2} y={x.y - 10} width={W - right - 4} height="20" rx="5" className="bm-now-bg" /> : null}<text x={right + 8} y={x.y + 4.5} className={x.cls}>{x.text}</text></g>)}
        <text x="6" y={H - 6} className="bm-t">{dm(doc.dates[a])}</text><text x={X(i)} y={H - 6} textAnchor="end" className="bm-t">{dm(doc.dates[i])}</text>
      </svg>
    </div>
  );
}

const Box = ({ id, label, value, note, bad }: { id: string; label: string; value: string; note: ReactNode; bad?: boolean }) => <div className="bm-tile3" data-tone={bad ? "bad" : undefined} data-testid={id}><dt>{label}</dt><dd><b>{value}</b><span>{note}</span></dd></div>;
/** Đồng hồ thoát lệnh: lệnh đã ghi ở "Của bạn" nếu có, không thì lệnh giả định chọn bằng thanh kéo. Đặt `key` theo mã. */
export function ExitClockCard({ doc, i, venue, input, lots }: { doc: StepsDoc; i: number; venue: Venue | null; /** null = đang phát lại: chỉ có lệnh giả định. */ input: MineInput | null; lots?: readonly HeldLot[] }) {
  const back = Math.min(BACK, i), [ago, setAgo] = useState(Math.min(10, back)), [cut, setCut] = useState<number>(8), [pick, setPick] = useState<string | null>(null), close = doc.bars[i].close, bars = useMemo(() => doc.bars.slice(0, i + 1), [doc, i]);
  const rows = useMemo(() => (input && lots?.length ? lotRows(input, lots).filter((r) => !r.state.stale) : []), [input, lots]), real = rows.find((r) => r.lot.id === pick) ?? rows[0] ?? null;
  const t = useMemo((): Trade => {
    if (real && input) return { from: real.state.from, price: real.lot.price, stop0: real.lot.stop0, plan: real.lot.plan === "own" ? null : planSeries(input, real.lot.plan), qty: real.lot.qty };
    const from = i + 1 - ago, price = bars[from]?.open ?? close; return { from, price, stop0: tickUp(venue, price * (1 - cut / 100)), plan: null };
  }, [real, input, i, ago, bars, close, venue, cut]);
  const c = useMemo(() => exitClock(bars, t.from, t.stop0, t.plan), [bars, t]), dateOf = (k: number) => (k <= i ? doc.dates[k] : addTradingSessions(doc.dates[i].slice(0, 10), k - i, CALENDAR)), stop = tickUp(venue, c.stops[c.stops.length - 1] ?? t.stop0), future = t.from > i;
  const title = `Đồng hồ thoát lệnh: ${future ? `mua ${dm(real ? real.lot.bought : dateOf(t.from))} thì bán được từ chiều ${dm(dateOf(c.free))}` : c.hit == null ? (c.free <= i ? "đã bán được, chưa thủng mức bán" : `hàng còn khoá tới chiều ${dm(dateOf(c.free))}, chưa thủng mức bán`) : c.out == null ? "đã thủng, phiên tới mới bán được" : c.locked ? "thủng khi hàng còn khoá" : "thủng rồi bán được ngay phiên sau"}`;
  const waiting = c.hit != null && c.out == null && c.sell! > i + 1 ? title.replace("phiên tới mới bán được", `chiều ${dm(dateOf(c.sell!))} mới bán được`) : title, slip = c.out == null ? 0 : c.out / stop - 1, part = c.hit != null && c.out != null ? net(t.price, c.out) : net(t.price, close);
  return (
    <section className="bm-card" data-testid="bm-clock" aria-label="Đồng hồ thoát lệnh">
      <div><h3 className="bm-h">{waiting}</h3><p className="bm-dim">{real ? "Theo lệnh bạn đã ghi." : future ? "Lệnh giả định, tạm lấy giá đóng cửa gần nhất làm giá mua." : "Lệnh giả định."} Thủng tính theo giá đóng cửa, bán ở giá mở cửa phiên sau; rơi đúng T+2 thì chiều mới bán được, tính giá đóng cửa.</p></div>
      {real ? (rows.length > 1 ? <div className="bm-switch" role="group" aria-label="Chọn lệnh">{rows.map((r) => <button key={r.lot.id} type="button" className="ws-btn" aria-pressed={r === real} onClick={() => setPick(r.lot.id)}>{px(r.lot.qty)} cổ, mua {dm(r.lot.bought)}</button>)}</div> : <p>{px(real.lot.qty)} cổ giá {px(real.lot.price)}, mua {dateVi(real.lot.bought)}.</p>) : <>
        <div className="bm-what"><label htmlFor="bm-buy-day">Kéo chọn ngày mua</label><output htmlFor="bm-buy-day" data-testid="bm-buy-out">{future ? `Mua phiên tới, ${dateVi(dateOf(t.from))}` : `Mua ${dateVi(dateOf(t.from))}, giá mở cửa ${px(t.price)}`}</output>
          <input id="bm-buy-day" type="range" min={0} max={back} step={1} value={back - ago} aria-valuetext={dateVi(dateOf(t.from))} onChange={(e) => setAgo(back - Number(e.target.value))} /></div>
        <div className="bm-switch bm-cuts" role="group" aria-label="Mức bán"><span className="bm-dim">Mức bán thấp hơn giá mua:</span>{CUTS.map((p) => <button key={p} type="button" className="ws-btn" aria-pressed={cut === p} onClick={() => setCut(p)}>{p}%</button>)}</div></>}
      <dl className="bm-three">
        <Box id="bm-free" label="Bán được từ" value={`Chiều ${dm(dateOf(c.free))}`} note={c.free > i ? "Trước đó giá xuống bao nhiêu cũng chưa bán được" : "T+2, hàng về buổi chiều"} />
        <Box id="bm-cut" label="Mức bán" value={px(stop)} note={c.hit != null ? `Thủng ngày ${dm(doc.dates[c.hit])}, đóng cửa ${px(doc.bars[c.hit].close)}` : stop <= close ? `Thấp hơn giá hiện tại ${pc(1 - stop / close)}` : `Cao hơn giá hiện tại ${pc(stop / close - 1)}`} bad />
        {c.hit != null && c.out != null ? <Box id="bm-out" label="Bán được thật ở" value={px(c.out)} note={`${Math.abs(slip) < 0.0005 ? "Đúng mức bán" : `${slip < 0 ? "Tệ hơn" : "Khá hơn"} mức bán ${pc(slip)}`}. Cả lệnh ${signed(part)} sau phí`} bad={part < 0} />
          : c.hit != null ? <Box id="bm-out" label="Bán được sớm nhất" value={`${c.sell === c.free ? "Chiều " : ""}${dm(dateOf(c.sell!))}`} note={`Theo giá đóng cửa hiện tại: ${signed(part)} sau phí. Kẹt sàn thì lâu hơn`} bad />
          : future ? <Box id="bm-out" label={real ? "Giá mua" : "Giá mua giả định"} value={px(t.price)} note={real ? "Chưa có nến của ngày mua" : `Đóng cửa ${dateVi(doc.dates[i])}`} /> : <Box id="bm-out" label="Đang" value={signed(part)} note="Sau phí, theo giá đóng cửa hiện tại" bad={part < 0} />}
      </dl>
      {future ? null : <ClockMap doc={doc} i={i} t={t} c={c} venue={venue} say={waiting} />}
      {c.hit != null && c.out != null && real ? <p className="bm-ev">Giá "bán được" lấy từ nến sau khi thủng, không phải giá bạn đã khớp. Bán rồi thì bấm "Đã bán, xoá" ở Của bạn.</p> : null}
    </section>
  );
}

/** Mua thử 250 phiên gần nhất: bao nhiêu lần thủng mức bán trước khi được bán. */
export function LockRisk({ doc, i, base, venue }: { doc: StepsDoc; i: number; base: BaseMapDoc | null; venue: Venue | null }) {
  const r = useMemo(() => { const at = new Map(base?.dates.map((d, k) => [d, base.stop.series[k]])); return lockRisk(doc.bars.slice(0, i + 1), CUTS, doc.dates.slice(0, i + 1).map((d) => at.get(d) ?? null), (p) => tickUp(venue, p)); }, [doc, i, base, venue]);
  if (!r) return null;
  const rows = [...r.pct.map((x) => ({ ...x, label: `Mức bán ${x.pct}%`, ref: false })), ...(r.ref.n >= 30 ? [{ ...r.ref, label: "Cắt lỗ tham chiếu", ref: true }] : [])];
  return (
    <section className="bm-card" data-testid="bm-lock" aria-label="Thủng mức bán khi hàng còn khoá">
      <div><h3 className="bm-h">Thủng mức bán khi hàng còn khoá</h3><p className="bm-dim">Mua thử ở giá mở cửa mỗi phiên, {r.n} phiên gần nhất. Thủng nghĩa là đóng cửa dưới mức bán ngay phiên mua hoặc phiên sau đó.</p></div>
      <div className="bm-odds">{rows.map((x) => <div key={x.label} data-ref={x.ref || undefined}><span>{x.label}</span><b>{x.hits} trên {x.n} lần, {pc(x.hits / x.n)}</b><div aria-hidden="true"><i style={{ width: `${(x.hits / x.n) * 100}%` }} /></div></div>)}</div>
      <p className="bm-ev">Mức bán xa hơn thì ít bị thủng lúc khoá hàng, nhưng khi thủng thì lỗ nhiều hơn. Từ lúc mua tới chiều T+2: 5% lần xấu nhất giá thay đổi {signed(r.bad)} hoặc tệ hơn, lần xấu nhất {signed(r.worst)}. Quá khứ của riêng mã này, không phải dự báo.</p>
    </section>
  );
}
