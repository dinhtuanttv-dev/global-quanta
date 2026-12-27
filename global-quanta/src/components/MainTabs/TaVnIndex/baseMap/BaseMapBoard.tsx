// Bảng Nền giá (cờ mtfBaseBoard, T-262; vẽ lại T-266 theo mẫu người dùng duyệt 27/12): ba ô số lớn, bản đồ bước, điều kiện kế tiếp, chia tiền.
// Mã đang có bước -> thang 4 bước; chưa có bước mà đang có nền -> nền, pivot, cắt lỗ tham chiếu. Chỉ MÔ TẢ: không câu nào khuyên mua hay bán.
import { useMemo, useState, type ReactNode } from "react";
import { STEP_PART, nextStep, stepGate, type StepsDoc } from "../../../../lib/quant-core/base-map/steps";
import { tickUp } from "../../../../lib/quant-core/base-map/ladderMoney";
import { dateVi, numVi } from "../shared/analysisUi";
import BaseMapMine from "./BaseMapMine";
import { STEP_EVIDENCE, STEP_NAMES, StepMore, Zones, firstNeed, stepCardText } from "./BaseMapSteps";
import type { BaseMapLeadProps } from "./BaseMapLead";
import BaseLife, { BaseLedger, lifeOf, lifeTitle } from "./BaseLife";
import { BaseRace, ExitClockCard, LockRisk } from "./BaseExit";
import StepMap from "./StepMap";
import { buildStepMap, partIn, planResult } from "./stepMapModel";
import { holdingOf, lotRows } from "./mineCalc";
import { parseVi } from "./mineStore";
import type { BaseMapDoc } from "../../../../lib/quant-core/base-map/types";

const px = (v: number) => numVi(v, 0), pc = (x: number) => `${numVi(Math.abs(x) * 100, 1)}%`;
export const PLAN_KEY = "gq.ta.baseMapPlan.1";
export const KEEP = 10;
/** Phần của số tiền dự định bị mất nếu cả bốn phần cùng tới giá hỏng của bước (5 phần cách 20%, 85 phần cách 8%). Cùng số với phép đo. */
export const PLAN_RISK = 0.078;
/** Phép đo T-261 (docs/mtf-nen-gia/thang-4-buoc.md mục 8): 311 chuỗi, HOSE và HNX, 2014 tới 2020, sau phí. Đơn vị = mức chịu lỗ dự kiến. */
export const WAYS = [
  { name: "Chia 4 bước", avg: 0.1039, bad: -0.3623 }, { name: "Mua một lần ở bước 1", avg: 0.0481, bad: -1.3652 }, { name: "Mua một lần ở bước 3", avg: 0.2131, bad: -1.2047 },
] as const;
const REACH = "Trong 311 lần có bước 1 (2014 tới 2020), 29 lần đi tới bước 4, khoảng 9 trên 100.";
const BASE_EVIDENCE = "Phá vỡ nền trong giai đoạn 2 theo luật Cấu trúc MTF từng được kiểm định và không đạt (−2,8%, 76 lần).";
const mil = (dong: number) => `${dong < 0 ? "−" : ""}${numVi(Math.abs(dong) / 1e6, 1)} triệu`;
const STAGE_VI = { S1: "Giai đoạn 1, tích lũy", S2: "Giai đoạn 2, tăng", S3: "Giai đoạn 3, phân phối", S4: "Giai đoạn 4, giảm" } as const;
const MIN_PLAN = 1, MAX_PLAN = 1e6; // triệu đồng
/** Số tiền dự định (đồng); hỏng hoặc chưa có -> null. */
export const readPlan = (): number | null => { try { const n = Number(window.localStorage.getItem(PLAN_KEY)); return Number.isFinite(n) && n >= MIN_PLAN * 1e6 && n <= MAX_PLAN * 1e6 ? n : null; } catch { return null; } };

interface TileProps { id: string; label: string; value: string; note: ReactNode; bad?: boolean }
const Tile = ({ id, label, value, note, bad }: TileProps) => <div className="bm-tile3" data-tone={bad ? "bad" : undefined} data-testid={id}><dt>{label}</dt><dd><b>{value}</b><span>{note}</span></dd></div>;
const Say = ({ label, children }: { label: string; children: ReactNode }) => <p><b>{label}</b>{children}</p>;

function PlanMoney({ amount, onAmount, at, doc, active }: { amount: number; onAmount: (dong: number) => void; at: readonly number[]; doc: StepsDoc; active: boolean }) {
  const [open, setOpen] = useState(active), [draft, setDraft] = useState(() => numVi(amount / 1e6, 1)), typed = parseVi(draft), bad = typed == null || typed < MIN_PLAN || typed > MAX_PLAN;
  const risk = amount * PLAN_RISK, most = Math.max(...WAYS.map((w) => w.avg)), worst = Math.min(...WAYS.map((w) => w.bad));
  return (
    <details className="bm-fold" open={open} onToggle={(e) => setOpen(e.currentTarget.open)} data-testid="bm-plan">
      <summary>{active ? "Chia tiền theo bước" : "Mô phỏng chia tiền theo thang 4 bước"}<span className="bm-dim">{active ? `dự định ${mil(amount)}` : "mã này chưa có bước"}</span></summary>
      <div>
        <div className="bm-amount">
          <label htmlFor="bm-plan-n">Số tiền định dành cho mã này</label>
          <input id="bm-plan-r" type="range" min="10" max="500" step="10" aria-label="Kéo chọn nhanh từ 10 tới 500 triệu đồng" value={Math.min(500, amount / 1e6)} onChange={(e) => { const v = Number(e.target.value); setDraft(numVi(v, 1)); onAmount(v * 1e6); }} />
          <span className="bm-unit"><input id="bm-plan-n" inputMode="decimal" autoComplete="off" value={draft} aria-invalid={bad} aria-describedby={bad ? "bm-plan-err" : undefined} onChange={(e) => { setDraft(e.target.value); const v = parseVi(e.target.value); if (v != null && v >= MIN_PLAN && v <= MAX_PLAN) onAmount(v * 1e6); }} /> triệu</span>
        </div>
        {bad ? <p className="bm-warn" id="bm-plan-err" role="alert">Nhập từ 1 tới 1.000.000 triệu. Các số bên dưới vẫn theo {mil(amount)}.</p> : null}
        <div className="bm-alloc" aria-hidden="true">{STEP_PART.map((p, k) => <span key={k} style={{ flexGrow: p }} data-on={k < at.length || undefined}>{p >= 10 ? `${p}%` : ""}</span>)}<span style={{ flexGrow: KEEP }} data-keep /></div>
        <ol className="bm-parts">{STEP_PART.map((p, k) => <li key={k} data-on={k < at.length || undefined} aria-current={k + 1 === at.length ? "step" : undefined}><span>{k + 1}. {STEP_NAMES[k]}</span><b>{mil((amount * p) / 100)}</b>{at[k] != null ? <small>đạt {dateVi(doc.dates[at[k]])}</small> : null}</li>)}<li><span>Giữ lại</span><b>{mil((amount * KEEP) / 100)}</b></li></ol>
        <p className="bm-ev">Cách chia 5, 10, 25, 50 lấy từ bộ ảnh hướng dẫn. Chưa thấy nó lãi hơn mua một lần ở bước 3; bù lại, lần xấu nhẹ hơn nhiều vì phần lớn tiền chưa vào.</p>
        <h3 className="bm-h">Ba cách mua, cùng mức chịu lỗ dự kiến {mil(risk)}</h3>
        <table className="bm-ways">
          <thead><tr><th scope="col">Cách mua</th><th scope="col">Trung bình mỗi lần</th><th scope="col">Ngưỡng 5% lần xấu nhất</th></tr></thead>
          <tbody>{WAYS.map((w) => <tr key={w.name}><th scope="row">{w.name}</th><td><i data-k="avg" style={{ width: `${(w.avg / most) * 45}%` }} aria-hidden="true" />+{mil(w.avg * risk)}</td><td><i data-k="bad" style={{ width: `${(w.bad / worst) * 45}%` }} aria-hidden="true" />{mil(w.bad * risk)}</td></tr>)}</tbody>
        </table>
        <p className="bm-ev">Đo trên 311 lần bước 1 xuất hiện ở HOSE và HNX, 2014 tới 2020, đã trừ phí, tính cả lần không đi tiếp. Các mức trung bình đều chưa chắc khác 0. Kết quả quá khứ, không phải dự báo.</p>
      </div>
    </details>
  );
}

/** Chỉ số (VN-Index...): cùng bố cục, nhưng chỉ có nền và mốc 52 tuần. Thang 4 bước, tiền và "Của bạn" không áp cho chỉ số (T-268). */
export function IndexBoard({ doc, i, base, life = false }: { doc: StepsDoc; i: number; base: BaseMapDoc | null; /** Cờ mtfBaseLife. */ life?: boolean }) {
  const m = useMemo(() => buildStepMap(doc, i, null, base, "index"), [doc, i, base]), b = m.base, c = doc.bars[i].close, p2 = (v: number) => numVi(v, 2), hl = base?.hl52 ?? null, stage = base?.stage;
  const gap = (x: number) => (x <= c ? `Thấp hơn điểm hiện tại ${pc(1 - x / c)}` : `Cao hơn điểm hiện tại ${pc(x / c - 1)}`), title = b ? (life ? lifeTitle(b, c, lifeOf(doc, i, base, c), "điểm") : `Đang có nền: ${b.label}`) : "Chưa có nền đang hình thành";
  const tiles: TileProps[] = b ? [
    { id: "bm-pivot", label: "Pivot, đỉnh của nền", value: p2(b.pivot), note: gap(b.pivot) },
    { id: "bm-wrong", label: "Mức theo dõi phía dưới", value: b.stop != null ? p2(b.stop) : "Chưa có", note: b.stop != null ? `${gap(b.stop)}. Tính như cắt lỗ tham chiếu` : "Chỉ tính trong giai đoạn 2 và 3", bad: b.stop != null },
    { id: "bm-low", label: "Đáy của nền", value: p2(b.low), note: `Sâu ${pc(1 - b.low / b.pivot)} từ pivot` },
  ] : [
    { id: "bm-close", label: "Điểm hiện tại", value: p2(c), note: `Đóng cửa ${dateVi(doc.dates[i])}` },
    { id: "bm-high", label: "Đỉnh 52 tuần", value: hl ? p2(hl.hi) : "Chưa có", note: hl ? gap(hl.hi) : "Chưa đủ dữ liệu" },
    { id: "bm-wrong", label: "Đáy 52 tuần", value: hl ? p2(hl.lo) : "Chưa có", note: hl ? gap(hl.lo) : "Chưa đủ dữ liệu" },
  ];
  return (
    <div className="bm-lead bm-board" data-testid="bm-board">
      <section className="bm-card" data-testid="bm-steps" data-kind="index" data-view={b ? "base" : "none"} aria-label="Bản đồ nền của chỉ số">
        <div><p className="bm-say">{title}</p><p className="bm-dim">{b ? `Nền bắt đầu ${dateVi(b.since)}. ` : ""}Tính tới phiên đã đóng {dateVi(doc.dates[i])}. Chưa phải tín hiệu mua.</p></div>
        {life && b && base ? <BaseLife key={doc.dates[i]} doc={doc} i={i} base={base} b={b} from={m.from} venue={null} digits={2} /> : <>
          <dl className="bm-three">{tiles.map((x) => <Tile key={x.id} {...x} />)}</dl>
          <StepMap m={m} doc={doc} names={STEP_NAMES} amount={0} digits={2} say={`${title}. ${tiles.map((x) => `${x.label}: ${x.value}`).join(". ")}`} />
        </>}
        <div className="bm-says">
          {stage && stage.now !== "NA" ? <Say label="Giai đoạn">{`${STAGE_VI[stage.now]}${stage.since ? `, từ ${dateVi(stage.since)}` : ""}.`}</Say> : null}
          {b && !life ? <Say label="Đổi khi">{`Đóng cửa trên ${p2(b.pivot)} là phá vỡ nền.${b.stop != null ? ` Đóng cửa dưới ${p2(b.stop)} là chạm mức theo dõi.` : ""} Chưa kiểm định riêng cho chỉ số.`}</Say> : null}
          <div data-testid="bm-lead-index"><Say label="Thang 4 bước và phần Của bạn">Chỉ tính cho cổ phiếu, không tính cho chỉ số. Chọn một mã, ví dụ FPT, để xem.</Say></div>
        </div>
      </section>
      {life ? <BaseLedger doc={doc} i={i} base={base} /> : null}
    </div>
  );
}

export default function BaseMapBoard({ ticker, doc, i, venue, marks, onMarks, input, mine, onMine, held, today, base = null, life = false, exit = false }: BaseMapLeadProps) {
  const [plan, setPlan] = useState(readPlan), amount = plan ?? 1e8, save = (v: number) => { setPlan(v); try { window.localStorage.setItem(PLAN_KEY, String(v)); } catch { /* bộ nhớ bị chặn: chỉ mất phần nhớ */ } };
  const t = useMemo(() => stepCardText(doc, i, venue), [doc, i, venue]), kind = t?.kind === "active" || t?.kind === "failed" ? t.kind : "other";
  const m = useMemo(() => buildStepMap(doc, i, venue, base, kind), [doc, i, venue, base, kind]);
  const lots = input ? mine.lots[ticker] : undefined, own = useMemo(() => (input && lots?.length ? holdingOf(input, lotRows(input, lots)) : null), [input, lots]);
  if (!t) return null;
  const c = doc.bars[i].close, b = m.base, k = m.steps.length, rest = t.lines.filter((x) => !x.startsWith("Giá hỏng: ")), under = (x: number) => (x <= c ? `Thấp hơn giá hiện tại ${pc(1 - x / c)}` : `Cao hơn giá hiện tại ${pc(x / c - 1)}`);
  const stop = kind === "active" ? tickUp(venue, doc.days[i].stop!) : kind === "failed" ? tickUp(venue, doc.chains.find((x) => x.end === i)!.stop) : null, gate = t.stage ? null : stepGate(doc, i);
  let title = t.title, tiles: TileProps[], says: [string, ReactNode][];
  if (stop != null) {
    // Đang giữ lệnh thật thì ba ô theo lệnh của người dùng, không theo thang giả định.
    const real = own && own.qty > 0 && !own.failed.length && own.stop != null ? own : null, skipped = own?.stale.length ? ` Chưa tính ${own.stale.length} lệnh cần nhập lại.` : "";
    // Nhiều lệnh khác giá hỏng: một mức không khớp với tổng tiền tính theo từng lệnh.
    const marksOf = life && real ? [...new Set(lotRows(input!, lots!).filter((r) => !r.state.stale && !r.state.failed).map((r) => tickUp(venue, r.state.stop)))].sort((p, q) => q - p) : [], many = marksOf.length > 1;
    const sold = kind === "failed" ? c : stop, res = planResult(m.steps, amount, sold);
    tiles = [
      real ? { id: "bm-in", label: "Bạn đang giữ", value: `${px(real.qty)} cổ`, note: `Theo lệnh bạn ghi.${skipped}` } : { id: "bm-in", label: "Đã vào nếu theo thang", value: mil((amount * partIn(k)) / 100), note: `${k} trên 4 bước, ${partIn(k)}% số tiền dự định` },
      real && many ? { id: "bm-wrong", label: "Sai khi đóng cửa dưới", value: `${marksOf.length} mức`, note: `${marksOf.map(px).join(", ")}. Mỗi lệnh một mức, xem ở Của bạn`, bad: true } : real ? { id: "bm-wrong", label: "Sai khi đóng cửa dưới", value: px(real.stop!), note: `${under(real.stop!)}. Giá hỏng của lệnh, chỉ nâng`, bad: true } : { id: "bm-wrong", label: "Sai khi đóng cửa dưới", value: px(stop), note: kind === "failed" ? `Đã hỏng phiên này: đóng cửa ${px(c)}` : `${under(stop)}. Chỉ nâng, không hạ`, bad: true },
      real ? { id: "bm-loss", label: many ? `${real.atStop < 0 ? "Mất" : "Còn lời"} nếu mỗi lệnh bán đúng mức của nó` : real.atStop < 0 ? "Mất nếu bán đúng giá đó" : "Còn lời nếu bán đúng giá đó", value: mil(real.atStop), note: `Đã tính phí. Kẹt sàn thì ${real.stuck < 0 ? `mất tới ${mil(-real.stuck)}` : "lời ít hơn"}, có thể hơn.${skipped}`, bad: real.atStop < 0 }
        : { id: "bm-loss", label: kind === "failed" ? "Kết quả theo giá đóng cửa" : res < 0 ? "Mất nếu bán đúng giá đó" : "Còn lời nếu bán đúng giá đó", value: mil(res), note: `${pc(res / amount)} số tiền dự định, đã tính phí. ${kind === "failed" ? "Bán được sớm nhất ở phiên sau" : "Kẹt sàn thì tệ hơn"}`, bad: res < 0 },
    ];
    says = [[kind === "failed" ? "Đọc thêm" : k < 4 ? `Bước ${k + 1} khi` : "Bước kế", rest.join(" ")], ["Đã đo", `${t.evidence ?? ""}${k < 4 ? ` ${REACH}` : ""}`]];
  } else if (b) {
    title = life ? lifeTitle(b, c, lifeOf(doc, i, base, c), "giá") : `Đang có nền: ${b.label}`;
    tiles = [
      { id: "bm-pivot", label: "Pivot, đỉnh của nền", value: px(b.pivot), note: under(b.pivot) },
      b.stop != null ? { id: "bm-wrong", label: "Cắt lỗ tham chiếu", value: px(b.stop), note: under(b.stop), bad: true } : { id: "bm-wrong", label: "Cắt lỗ tham chiếu", value: "Chưa có", note: "Chỉ tính trong giai đoạn 2 và 3" },
      { id: "bm-low", label: "Đáy của nền", value: px(b.low), note: `Sâu ${pc(1 - b.low / b.pivot)} từ pivot` },
    ];
    says = [...(life ? [] : [["Đổi khi", `Đóng cửa trên ${px(b.pivot)} là phá vỡ nền.${b.stop != null ? ` Đóng cửa dưới ${px(b.stop)} là chạm mức cắt lỗ tham chiếu.` : ""}`] as [string, ReactNode]]), ["Đã đo", BASE_EVIDENCE],
      ["Thang 4 bước", gate?.code === "strong" ? `Chưa áp dụng: giá thấp hơn đỉnh một năm ${pc(gate.under)}, thang chỉ xét mã đã giảm từ 25%.` : `${t.title}. ${rest.join(" ")}`]];
  } else {
    const need = firstNeed(doc, i, venue), high = gate && "under" in gate ? gate.under : null;
    tiles = [
      { id: "bm-close", label: "Giá hiện tại", value: px(c), note: high != null ? `Thấp hơn đỉnh một năm ${pc(high)}` : `Đóng cửa ${dateVi(doc.dates[i])}` },
      { id: "bm-need", label: "Bước 1 cần đóng cửa từ", value: need != null ? px(need) : "Chưa thể", note: need != null ? `${under(need)}, kèm giá trị giao dịch gấp đôi` : "Xem lý do bên dưới" },
      { id: "bm-wrong", label: "Giá hỏng", value: "Chưa có", note: "Chưa có theo thang 4 bước. Vẫn tính thử được ở phần Của bạn" },
    ];
    says = [[t.kind === "wait" ? "Để tới bước 1" : "Vì sao chưa có bước", gate?.code === "strong" ? `Giá thấp hơn đỉnh một năm ${pc(gate.under)}, thang chỉ xét mã đã giảm từ 25%. Mã cũng chưa có nền đang hình thành.` : rest.join(" ")], ["Đã đo", `${STEP_EVIDENCE[0].replace("Sau bước này", "Sau bước 1 được")} Tới bước 1 không có nghĩa là nên mua.`]];
    if (t.kind === "expired") says = [["Đọc thêm", rest.join(" ")]];
  }
  const nx = kind === "active" ? nextStep(doc, i) : null, money = own?.qty ? "Ba ô số theo lệnh bạn ghi; nhãn trên hình theo số tiền dự định." : k ? "Giả định mua ở giá mở cửa phiên sau mỗi bước." : "";
  const mineCard = input ? <BaseMapMine key={`mine-${ticker}`} a={input} mine={mine} onMine={onMine} today={today} perLot={life} /> : null;
  const say = `${title}. ${tiles.map((x) => `${x.label}: ${x.value}`).join(". ")}`;
  return (
    <div className="bm-lead bm-board" data-testid="bm-board">
      {held ? mineCard : null}
      <section className="bm-card" data-testid="bm-steps" data-kind={t.kind} data-view={stop != null ? "steps" : b ? "base" : "none"} aria-label="Bản đồ bước">
        <div><p className="bm-say">{title}</p><p className="bm-dim">{b ? `${b.stage2 ? "Giai đoạn 2. " : ""}Nền bắt đầu ${dateVi(b.since)}. ` : ""}Tính tới phiên đã đóng {dateVi(doc.dates[i])}. {money} Chưa phải tín hiệu mua.</p></div>
        {life && b && base && stop == null ? <BaseLife key={`${ticker}-${doc.dates[i]}`} doc={doc} i={i} base={base} b={b} from={m.from} venue={venue} /> : <>
          <dl className="bm-three">{tiles.map((x) => <Tile key={x.id} {...x} />)}</dl>
          <StepMap m={m} doc={doc} names={STEP_NAMES} amount={amount} say={say} />
        </>}
        {k ? <ol className="bm-steplist" data-testid="bm-steplist">{m.steps.map((s, j) => <li key={s.i}><span>{j + 1}. {STEP_NAMES[j]}<small>{dateVi(doc.dates[m.from + s.i])}{s.times != null ? `, giá trị giao dịch gấp ${numVi(s.times, 1)} lần` : ""}</small></span><b>+{numVi((amount * STEP_PART[j]) / 1e8, 1)}, tổng {mil((amount * partIn(j + 1)) / 100)}</b></li>)}</ol> : null}
        <div className="bm-says">{says.map(([l, x]) => <Say key={l} label={l}>{x}</Say>)}{venue === "UPCOM" ? <Say label="Lưu ý">Số đo lấy từ HOSE và HNX, UPCoM chưa đủ mẫu.</Say> : null}</div>
        {nx ? <Zones doc={doc} i={i} venue={venue} brief /> : null}
        <StepMore marks={marks} onMarks={onMarks} />
      </section>
      {life ? <BaseLedger doc={doc} i={i} base={base} /> : null}
      {exit ? <BaseRace doc={doc} i={i} base={base} /> : null}
      {held ? null : mineCard}
      {exit ? <><ExitClockCard key={`clock-${ticker}`} doc={doc} i={i} venue={venue} input={input} lots={lots} /><LockRisk doc={doc} i={i} base={base} venue={venue} /></> : null}
      {input ? <PlanMoney key={`${ticker}-${kind === "active"}`} amount={amount} onAmount={save} at={kind === "active" ? doc.days[i].at : []} doc={doc} active={kind === "active"} /> : <p className="bm-dim">Đang phát lại: phần tiền chỉ chạy ở hiện tại.</p>}
    </div>
  );
}
