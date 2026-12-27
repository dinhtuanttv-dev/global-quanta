// Bản đồ bước (T-266): giá đóng cửa thật, nhãn gắn vào từng bước, khung vùng hẹp / nhịp lùi / nền, mức bị vượt, giá hỏng, giá trị giao dịch. Bốn bước một màu.
import { useEffect, useState } from "react";
import { STEP_PART, type StepsDoc } from "../../../../lib/quant-core/base-map/steps";
import { dateVi, numVi } from "../shared/analysisUi";
import { partIn, placeLabels, priceTicks, spreadAxis, type MapBox, type StepMapModel } from "./stepMapModel";

const mil = (v: number) => numVi(v / 1e6, 1);
export function useWidth() {
  const [el, ref] = useState<HTMLDivElement | null>(null), [w, setW] = useState(0);
  useEffect(() => { if (!el) return; const f = () => setW(el.clientWidth); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, [el]);
  return [ref, w || 640] as const;
}

export default function StepMap({ m, doc, names, amount, say, digits = 0 }: { m: StepMapModel; doc: StepsDoc; names: readonly string[]; /** Số tiền dự định (đồng). */ amount: number; say: string; /** Số lẻ của giá: cổ phiếu 0, chỉ số 2. */ digits?: 0 | 2 }) {
  const px = (v: number) => numVi(v, digits), [ref, W] = useWidth(), wide = W >= 620, H = wide ? 420 : 280, right = W - (wide ? 88 : 64), T = wide && m.steps.length ? 72 : 22, bottom = H - 92, n = m.n, price = m.close[n - 1];
  const boxes: (MapBox & { base?: boolean })[] = [...m.steps.flatMap((s) => (s.box ? [s.box] : [])), ...(m.base ? [{ from: m.base.from, to: n - 1, lo: m.base.low, hi: m.base.pivot, label: m.base.label, base: true }] : [])];
  const stops = m.stop.filter((x): x is number => x != null), all = [...m.close, ...stops, ...boxes.flatMap((b) => [b.lo, b.hi]), ...(m.base?.stop != null ? [m.base.stop] : [])], lo = Math.min(...all) * 0.985, hi = Math.max(...all) * 1.015;
  const X = (k: number) => 4 + (n > 1 ? k / (n - 1) : 1) * (right - 12), Y = (p: number) => T + ((hi - p) / (hi - lo || 1)) * (bottom - T), f = (v: number) => v.toFixed(1), most = Math.max(...m.value, 1), barH = (v: number) => (v / most) * 46;
  const line = m.close.map((p, k) => ({ x: X(k), y: Y(p) })), last = m.stop.reduce<number>((a, x, k) => (x != null ? k : a), -1), first = m.stop.findIndex((x) => x != null);
  const path = m.stop.map((p, k) => (p == null ? "" : `${m.stop[k - 1] == null ? "M" : "L"}${f(X(k))} ${f(Y(p))}`)).join("");
  const marks = m.steps.map((s) => line[s.i]), tags = wide ? placeLabels(marks, line, { w: 158, h: 44 }, { left: 4, right, top: 2 }) : [];
  const axis = spreadAxis([
    ...priceTicks(lo, hi).map((p) => ({ y: Y(p), rank: 0, text: px(p), cls: "bm-t" })), ...(last >= 0 ? [{ y: Y(m.stop[last]!), rank: 2, text: px(m.stop[last]!), cls: "bm-bad" }] : []),
    ...(m.base ? [{ y: Y(m.base.pivot), rank: 2, text: px(m.base.pivot), cls: "bm-strong" }, ...(m.base.stop != null ? [{ y: Y(m.base.stop), rank: 2, text: px(m.base.stop), cls: "bm-bad" }] : [])] : []), ...(m.failed == null ? [{ y: Y(price), rank: 3, text: px(price), cls: "bm-now" }] : []),
  ]);
  return (
    <div className="bm-map" ref={ref} data-testid="bm-map">
      <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label={say}>
        {priceTicks(lo, hi).map((p) => <line key={p} x1="4" x2={right} y1={Y(p)} y2={Y(p)} className="bm-grid" />)}
        {boxes.map((b) => { const x = X(b.from), w = Math.max(6, X(b.to) - x), y = Y(b.hi), h = Y(b.lo) - y; return <g key={b.label} data-testid="bm-box"><rect x={x} y={y} width={w} height={h} rx="5" className="bm-boxed" />{wide || b.base ? <text x={x + w / 2} y={b.base ? y + 17 : y + h + 16} textAnchor="middle" className="bm-t bm-halo">{b.label}</text> : null}</g>; })}
        {m.value.map((v, k) => { const on = m.steps.some((s) => s.i === k), h = barH(v); return <rect key={k} x={X(k) - (on ? 2 : 1)} y={H - 24 - h} width={on ? 4 : 2} height={h} className={on ? "bm-v on" : "bm-v"} />; })}
        {wide ? m.steps.map((s) => (s.times != null ? <text key={s.i} x={X(s.i)} y={H - 30 - barH(m.value[s.i])} textAnchor="middle" className="bm-t bm-halo">gấp {numVi(s.times, 1)} lần</text> : null)) : null}
        {path ? <><path d={`M${f(X(first))} ${bottom + 5}${path.replace(/^M/, "L")}L${f(X(last))} ${bottom + 5}Z`} className="bm-area" /><path d={path} className="bm-stop" /></> : null}
        {m.base ? <line x1={X(m.base.from)} x2={right} y1={Y(m.base.pivot)} y2={Y(m.base.pivot)} className="bm-next" /> : null}
        {m.base?.stop != null ? <line x1={X(m.base.from)} x2={right} y1={Y(m.base.stop)} y2={Y(m.base.stop)} className="bm-stop bm-dash" /> : null}
        {m.steps.map((s) => (s.level != null ? <line key={s.i} x1={X(Math.max(0, s.i - 26))} x2={X(Math.min(n - 1, s.i + 8))} y1={Y(s.level)} y2={Y(s.level)} className="bm-next" /> : null))}
        <path d={line.map((p, k) => `${k ? "L" : "M"}${f(p.x)} ${f(p.y)}`).join("")} className="bm-price" />
        {m.failed == null ? <circle cx={line[n - 1].x} cy={line[n - 1].y} r="4" className="bm-end" /> : <circle cx={line[m.failed].x} cy={line[m.failed].y} r="6" className="bm-fail" />}
        {marks.map((p, k) => { const t = tags[k]; return (
          <g key={k}>
            {t ? <><line x1={p.x} y1={p.y} x2={Math.max(t.x + 12, Math.min(t.x + t.w - 12, p.x))} y2={t.y + t.h} className="bm-lead-line" /><rect x={t.x} y={t.y} width={t.w} height={t.h} rx="10" className="bm-tag" /><text x={t.x + 11} y={t.y + 18} className="bm-strong">{k + 1}. {names[k]}</text><text x={t.x + 11} y={t.y + 35} className="bm-t2">+{mil((amount * STEP_PART[k]) / 100)}, tổng {mil((amount * partIn(k + 1)) / 100)} triệu</text></> : null}
            <circle cx={p.x} cy={p.y} r="9" className="bm-dotn" /><text x={p.x} y={p.y + 4} textAnchor="middle" className="bm-n1">{k + 1}</text>
          </g>); })}
        {axis.map((a) => <g key={a.cls + a.text}>{a.cls === "bm-now" ? <rect x={right + 2} y={a.y - 10} width={W - right - 4} height="20" rx="5" className="bm-now-bg" /> : null}<text x={right + 8} y={a.y + 4.5} className={a.cls}>{a.text}</text></g>)}
        <text x="4" y={H - 5} className="bm-t">{dateVi(doc.dates[m.from])}</text><text x={right - 8} y={H - 5} textAnchor="end" className="bm-t">{dateVi(doc.dates[m.from + n - 1])}</text>
      </svg>
    </div>
  );
}
