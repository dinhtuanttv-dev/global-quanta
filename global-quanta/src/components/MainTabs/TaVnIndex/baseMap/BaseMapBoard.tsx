// Bảng Nền giá mới (cờ mtfBaseBoard, T-262): sai ở đâu, đang ở bước nào, mất bao nhiêu. Cùng luật và cùng câu chữ với thẻ Bước (T-258), chỉ sắp lại và thêm
// bản đồ giá, thanh chia tiền, số đo ba cách mua (T-261). Chỉ MÔ TẢ: các bước một màu, bước 4 không nổi hơn, không câu nào khuyên mua hay bán.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { chainAt, nextStep, STEP_PART, type StepsDoc } from "../../../../lib/quant-core/base-map/steps";
import { tickDown, tickUp } from "../../../../lib/quant-core/base-map/ladderMoney";
import type { Venue } from "../../../../lib/price-action/market";
import { dateVi, numVi } from "../shared/analysisUi";
import BaseMapMine from "./BaseMapMine";
import { STEP_EVIDENCE, STEP_NAMES, StepMore, Zones, firstNeed, stepCardText, type StepCardText } from "./BaseMapSteps";
import type { BaseMapLeadProps } from "./BaseMapLead";
import { parseVi } from "./mineStore";

const px = (v: number) => numVi(v, 0), pc = (x: number) => `${numVi(Math.abs(x) * 100, 1)}%`;
export const PLAN_KEY = "gq.ta.baseMapPlan.1";
export const KEEP = 10;
/** Phần của số tiền dự định bị mất nếu cả bốn phần cùng tới giá hỏng của bước (5 phần cách 20%, 85 phần cách 8%). Cùng số với phép đo. */
export const PLAN_RISK = 0.078;
/** Phép đo T-261 (docs/mtf-nen-gia/nang-cap-4-buoc-T261.md): 311 chuỗi, HOSE và HNX, 2014 tới 2020, sau phí. Đơn vị = mức chịu lỗ dự kiến. */
export const WAYS = [
  { name: "Chia 4 bước", avg: 0.1039, bad: -0.3623 }, { name: "Mua một lần ở bước 1", avg: 0.0481, bad: -1.3652 }, { name: "Mua một lần ở bước 3", avg: 0.2131, bad: -1.2047 },
] as const;
const mil = (dong: number) => `${dong < 0 ? "−" : ""}${numVi(Math.abs(dong) / 1e6, 1)} triệu`;
/** Số tiền dự định (đồng); hỏng hoặc chưa có -> null. */
export const readPlan = (): number | null => { try { const n = Number(window.localStorage.getItem(PLAN_KEY)); return Number.isFinite(n) && n >= 1e6 && n <= 1e12 ? n : null; } catch { return null; } };

function useWidth() {
  const [el, ref] = useState<HTMLDivElement | null>(null), [w, setW] = useState(0);
  useEffect(() => { if (!el) return; const f = () => setW(el.clientWidth); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, [el]);
  return [ref, w || 640] as const;
}

/** Giá đóng cửa thật, giá trị giao dịch, số bước, vạch giá hỏng. Không vẽ gì sau phiên đang xem. */
export function StepMap({ doc, i, venue, text }: { doc: StepsDoc; i: number; venue: Venue | null; text: StepCardText }) {
  const [ref, W] = useWidth(), wide = W >= 520, H = wide ? 300 : 210;
  const m = useMemo(() => {
    const chain = text.stage ? chainAt(doc, i) : null, at = chain?.at.filter((x) => x <= i) ?? [], from = Math.max(0, Math.min(i - 149, at.length ? at[0] - 40 : i)), n = i - from + 1;
    const close = doc.bars.slice(from, i + 1).map((b) => b.close), value = doc.value.slice(from, i + 1);
    const stop = close.map((_, k) => (at.length && from + k >= at[0] ? doc.days[from + k].stop : null)), nx = text.kind === "active" ? nextStep(doc, i)?.level : null;
    const next = nx != null ? { price: tickDown(venue, nx), text: "trên " } : text.kind === "wait" ? (() => { const p = firstNeed(doc, i, venue); return p == null ? null : { price: p, text: "từ " }; })() : null;
    const seen = stop.filter((x): x is number => x != null), lo = Math.min(...close, ...seen) * 0.985, hi = Math.max(...close, next && next.price < Math.max(...close) * 1.25 ? next.price : 0) * 1.02;
    return { at, from, n, close, value, stop, next: next && next.price <= hi ? next : null, lo, hi, top: Math.max(...value, 1) };
  }, [doc, i, venue, text]);
  const right = W - 70, bottom = H - 76, X = (k: number) => 4 + (m.n > 1 ? k / (m.n - 1) : 1) * (right - 4), Y = (p: number) => 24 + ((m.hi - p) / (m.hi - m.lo || 1)) * (bottom - 24), f = (v: number) => v.toFixed(1);
  let d = "", lastStop = -1, firstStop = -1;
  m.stop.forEach((p, k) => { if (p == null) return; d += `${lastStop === k - 1 && d ? "L" : "M"}${f(X(k))} ${f(Y(p))}`; if (firstStop < 0) firstStop = k; lastStop = k; });
  const failed = text.kind === "failed", stopNow = lastStop >= 0 ? tickUp(venue, m.stop[lastStop]!) : null;
  const say = `${doc.dates[m.from] ? `Giá đóng cửa từ ${dateVi(doc.dates[m.from])} tới ${dateVi(doc.dates[i])}. ` : ""}${m.at.map((x, k) => `Bước ${k + 1} ngày ${dateVi(doc.dates[x])}`).join(", ")}${stopNow != null ? `. Giá hỏng ${px(stopNow)}` : ""}`;
  return (
    <div className="bm-map" ref={ref} data-testid="bm-map">
      <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label={say}>
        <text x="4" y="12" className="bm-t">Giá đóng cửa, đồng. Cột: giá trị giao dịch</text>
        {m.value.map((v, k) => { const h = (v / m.top) * 42; return <rect key={k} x={X(k) - 1} y={H - 22 - h} width="2" height={h} className={m.at.includes(m.from + k) ? "bm-v on" : "bm-v"} />; })}
        {d ? <><path d={`${d}L${f(X(lastStop))} ${bottom + 4}L${f(X(firstStop))} ${bottom + 4}Z`} className="bm-area" /><path d={d} className="bm-stop" /></> : null}
        {m.next ? <><line x1={X(Math.max(0, m.n - 30))} x2={right} y1={Y(m.next.price)} y2={Y(m.next.price)} className="bm-next" /><text x={right + 4} y={Y(m.next.price) + 4} className="bm-t">{px(m.next.price)}</text></> : null}
        <path d={m.close.map((p, k) => `${k ? "L" : "M"}${f(X(k))} ${f(Y(p))}`).join("")} className="bm-price" />
        {m.at.map((x, k) => { const cx = X(x - m.from), cy = Y(doc.bars[x].close); return <g key={x}><circle cx={cx} cy={cy} r={wide ? 11 : 8} className="bm-dotn" /><text x={cx} y={cy + 4} textAnchor="middle" className="bm-n1">{k + 1}</text>{wide ? <text x={cx} y={cy - 17} textAnchor={cx > right - 60 ? "end" : cx < 50 ? "start" : "middle"} className="bm-t bm-halo">{STEP_NAMES[k]}</text> : null}</g>; })}
        {failed ? <circle cx={X(m.n - 1)} cy={Y(m.close[m.n - 1])} r="5" className="bm-fail" /> : null}
        {stopNow != null ? <text x={W - 2} y={Math.min(bottom + 2, Y(m.stop[lastStop]!) + (failed ? 20 : 4))} textAnchor="end" className="bm-stop-n">{px(stopNow)}</text> : null}
        <text x="4" y={H - 6} className="bm-t">{dateVi(doc.dates[m.from])}</text><text x={right} y={H - 6} textAnchor="end" className="bm-t">{dateVi(doc.dates[i])}</text>
      </svg>
    </div>
  );
}

const Fact = ({ label, title, tone, children, id }: { label: string; title: string; tone?: "bad"; children?: ReactNode; id: string }) => <div className="bm-fact" data-tone={tone} data-testid={id}><dt>{label}</dt><dd><b>{title}</b>{children}</dd></div>;

function PlanMoney({ doc, i, text }: { doc: StepsDoc; i: number; text: StepCardText }) {
  const [plan, setPlan] = useState(readPlan), amount = plan ?? 1e8, [draft, setDraft] = useState(() => numVi(amount / 1e6, 1));
  const save = (v: number) => { setPlan(v); try { window.localStorage.setItem(PLAN_KEY, String(v)); } catch { /* bộ nhớ bị chặn: chỉ mất phần nhớ */ } };
  const pick = (v: number) => { save(v); setDraft(numVi(v / 1e6, 1)); };
  const at = text.kind === "active" ? doc.days[i].at : [], risk = amount * PLAN_RISK, most = Math.max(...WAYS.map((w) => w.avg)), worst = Math.min(...WAYS.map((w) => w.bad));
  return (
    <section className="bm-card" aria-label="Chia tiền theo bước" data-testid="bm-plan">
      <h3 className="bm-h">Chia tiền theo bước</h3>
      <div className="bm-amount">
        <label htmlFor="bm-plan-n">Số tiền định dành cho mã này</label>
        <input id="bm-plan-r" type="range" min="10" max="500" step="10" aria-label="Kéo chọn số tiền, triệu đồng" value={Math.min(500, amount / 1e6)} onChange={(e) => pick(Number(e.target.value) * 1e6)} />
        <span className="bm-unit"><input id="bm-plan-n" inputMode="decimal" autoComplete="off" value={draft} aria-invalid={parseVi(draft) == null} onChange={(e) => { setDraft(e.target.value); const n = parseVi(e.target.value); if (n != null && n >= 1 && n <= 1e6) save(n * 1e6); }} /> triệu</span>
      </div>
      <div className="bm-alloc" aria-hidden="true">{STEP_PART.map((p, k) => <span key={k} style={{ flexGrow: p }} data-on={k < at.length || undefined}>{p >= 10 ? `${p}%` : ""}</span>)}<span style={{ flexGrow: KEEP }} data-keep /></div>
      <ol className="bm-parts">{STEP_PART.map((p, k) => <li key={k} data-on={k < at.length || undefined} aria-current={k + 1 === at.length ? "step" : undefined}><span>{k + 1}. {STEP_NAMES[k]}</span><b>{mil((amount * p) / 100)}</b>{at[k] != null ? <small>đạt {dateVi(doc.dates[at[k]])}</small> : null}</li>)}<li><span>Giữ lại</span><b>{mil((amount * KEEP) / 100)}</b></li></ol>
      <p className="bm-ev">Cách chia 5, 10, 25, 50 lấy từ bộ ảnh hướng dẫn. Chưa thấy nó lãi hơn mua một lần ở bước 3; bù lại, lần xấu nhẹ hơn nhiều vì phần lớn tiền chưa vào.</p>
      <h3 className="bm-h">Ba cách mua, cùng mức chịu lỗ dự kiến {mil(risk)}</h3>
      <table className="bm-ways">
        <thead><tr><th scope="col">Cách mua</th><th scope="col">Trung bình mỗi lần</th><th scope="col">Lần xấu</th></tr></thead>
        <tbody>{WAYS.map((w) => <tr key={w.name}><th scope="row">{w.name}</th><td><i data-k="avg" style={{ width: `${(w.avg / most) * 45}%` }} aria-hidden="true" />+{mil(w.avg * risk)}</td><td><i data-k="bad" style={{ width: `${(w.bad / worst) * 45}%` }} aria-hidden="true" />{mil(w.bad * risk)}</td></tr>)}</tbody>
      </table>
      <p className="bm-ev">Đo trên 311 lần bước 1 xuất hiện ở HOSE và HNX, 2014 tới 2020, đã trừ phí, tính cả lần không đi tiếp. Lần xấu: 5% số lần tệ hơn mức này. Các mức trung bình đều chưa chắc khác 0. Kết quả quá khứ, không phải dự báo.</p>
    </section>
  );
}

export default function BaseMapBoard({ ticker, doc, i, venue, marks, onMarks, input, mine, onMine, held, today }: BaseMapLeadProps) {
  const t = useMemo(() => stepCardText(doc, i, venue), [doc, i, venue]);
  if (!t) return null;
  const c = doc.bars[i].close, stop = t.kind === "active" ? tickUp(venue, doc.days[i].stop!) : null, rest = t.lines.filter((x) => !x.startsWith("Giá hỏng: "));
  const own = input ? <BaseMapMine key={`mine-${ticker}`} a={input} mine={mine} onMine={onMine} today={today} /> : null;
  return (
    <div className="bm-lead bm-board" data-testid="bm-board">
      {held ? own : null}
      <section className="bm-card" data-testid="bm-steps" data-kind={t.kind} aria-label="Thang 4 bước">
        <div><p className="bm-say">{t.title}</p><p className="bm-dim">Tính tới phiên đã đóng {dateVi(doc.dates[i])}. {t.warn ?? "Chưa phải tín hiệu mua."}</p></div>
        <div className="bm-two">
          <dl className="bm-facts">
            {stop != null ? <Fact id="bm-wrong" label="Sai khi" tone="bad" title={`Đóng cửa dưới ${px(stop)}`}><p>Thấp hơn giá hiện tại {pc(1 - stop / c)}. Chỉ nâng, không hạ. Đây không phải giá chắc chắn bán được.</p></Fact>
              : t.kind === "failed" ? <Fact id="bm-wrong" label="Sai khi" tone="bad" title="Đã hỏng ở phiên này"><p>{rest[0]}</p></Fact>
              : <Fact id="bm-wrong" label="Sai khi" title={t.kind === "expired" ? "Theo giá hỏng của lệnh" : "Chưa có, vì chưa có bước"}><p>{t.kind === "expired" ? rest[0] : "Chưa có giá hỏng thì chưa có chỗ tính tiền mất."}</p></Fact>}
            {t.kind !== "failed" && t.kind !== "expired" && rest.length ? <Fact id="bm-change" label={t.stage ? "Đổi bước khi" : t.kind === "wait" ? "Để tới bước 1" : "Vì sao chưa có bước"} title={rest[0]}>{rest.slice(1).map((x) => <p key={x}>{x}</p>)}</Fact> : null}
            <Fact id="bm-measured" label="Đã đo" title={t.evidence ?? STEP_EVIDENCE[0].replace("Sau bước này", "Sau bước 1 được")}>{venue === "UPCOM" ? <p>Số đo lấy từ HOSE và HNX, UPCoM chưa đủ mẫu.</p> : null}</Fact>
          </dl>
          <StepMap doc={doc} i={i} venue={venue} text={t} />
        </div>
        {t.kind === "active" ? <Zones doc={doc} i={i} venue={venue} /> : null}
        <StepMore marks={marks} onMarks={onMarks} />
      </section>
      {input ? <PlanMoney doc={doc} i={i} text={t} /> : <p className="bm-dim">Đang phát lại: phần tiền chỉ chạy ở hiện tại.</p>}
      {held ? null : own}
    </div>
  );
}
