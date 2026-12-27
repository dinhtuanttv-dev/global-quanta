// Thẻ "Thang 4 bước" và danh sách mã đang có bước (T-258). Chỉ MÔ TẢ: mỗi trạng thái đi kèm số đo thật, không có câu nào khuyên mua.
import { useState, type ReactNode } from "react";
import { STEP_RULE, chainAt, lastEnded, nextStep, stepGate, type NextNeed, type StepGate, type StepsDoc } from "../../../../lib/quant-core/base-map/steps";
import { nextRange, tickDown, tickUp } from "../../../../lib/quant-core/base-map/ladderMoney";
import type { Venue } from "../../../../lib/price-action/market";
import type { StructureSummaryDoc } from "../../../../hooks/useStructure";
import { dateVi, numVi } from "../shared/analysisUi";

export const STEP_NAMES = ["Thăm dò", "Phá vùng hẹp", "Vượt đỉnh 6 tháng", "Phá lại"] as const;
/** Số đo của từng bước: HOSE và HNX, từ 10 tỷ mỗi phiên, 2021 tới 14/08/2026, đã trừ phí 0,6% (docs/mtf-nen-gia/thang-4-buoc.md). */
export const STEP_EVIDENCE = [
  "Sau bước này 20 phiên, trung bình kém các mã cùng ngày 2,5% sau phí (487 lần, 2021 tới 8/2026).",
  "Sau bước này 20 phiên, trung bình kém các mã cùng ngày 1,0% sau phí (2.413 lần, 2021 tới 8/2026).",
  "Sau bước này 20 phiên, chưa thấy hơn hay kém các mã cùng ngày (2.085 lần, 2021 tới 8/2026).",
  "100 lần thăm dò có khoảng 11 lần tới được đây, mã ngẫu nhiên cũng giảm sâu thì khoảng 12. Mới 47 lần, chưa đủ để nói tốt hay xấu.",
] as const;
const px = (v: number) => numVi(v, 0), pc = (x: number) => `${numVi(Math.abs(x) * 100, 1)}%`, signed = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${pc(x)}`, bn = (v: number) => `${numVi(v / 1e9, v < 1e11 ? 1 : 0)} tỷ`;

function needText(n: NextNeed): string {
  switch (n.code) {
    case "full": return "Đã đi hết 4 bước, không còn bước mua thêm.";
    case "waited": return `Đã quá ${STEP_RULE.waitBars} phiên chưa sang bước kế: thang ngừng xét bước mới, chỉ còn giá hỏng.`;
    case "young": return `Cần thêm ${n.more} phiên mới đủ dài để xét vùng co hẹp.`;
    case "tight": return `Vùng 10 phiên đã hẹp (${pc(n.width)}).`;
    case "wide": return `Vùng 10 phiên còn rộng ${pc(n.width)}, cần từ 10% trở xuống.`;
    case "break": return "Mốc là đỉnh cao nhất 120 phiên.";
    case "shallow": return `Từ đỉnh, giá mới lùi ${pc(n.depth)}, cần lùi ít nhất 5%.`;
    case "spoiled": return "Nhịp lùi quá sâu hoặc quá dài: phải có đỉnh mới rồi lùi lại từ đầu.";
    case "short": return `Nhịp lùi mới ${n.bars} phiên, cần thêm ${n.more} phiên.`;
    case "ready": return `Đã lùi ${pc(n.depth)}, chờ vượt lại đỉnh cũ.`;
  }
}
/** Số phiên trần liền ít nhất để đóng cửa trên `level`. */
export function soonest(venue: Venue | null, close: number, level: number): number { let n = 0, p = close; while (p <= level && n < 99) { const r = nextRange(venue, p); if (!r) break; p = r.ceil; n++; } return n; }
const needClose = (g: Extract<StepGate, { code: "wait" }>, venue: Venue | null): number => { const x = Math.max(tickUp(venue, g.atLeast), tickUp(venue, g.above)); return x <= g.above ? tickUp(venue, g.above + 1) : x; };
/** Giá đóng cửa tối thiểu ở phiên kế để có thể tới bước 1; null khi phiên kế chắc chắn chưa tới. */
export function firstNeed(doc: StepsDoc, i: number, venue: Venue | null): number | null {
  const g = stepGate(doc, i);
  return g?.code === "wait" && g.fresh && g.lowOk ? needClose(g, venue) : null;
}
/** Tiêu đề và các câu của thẻ tại phiên i. Hàm thuần để kiểm từng trạng thái. */
export interface StepCardText { kind: "none" | "wait" | "active" | "failed" | "expired"; title: string; stage: number; lines: string[]; warn?: string; evidence?: string }
export function stepCardText(doc: StepsDoc, i: number, venue: Venue | null): StepCardText | null {
  const day = doc.days[i];
  if (!day) return null;
  const c = doc.bars[i].close, range = nextRange(venue, c), up = (v: number) => tickUp(venue, v);
  if (day.ended === "stop") {
    const ch = lastEnded(doc, i)!, n = ch.at.length;
    return { kind: "failed", stage: n, title: `Hỏng ở bước ${n}: đóng cửa ${px(c)}, dưới giá hỏng ${px(up(ch.stop))}`, lines: ["Bán được sớm nhất ở phiên sau. Giá bán thật thường thấp hơn giá hỏng 1,8%, và khoảng 1 trên 20 lần thấp hơn từ 10,9%."], ...(n === 2 ? { evidence: "Giữ lại phần thăm dò được không? Đã thử trên 130 lần hỏng ở bước 2: khoảng 3/4 không khá hơn bán hết." } : {}) };
  }
  if (day.ended === "time") return { kind: "expired", stage: lastEnded(doc, i)!.at.length, title: `Hết hạn theo dõi ${STEP_RULE.maxBars} phiên, giá chưa hỏng`, lines: ["Thang ngừng tính cho mã này. Nếu đang giữ, dùng giá hỏng của lệnh ở phần Của bạn."] };
  if (!day.stage) {
    const g = stepGate(doc, i)!, prev = lastEnded(doc, i), out: StepCardText = { kind: "none", stage: 0, title: "", lines: [] };
    if (g.code === "history") { out.title = "Chưa xét: chưa đủ lịch sử giá"; out.lines.push(`Thang cần ${g.need} phiên, mã này mới có ${g.have}.`); }
    else if (g.code === "thin") { out.title = "Chưa xét: giao dịch còn mỏng"; out.lines.push(`Giá trị giao dịch trung bình 20 phiên ${bn(g.value)}, thang chỉ xét mã từ 10 tỷ.`); }
    else if (g.code === "jump") { out.title = "Chưa xét: có chỗ giá nhảy bất thường"; out.lines.push(`Ngày ${dateVi(g.date)} giá nhảy quá biên độ, nghi chưa điều chỉnh. Thang chờ đủ một năm sau ngày đó.`); }
    else if (g.code === "strong") { out.title = "Thang 4 bước không áp dụng cho mã này"; out.lines.push(`Giá thấp hơn đỉnh một năm ${pc(g.under)}, còn thang chỉ xét mã đã giảm từ 25%. Xem nền và pivot ở phần dưới.`); out.evidence = "Đây không phải điểm xấu: khoảng 3/4 tới 4/5 số đợt tăng từ 50% không bắt đầu bằng bước 1."; }
    else {
      const need = needClose(g, venue);
      out.kind = "wait";
      if (!g.fresh) { out.title = `${range ? "Phiên sau chắc chắn chưa tới" : "Chưa tới"} bước 1`; out.lines.push("Giá đã quay lên từ trước mà không đủ điều kiện. Phải lùi về dưới trung bình 50 phiên rồi vượt lại."); }
      else if (!g.lowOk) { out.title = `${range ? "Phiên sau chắc chắn chưa tới" : "Chưa tới"} bước 1`; out.lines.push("Đáy 60 phiên còn quá gần, giá chưa ngừng giảm đủ lâu."); }
      else if (range && need > range.ceil) { out.title = "Phiên sau chắc chắn chưa tới bước 1"; out.lines.push(`Phải đóng cửa từ ${px(need)}, cao hơn giá trần ${px(range.ceil)}.`); }
      else { out.title = range ? "Phiên sau có thể tới bước 1" : "Chưa tới bước 1"; out.lines.push(`Cần đóng cửa từ ${px(need)} (${signed(need / c - 1)}) và giá trị giao dịch từ ${bn(g.value)}, gấp đôi bình thường.${range ? " Chỉ khoảng 3 trên 100 lần như vậy thành bước 1 thật." : ""}`); }
    }
    if (prev && i - prev.end < 120) out.lines.push(`Lần trước ${prev.why === "stop" ? "hỏng" : "hết hạn"} ngày ${dateVi(doc.dates[prev.end])} ở bước ${prev.at.length}.`);
    return out;
  }
  const k = day.stage, today = day.last === i, stop = up(day.stop!), nx = nextStep(doc, i)!, lines: string[] = [];
  if (today && day.at.filter((x) => x === i).length > 1) lines.push("Hai bước đạt trong cùng một phiên, nên theo ảnh sẽ mua dồn một lúc.");
  if (today && k === 2) lines.push(`Giá hỏng nhảy từ ${px(up((1 - STEP_RULE.stop1) * doc.bars[day.at[0]].close))} lên ${px(stop)}, áp cho cả phần thăm dò.`);
  if (k === 3) { const from = Math.max(0, i - STEP_RULE.highBars + 1), top = Math.max(...doc.bars.slice(from, i + 1).map((b) => b.high)); if (c < top * 0.995) lines.push(`Giá còn dưới đỉnh một năm ${pc(1 - c / top)}.`); }
  if (nx.level != null) {
    const lv = tickDown(venue, nx.level), money = nx.value ? ` và giá trị giao dịch từ ${bn(nx.value)}` : "";
    if (!range) lines.push(`Sang bước ${k + 1} khi đóng cửa trên ${px(lv)} (${signed(lv / c - 1)})${money}.`);
    else if (lv < range.ceil) lines.push(`Phiên sau có thể sang bước ${k + 1} nếu đóng cửa trên ${px(lv)} (${signed(lv / c - 1)})${money}.`);
    else lines.push(`Phiên sau chưa thể sang bước ${k + 1}: mốc ${px(lv)} từ giá trần ${px(range.ceil)} trở lên. Sớm nhất ${soonest(venue, c, nx.level)} phiên nữa.`);
  } else lines.push(`${k < 4 ? `Chưa có mốc cho bước ${k + 1}. ` : ""}${needText(nx.need)}`);
  lines.push(`Giá hỏng: đóng cửa dưới ${px(stop)} (${signed(stop / c - 1)}). Đây không phải giá chắc chắn bán được.`);
  return { kind: "active", stage: k, title: today ? `Vừa sang bước ${k}/4` : `Đang ở bước ${k}/4, đã ${i - day.last} phiên`, warn: "Theo ảnh. Chưa phải tín hiệu mua.", lines, evidence: STEP_EVIDENCE[k - 1] };
}

/** Phiên sau đóng cửa ở đâu thì đổi gì: thanh từ giá sàn tới giá trần. Chỉ có khi biết sàn (HOSE, HNX). */
export function Zones({ doc, i, venue, brief = false }: { doc: StepsDoc; i: number; venue: Venue | null; /** Phiên sau không thể đổi gì thì chỉ ghi một câu, không vẽ thanh. */ brief?: boolean }) {
  const day = doc.days[i], c = doc.bars[i].close, r = nextRange(venue, c), nx = nextStep(doc, i);
  if (!r || !day.stage) return null;
  const at = (x: number) => ((Math.min(r.ceil, Math.max(r.floor, x)) - r.floor) / (r.ceil - r.floor)) * 100, a = at(tickUp(venue, day.stop!)), b = nx?.level != null ? at(nx.level) : 100;
  const zones: [number, string, string][] = [[a, "bad", "Hỏng"], [Math.max(0, b - a), "same", "Chưa đổi gì"], [100 - Math.max(a, b), "next", `Bước ${day.stage + 1}`]];
  if (brief && zones.filter((z) => z[0] > 0).length === 1 && zones[1][0] > 0) return <p className="bm-ev" data-testid="bm-still">Phiên sau đóng cửa ở đâu từ giá sàn {px(r.floor)} tới giá trần {px(r.ceil)} thì trạng thái cũng chưa đổi.</p>;
  return (
    <figure className="bm-zones" aria-label={`Phiên sau: ${zones.filter((z) => z[0] > 0).map((z) => z[2]).join(", ")}`}>
      <div>{zones.filter((z) => z[0] > 0).map(([w, k, t]) => <span key={k} data-zone={k} style={{ width: `${w}%` }}>{w > 24 ? t : ""}</span>)}<i style={{ left: `${at(c)}%` }} aria-hidden="true" /></div>
      <figcaption><span>Sàn {px(r.floor)}</span><span>phiên sau đóng cửa ở đây</span><span>Trần {px(r.ceil)}</span></figcaption>
    </figure>
  );
}

/** "Cách tính và số đo" + nút vòng số, dùng chung cho thẻ cũ và bảng mới. */
export function StepMore({ marks, onMarks }: { marks: boolean | null; onMarks: (on: boolean) => void }) {
  return (
    <details className="bm-more">
      <summary>Cách tính và số đo</summary>
      <ul className="bm-notes">
        <li>Bộ ảnh không cho con số nào, mọi ngưỡng ở đây là tự đặt và chốt trước khi đo.</li>
        <li>Bước 1: giá đã giảm từ 25% so với đỉnh một năm, đáy 60 phiên cách ít nhất 10 phiên, tăng từ 2%, vượt trung bình 50 phiên, giá trị giao dịch gấp đôi.</li>
        <li>Bước 2: ra khỏi vùng 10 phiên rộng tối đa 10%, giá trị giao dịch gấp 1,4. Bước 3: đóng cửa trên đỉnh 120 phiên. Bước 4: lùi 5 tới 20% trong 5 tới 40 phiên rồi vượt lại đỉnh.</li>
        <li>Giá hỏng: bước 1 cách 20%, từ bước 2 cách 8%, từ bước 3 thêm đáy 20 phiên, chỉ nâng. Theo dõi tối đa 250 phiên.</li>
        <li>Ảnh chia tiền 5, 10, 25, 50 phần cho bốn bước, giữ lại 10. Đo thật: 100 lần thăm dò có khoảng 11 lần đi đủ, mã ngẫu nhiên khoảng 12.</li>
        <li>Bảng Wyckoff có cách chia 30, 30, 40 riêng, khác luật. Đừng cộng tỷ trọng hai cách.</li>
      </ul>
      {marks == null ? <p className="bm-dim">Vòng số 1 tới 4 chỉ vẽ ở khung Ngày.</p> : <button type="button" className="ws-btn" data-testid="bm-step-marks" aria-pressed={marks} onClick={() => onMarks(!marks)}>Vòng số trên biểu đồ</button>}
    </details>
  );
}

export function StepCard({ doc, i, venue, marks, onMarks }: { doc: StepsDoc; i: number; venue: Venue | null; /** Vòng số đang vẽ trên biểu đồ; null = khung này không vẽ. */ marks: boolean | null; onMarks: (on: boolean) => void }) {
  const t = stepCardText(doc, i, venue);
  if (!t) return null;
  const at = (t.kind === "active" ? doc.days[i].at : t.stage ? chainAt(doc, i)?.at : null) ?? [];
  return (
    <section className="bm-card" data-testid="bm-steps" data-kind={t.kind} aria-label="Thang 4 bước">
      <p className="bm-dim">Thang 4 bước, tính tới phiên đã đóng {dateVi(doc.dates[i])}</p>
      {t.stage ? <ol className="bm-steps">{STEP_NAMES.map((x, k) => <li key={x} data-on={k < at.length || undefined} aria-current={t.kind === "active" && k + 1 === t.stage ? "step" : undefined}><b>{k + 1}</b><span>{x}{at[k] != null ? <small>{dateVi(doc.dates[at[k]])}</small> : null}</span></li>)}</ol> : null}
      <p className="bm-say">{t.title}</p>
      {t.warn ? <p className="bm-warn">{t.warn}</p> : null}
      {t.lines.map((x) => <p key={x}>{x}</p>)}
      {t.kind === "active" ? <Zones doc={doc} i={i} venue={venue} /> : null}
      {t.evidence ? <p className="bm-ev">{t.evidence}</p> : null}
      {venue === "UPCOM" ? <p className="bm-ev">Các số đo ở đây lấy từ HOSE và HNX, UPCoM chưa đủ mẫu.</p> : null}
      <StepMore marks={marks} onMarks={onMarks} />
    </section>
  );
}

export interface StepListState { doc: StructureSummaryDoc | undefined; loading: boolean; error: boolean }
/** Mã đang có bước theo bản máy chủ quét sau phiên. Xếp theo lần đổi bước mới nhất, không theo bước (bước 4 không phải "tốt nhất"). */
export function StepList({ list, ticker, onPick }: { list: StepListState; ticker: string; onPick?: (ticker: string) => void }) {
  const [open, setOpen] = useState(false), doc = list.doc, ready = doc?.rows.some((r) => r.b4 !== undefined) ?? false;
  const note = (x: ReactNode) => <p className="bm-dim" data-testid="bm-step-list-note">{x}</p>;
  if (!doc) return note(list.error ? "Chưa tải được danh sách mã đang có bước." : list.loading ? "Đang tải danh sách mã đang có bước…" : "Chưa có danh sách mã đang có bước.");
  if (!ready) return note("Danh sách mã đang có bước hiện sau lần quét 15:47 kế tiếp của máy chủ.");
  const rows = doc.rows.flatMap((r) => (r.b4 && r.asOf === doc.asOf ? [{ t: r.t, ...r.b4 }] : [])).sort((a, b) => a.n - b.n || (a.t < b.t ? -1 : 1));
  return (
    <section className="bm-list" data-testid="bm-step-list">
      <button type="button" className="bm-list-head" aria-expanded={open} onClick={() => setOpen(!open)}>{rows.length} mã đang có bước sau phiên {dateVi(doc.asOf)}<span aria-hidden="true">{open ? "▾" : "›"}</span></button>
      {open ? <>
        <p className="bm-ev">Danh sách để tra, không phải gợi ý mua. Sau bước 1, trung bình 20 phiên kém các mã cùng ngày 2,5%.</p>
        {rows.length ? <ul>{rows.map((r) => (
          <li key={r.t}><button type="button" disabled={!onPick || r.t === ticker} onClick={() => onPick?.(r.t)}>
            <b>{r.t}</b><span>Bước {r.k}, {r.n ? `đã ${r.n} phiên` : "mới hôm nay"}{r.e === "UPCOM" ? " · UPCoM" : ""}</span>
            <small>{r.x ? `Mốc kế ${px(r.x)} (${signed(r.x / r.c - 1)})` : "Chưa có mốc kế"} · giá hỏng {signed(r.s / r.c - 1)}</small>
          </button></li>
        ))}</ul> : <p>Hôm nay không có mã nào.</p>}
      </> : null}
    </section>
  );
}
