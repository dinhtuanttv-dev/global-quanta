// "Của bạn" (T-258): mất bao nhiêu nếu giá hỏng rồi kẹt sàn, tính trên số cổ người dùng thật sự giữ. Lệnh mang theo giá hỏng lúc mua, chỉ nâng.
// Không có nút điền kịch trần, không câu nào bảo mua hay bán. Mọi số chỉ lưu trên máy này.
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { STUCK_SESSIONS, afterFloors, maxQty, pnl, tickUp } from "../../../../lib/quant-core/base-map/ladderMoney";
import { stopAtBuy, type HeldLot, type LotPlan } from "../../../../lib/quant-core/base-map/birth";
import { dateVi, numVi } from "../shared/analysisUi";
import { HOT, ceilingDays, holdingOf, lotRows, planSeries, type MineInput } from "./mineCalc";
import { MAX_LOTS, allStuck, parseVi, withLots, type Mine } from "./mineStore";

const px = (v: number) => numVi(v, 0), mil = (v: number) => `${numVi(Math.abs(v) / 1e6, 1)} triệu`, result = (v: number) => `${v < 0 ? "mất" : "lời"} ${mil(v)}`;
const PLAN_TEXT: Record<LotPlan, string> = { step: "Thang 4 bước", stop: "Cắt lỗ tham chiếu", own: "Giá tôi tự đặt" };

/** Một chữ nhật: ngang = số cổ, cao = phần giá mất. Phần sọc (mất thêm khi kẹt sàn) là phần đậm nhất. */
export function LossBox({ qty, price, stop, exit, cap }: { qty: number; price: number; stop: number; exit: number; /** Số cổ tối đa theo mức chịu mất. */ cap: number | null }) {
  if (!(price > exit)) return null;
  const W = 300, H = 120, wide = Math.max(qty, cap ?? 0) * 1.05, x = (q: number) => (q / wide) * W, top = Math.min(price, stop), y = (p: number) => ((price - p) / (price - exit)) * H, w = Math.max(2, x(qty));
  return (
    <figure className="bm-loss">
      <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} role="img" aria-label={`Hình chữ nhật: ngang ${px(qty)} cổ, cao từ giá mua ${px(price)} xuống ${px(exit)}`}>
        <defs><pattern id="bm-stripe" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--q-down)" opacity="0.55" /><rect width="2.5" height="6" fill="var(--q-down)" /></pattern></defs>
        {price > stop ? <rect x="0" y="0" width={w} height={y(top)} fill="var(--q-down)" opacity="0.28" /> : null}
        <rect x="0" y={y(top)} width={w} height={H - y(top)} fill="url(#bm-stripe)" />
        {cap != null && cap > 0 ? <line x1={x(cap)} x2={x(cap)} y1="0" y2={H} stroke="var(--q-text)" strokeWidth="1.5" strokeDasharray="4 3" /> : null}
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--q-line-3)" />
      </svg>
      <figcaption>{price > stop ? "Nhạt: mất nếu bán đúng giá hỏng. " : ""}Sọc: mất thêm nếu kẹt sàn.{cap ? ` Vạch đứt: ${px(cap)} cổ, giới hạn theo mức bạn nhập.` : ""}</figcaption>
    </figure>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) { return <label className="bm-field"><span>{label}{hint ? <small> ({hint})</small> : null}</span>{children}</label>; }

/** Ô "chịu mất": một số cho cả ứng dụng, đơn vị triệu đồng. */
function RiskField({ risk, onRisk }: { risk: number | null; onRisk: (v: number | null) => void }) {
  const [text, setText] = useState(risk ? numVi(risk / 1e6, 3) : ""), bad = text.trim() !== "" && parseVi(text) == null;
  // Lưu trạng thái làm cả khung chart dựng lại, nên chờ người dùng gõ xong (hoặc rời ô) mới ghi.
  const wait = useRef<ReturnType<typeof setTimeout> | null>(null), commit = (t: string) => { if (wait.current) clearTimeout(wait.current); wait.current = null; const v = parseVi(t), next = v == null ? null : v * 1e6; if (next !== risk) onRisk(next); };
  const latest = useRef(commit); latest.current = commit; // hẹn giờ gọi bản mới nhất, không ghi đè lệnh vừa thêm
  useEffect(() => () => { if (wait.current) clearTimeout(wait.current); }, []);
  return (
    <div className="bm-risk">
      <Field label="Chịu mất nếu hỏng rồi kẹt sàn, cho một mã" hint="triệu đồng"><input inputMode="decimal" data-testid="bm-risk" placeholder="Ví dụ 5" value={text} aria-invalid={bad || undefined}
        onChange={(e) => { const t = e.target.value; setText(t); if (wait.current) clearTimeout(wait.current); wait.current = setTimeout(() => latest.current(t), 400); }} onBlur={() => commit(text)} /></Field>
      {bad ? <p className="bm-warn" role="alert">Nhập một số, ví dụ 5 hoặc 2,5.</p> : null}
    </div>
  );
}

/** Ghi một lệnh đã mua. Giá hỏng lúc mua lấy từ kế hoạch ở tối hôm trước ngày mua. */
export function LotForm({ a, today, edit, onSave, onCancel }: { a: MineInput; today: string; edit?: HeldLot | null; onSave: (l: HeldLot) => void; onCancel: () => void }) {
  const asOf = a.steps.dates[a.steps.dates.length - 1].slice(0, 10), close = a.steps.bars[a.steps.bars.length - 1].close;
  const [qty, setQty] = useState(edit ? px(edit.qty) : ""), [price, setPrice] = useState(""), [bought, setBought] = useState(edit?.bought ?? asOf), [plan, setPlan] = useState<LotPlan | null>(edit?.plan ?? null), [own, setOwn] = useState(""), [error, setError] = useState<string | null>(null);
  const at = { step: stopAtBuy(a.steps.dates, planSeries(a, "step"), bought), stop: stopAtBuy(a.steps.dates, planSeries(a, "stop"), bought) }, chosen: LotPlan = plan && (plan === "own" || at[plan] != null) ? plan : at.step != null ? "step" : "own";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = parseVi(qty), p = parseVi(price), s = chosen === "own" ? parseVi(own) : at[chosen];
    const wrong = !q || q < 1 || !Number.isInteger(q) ? "Số cổ phải là số nguyên, ví dụ 1.000."
      : !p ? "Nhập giá mua bằng đồng, ví dụ 13.650."
      : close >= 1000 && p < 1000 ? "Giá mua tính bằng đồng, không phải nghìn đồng: ví dụ 13.650."
      : !/^\d{4}-\d{2}-\d{2}$/.test(bought) || bought > today ? "Ngày mua không được sau hôm nay."
      : !s ? "Nhập giá hỏng bằng đồng."
      : chosen === "own" && close >= 1000 && s < 1000 ? "Giá hỏng tính bằng đồng, ví dụ 12.500."
      : chosen === "own" && s >= close ? `Giá hỏng phải thấp hơn giá đóng cửa gần nhất ${px(close)}.` : null;
    setError(wrong);
    if (!wrong) onSave({ id: edit?.id ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, qty: q!, price: p!, bought, plan: chosen, stop0: s!, basis: asOf });
  };
  return (
    <form className="bm-lot-form" data-testid="bm-lot-form" onSubmit={submit}>
      <Field label="Số cổ đã mua"><input name="qty" inputMode="numeric" value={qty} placeholder="Ví dụ 1.000" onChange={(e) => setQty(e.target.value)} /></Field>
      <Field label="Giá mua" hint="đồng"><input name="price" inputMode="numeric" value={price} placeholder={`Ví dụ ${px(close)}`} onChange={(e) => setPrice(e.target.value)} /></Field>
      <Field label="Ngày mua"><input name="bought" type="date" max={today} value={bought} onChange={(e) => setBought(e.target.value)} /></Field>
      <Field label="Giá hỏng theo"><select name="plan" value={chosen} onChange={(e) => setPlan(e.target.value as LotPlan)}>
        {(["step", "stop"] as const).map((k) => (at[k] != null ? <option key={k} value={k}>{PLAN_TEXT[k]}: {px(tickUp(a.venue, at[k]!))} lúc mua</option> : null))}
        <option value="own">{PLAN_TEXT.own}</option>
      </select></Field>
      {chosen === "own" ? <Field label="Giá hỏng" hint="đồng"><input name="own" inputMode="numeric" value={own} onChange={(e) => setOwn(e.target.value)} /></Field> : null}
      {chosen === "stop" ? <p className="bm-dim">Cắt lỗ tham chiếu nằm rất sát giá, dễ bị chạm trong biến động thường ngày.</p> : null}
      {a.actions.some((d) => d.slice(0, 10) > bought && d.slice(0, 10) <= asOf) ? <p className="bm-dim">Sau ngày mua có ngày quyền: nhập giá vốn đã trừ quyền, không phải giá khớp lúc đó.</p> : null}
      {error ? <p className="bm-warn" role="alert">{error}</p> : null}
      <div className="bm-switch"><button type="submit" className="ws-btn ws-btn-on">Lưu lệnh</button><button type="button" className="ws-btn" onClick={onCancel}>Thôi</button></div>
    </form>
  );
}

/** Tính thử khi chưa giữ: người dùng gõ số cổ CỦA HỌ, máy trả số tiền có thể mất; giới hạn đứng sau. */
function TryBuy({ a, risk }: { a: MineInput; risk: number | null }) {
  const n = a.steps.bars.length - 1, close = a.steps.bars[n].close, day = a.steps.days[n], [qty, setQty] = useState("1.000"), [own, setOwn] = useState(px(tickUp(a.venue, close * 0.92)));
  const q = parseVi(qty), stop = day.stage ? tickUp(a.venue, day.stop!) : parseVi(own), exit = stop ? afterFloors(a.venue, stop) : null, cap = risk && stop ? maxQty(risk, 0, close, stop, a.venue) : null;
  const wrong = !q || !Number.isInteger(q) ? "Nhập số cổ, ví dụ 1.000." : !stop ? "Nhập giá hỏng bằng đồng." : stop >= close ? `Giá hỏng phải thấp hơn giá đóng cửa ${px(close)}.` : null;
  return (
    <div className="bm-result" data-testid="bm-try">
      <div className="bm-form">
        <Field label="Nếu mua" hint="cổ"><input name="try" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        {day.stage ? null : <Field label="Giá hỏng bạn tự đặt" hint="đồng, số mẫu"><input name="own" inputMode="numeric" value={own} onChange={(e) => setOwn(e.target.value)} /></Field>}
      </div>
      {wrong ? <p className="bm-dim">{wrong}</p> : <>
        <p className="bm-say">Hỏng rồi kẹt {STUCK_SESSIONS} phiên sàn: {result(pnl(q!, close, exit!))}, có thể hơn</p>
        <p>Bán được đúng giá hỏng {px(stop!)}: {result(pnl(q!, close, stop!))}.</p>
        <LossBox qty={q!} price={close} stop={stop!} exit={exit!} cap={cap} />
        {cap == null ? <p>Nhập mức chịu mất ở trên để biết số cổ tối đa.</p>
          : cap === 0 ? <p>Với mức chịu mất {mil(risk!)}, chưa mua được một lô {px(100)} cổ ở mã này.</p>
          : <p>{q! > cap ? <><b>{px(q!)} cổ vượt giới hạn.</b> Tối đa</> : "Tối đa"} {px(cap)} cổ với mức chịu mất {mil(risk!)}, chỉ đúng nếu mua không quá {px(close)}. Đây là trần, không phải gợi ý mua.</p>}
        {day.stage > 1 ? <p>Bạn không có hàng từ các bước trước, nên đây không phải bước {day.stage} của bạn.</p> : null}
        {day.stage === 1 ? <p>Ảnh chỉ vào 5 trên 100 phần tiền ở bước này, trần có thể rộng hơn thế nhiều.</p> : null}
      </>}
    </div>
  );
}

export interface BaseMapMineProps { a: MineInput; mine: Mine; onMine: (next: Mine) => void; today: string; /** Ghi kết quả của từng lệnh ở mức bán của chính nó (cờ mtfBaseLife). */ perLot?: boolean }
export default function BaseMapMine({ a, mine, onMine, today, perLot = false }: BaseMapMineProps) {
  const lots = mine.lots[a.ticker], n = a.steps.bars.length - 1, close = a.steps.bars[n].close, asOf = a.steps.dates[n].slice(0, 10);
  const [mode, setMode] = useState<"" | "try" | "add">(""), [edit, setEdit] = useState<HeldLot | null>(null), [asking, setAsking] = useState<string | null>(null);
  const rows = useMemo(() => (lots ? lotRows(a, lots) : []), [a, lots]), h = useMemo(() => holdingOf(a, rows), [a, rows]), held = rows.length > 0, usable = rows.length > h.stale.length;
  // Nhớ số mất khi kẹt của mã đang mở, để cộng với các mã khác.
  useEffect(() => { const s = mine.seen[a.ticker]; if (held && usable && !h.stale.length && (!s || s.asOf !== asOf || Math.round(s.stuck) !== Math.round(h.stuck))) onMine({ ...mine, seen: { ...mine.seen, [a.ticker]: { stuck: h.stuck, asOf } } }); }, [held, usable, h, asOf, a.ticker, mine, onMine]);
  const lost = Math.max(0, -h.stuck), over = mine.risk != null && lost > mine.risk, room = mine.risk != null && h.stop != null && !h.failed.length && !h.stale.length ? maxQty(mine.risk, lost, close, h.stop, a.venue) : null, all = allStuck(mine), hot = useMemo(() => ceilingDays(a), [a]);
  const save = (l: HeldLot) => { const cur = lots ?? []; onMine(withLots(mine, a.ticker, cur.some((x) => x.id === l.id) ? cur.map((x) => (x.id === l.id ? l : x)) : [...cur, l])); setMode(""); setEdit(null); };
  const one = rows.length === 1 && !rows[0].state.stale ? rows[0] : null, base = one ? (one.state.failed ? close : tickUp(a.venue, one.state.stop)) : 0;
  return (
    <section className="bm-card" data-testid="bm-mine" data-held={held || undefined} aria-label="Của bạn">
      <p className="bm-dim">Của bạn. Chỉ lưu trên máy này, tính theo giá đóng cửa {dateVi(asOf)}.</p>
      {held && usable ? <>
        <p className="bm-say">{h.failed.length ? "Kẹt thêm" : "Hỏng rồi kẹt"} {STUCK_SESSIONS} phiên sàn: {result(h.stuck)}, có thể hơn</p>
        <p>{h.failed.length ? `Bán được ở giá đóng cửa gần nhất ${px(close)}` : "Bán được đúng giá hỏng"}: {result(h.atStop)}. Giá thật khi hỏng thường thấp hơn 1,8%.</p>
        {h.stale.length ? <p className="bm-warn" data-testid="bm-partial">Mới tính {rows.length - h.stale.length} trên {rows.length} lệnh. Nhập lại lệnh còn thiếu mới biết đủ số tiền có thể mất và còn mua thêm được bao nhiêu.</p> : null}
        {over ? <p className="bm-warn">Đang giữ {px(h.qty)} cổ. Hỏng rồi kẹt mất {mil(lost)}, hơn mức bạn nhập {mil(lost - mine.risk!)}.</p>
          : room != null ? <p>Dưới giới hạn {px(room)} cổ, nếu mua thêm không quá {px(close)}. Đây là trần, không phải gợi ý mua thêm.</p> : null}
        {one ? <LossBox qty={one.lot.qty} price={one.lot.price} stop={base} exit={afterFloors(a.venue, base)} cap={room != null ? one.lot.qty + room : null} /> : null}
        {h.failed.length ? <p className="bm-ev">Giữ lại một phần sau khi hỏng? Đã thử trên 130 lần hỏng ở bước 2: khoảng 3/4 không khá hơn bán hết.</p> : null}
      </> : null}
      {held ? <ul className="bm-lots">{rows.map(({ lot, state }) => (
        <li key={lot.id} data-testid="bm-lot">
          <span><b>{px(lot.qty)} cổ</b> giá {px(lot.price)}, mua {dateVi(lot.bought)}</span>
          {state.stale ? <span className="bm-warn">Có ngày quyền {dateVi(state.stale)} sau khi bạn nhập. Giá vốn và giá hỏng cũ không còn cùng gốc, hãy nhập lại.</span>
            : state.failed ? <span className="bm-warn">Hỏng ngày {dateVi(state.failed.date)}: đóng cửa {px(state.failed.close)}, dưới giá hỏng {px(tickUp(a.venue, state.stop))}.</span>
            : <span>Giá hỏng {px(tickUp(a.venue, state.stop))}, theo {PLAN_TEXT[lot.plan].toLowerCase()}{state.stop > lot.stop0 ? `. Lúc mua ${px(tickUp(a.venue, lot.stop0))}, chỉ nâng` : ""}.</span>}
          {perLot && !state.stale ? <span data-testid="bm-lot-result">{state.failed ? `Bán ở giá đóng cửa ${px(close)}` : "Bán đúng giá đó"}: {result(pnl(lot.qty, lot.price, state.failed ? close : Math.min(close, tickUp(a.venue, state.stop))))}, đã tính phí.</span> : null}
          {!state.stale && !state.sellable ? <span className="bm-dim">Sớm nhất chiều T+2 mới bán được.</span> : null}
          <span className="bm-switch">
            <button type="button" className="ws-btn" onClick={() => { setEdit(lot); setMode("add"); }}>Nhập lại</button>
            {asking === lot.id ? <><button type="button" className="ws-btn" data-testid="bm-lot-drop" onClick={() => { onMine(withLots(mine, a.ticker, lots!.filter((x) => x.id !== lot.id))); setAsking(null); }}>Xoá hẳn</button><button type="button" className="ws-btn" onClick={() => setAsking(null)}>Giữ lại</button></>
              : <button type="button" className="ws-btn" onClick={() => setAsking(lot.id)}>Đã bán, xoá</button>}
          </span>
        </li>
      ))}</ul> : null}
      {all ? <p className="bm-ev" data-testid="bm-all">Mọi mã cùng kẹt: mất {mil(all.lost)} trên {all.tickers} mã bạn đã ghi{all.missing ? `, chưa tính ${all.missing} mã` : ""}{all.oldest && all.oldest < asOf ? `. Có số tính từ ${dateVi(all.oldest)}, mở lại mã đó để tính mới` : ""}.</p> : null}
      <div className="bm-switch">
        {(lots?.length ?? 0) < MAX_LOTS ? <button type="button" className="ws-btn" data-testid="bm-hold" aria-pressed={mode === "add"} onClick={() => { setEdit(null); setMode(mode === "add" ? "" : "add"); }}>{held ? "Ghi thêm lệnh" : "Tôi đang giữ mã này"}</button> : null}
        {held ? null : <button type="button" className="ws-btn" data-testid="bm-calc" aria-pressed={mode === "try"} onClick={() => setMode(mode === "try" ? "" : "try")}>Tính tiền có thể mất</button>}
      </div>
      {mode || held ? <RiskField risk={mine.risk} onRisk={(risk) => onMine({ ...mine, risk })} /> : null}
      {mode === "add" ? <LotForm key={edit?.id ?? "new"} a={a} today={today} edit={edit} onSave={save} onCancel={() => { setMode(""); setEdit(null); }} /> : null}
      {mode === "try" && !held ? <TryBuy key={a.ticker} a={a} risk={mine.risk} /> : null}
      {(mode === "try" || held) && hot != null && hot >= HOT.min ? <p className="bm-ev" data-testid="bm-hot">{hot}/{HOT.days} phiên gần đây đóng cửa giá trần. Mã có dấu hiệu này: 100 lần có khoảng 2 lần gặp từ 2 phiên sàn trắng liền trong 60 phiên, mã khác chưa tới 1. Không nói hướng giá.</p> : null}
      {mode === "try" || held ? <p className="bm-dim">Phí, thuế và chênh lệch giá tính gộp 0,6% một vòng.{a.venue === "HOSE" || a.venue === "HNX" ? "" : " Giá sàn ở mã này chỉ là ước tính theo biên độ 15%."}</p> : null}
    </section>
  );
}
