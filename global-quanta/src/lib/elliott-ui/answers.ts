// T-095 — khối "Câu trả lời" của bảng Elliott Pro (hai chế độ v3 beta / v4). Hàm thuần: chỉ đọc kết quả engine có sẵn, KHÔNG đổi engine.
// Mỗi câu: n, căn cứ, 3 trục chất lượng (Dữ liệu / Mẫu / Kiểm định). Mọi thứ là MÔ TẢ: kiểm định EW-r1 (v4) KHÔNG ĐẠT; sổ kịch bản v3 chỉ có "lợi thế nhỏ, chưa trừ phí".
import type { QualityAxes, QualityLevel } from "../mtf3-vn/types";
import { DEGREE_VI, type V4Model, type V4Row } from "../quant-core/elliott/v4/panelModel";
import { describePosition, type WaveTree } from "../quant-core/elliott/v3/waveTree";
import { STATE_LABEL } from "../quant-core/elliott/v3/scenarios";
import { EP5_BACKTEST } from "../quant-core/elliott/v3/backtestResults";
import ewr1 from "../quant-core/elliott/eval/ewr1-result.json";
import { primaryScenario, type ScenarioView } from "../ta-command-center/chart/elliottProScene";

export interface ElliottAnswer {
  readonly id: "position" | "scenario" | "invalidation" | "target" | "evidence" | "missing";
  readonly title: string;
  readonly text: string;
  readonly n: number;
  readonly basis: string;
  readonly quality: QualityAxes;
  readonly details: readonly string[];
}

const EWR1 = ewr1 as { verdict: string; failed: string[]; label: string };
const pct1 = (x: number) => `${(x * 100).toFixed(1).replace(".", ",")}%`;
const px = (v: number) => Math.round(v).toLocaleString("vi-VN");
const arrow = (d: number) => (d > 0 ? "↑" : "↓");
/** Khoảng cách tới mức giá so với giá hiện tại, dạng "+3,2%" / "−4,1%". */
export const distPct = (price: number, close: number): string => {
  if (!(close > 0)) return "—";
  const d = (price / close - 1) * 100;
  return `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(1).replace(".", ",")}%`;
};

export const V4_VALIDATION_REASON = `MÔ TẢ · kiểm định đặt trước EW-r1 ${EWR1.verdict}${EWR1.failed.length ? ` (trượt ${EWR1.failed.join(", ")})` : ""}: cách đếm v4 chưa được chứng minh là có lợi thế.`;
export const V3_VALIDATION_REASON = `Sổ kịch bản v3 (ew-scn-1.0): ${EP5_BACKTEST.label.toLowerCase()} — đạt MT1 trước vô hiệu ${pct1(EP5_BACKTEST.all.hitRate)} so với ngẫu nhiên ${pct1(EP5_BACKTEST.all.expectedRate)}; chưa trừ phí, giữ nhãn MÔ TẢ.`;

const q = (data: [QualityLevel, string], sample: [QualityLevel, string], validation: [QualityLevel, string]): QualityAxes => ({
  data: data[0], dataReason: data[1], sample: sample[0], sampleReason: sample[1], validation: validation[0], validationReason: validation[1],
});
const lvlN = (n: number, ok: number, label: string): [QualityLevel, string] =>
  n >= ok ? ["ok", `${n} ${label} (đủ ≥ ${ok}).`] : n > 0 ? ["partial", `Chỉ ${n} ${label} (cần ≥ ${ok}).`] : ["na", `Chưa có ${label}.`];

export interface V4AnswerInput {
  readonly model: V4Model | null;
  readonly startDate: string | null;
  readonly closeOnlyUntil: string | null;
  readonly close: number | null;
  /** Khung biểu đồ đang xem là trong ngày: v4 chỉ có Tuần/Ngày. */
  readonly intraday?: boolean;
}

function dataAxis(startDate: string | null, closeOnlyUntil: string | null): [QualityLevel, string] {
  if (!startDate) return ["na", "Chưa có lịch sử dài."];
  if (startDate > "2015-12-31") return ["partial", `Chỉ có dữ liệu từ ${startDate.slice(0, 4)} — cách đếm bậc Cycle / Primary không tin cậy.`];
  if (closeOnlyUntil) return ["partial", `Nhiều phiên tới ${closeOnlyUntil.slice(0, 4)} chỉ có giá đóng cửa.`];
  return ["ok", `Lịch sử từ ${startDate.slice(0, 4)}.`];
}

export function buildV4Answers(i: V4AnswerInput): ElliottAnswer[] {
  const m = i.model, close = i.close;
  const dq = dataAxis(i.startDate, i.closeOnlyUntil);
  const val: [QualityLevel, string] = ["partial", V4_VALIDATION_REASON];
  const empty = (id: ElliottAnswer["id"], title: string, text: string): ElliottAnswer => ({ id, title, text, n: 0, basis: "Chưa đủ dữ liệu.", quality: q(dq, ["na", "Không có mẫu."], val), details: [] });
  const out: ElliottAnswer[] = [];
  if (!m) {
    out.push(empty("position", "Đang ở sóng nào, bậc nào, theo khung nào?", i.intraday ? "Elliott Pro v4 chỉ có khung Tuần và Ngày; chuyển biểu đồ sang khung Ngày để xem." : "Chưa dựng được cây sóng v4 (thiếu nến hoặc chưa tải lịch sử dài)."));
    out.push(empty("scenario", "Cách đếm chính và thay thế?", "Chưa có cách đếm."));
    out.push(empty("invalidation", "Mức vô hiệu ở đâu, cách bao nhiêu %?", "Chưa có."));
    out.push(empty("target", "Vùng mục tiêu theo tỉ lệ sách?", "Chưa có."));
    out.push(empty("evidence", "Hướng dẫn (guidelines) thoả bao nhiêu?", "Chưa có cấu trúc đã xong để chấm."));
  } else {
    const rows = m.rows.filter((r) => r.current);
    const top = rows.slice(0, 3).map((r) => `${r.frame}: ${r.current!.text} ${arrow(r.current!.dir)}`).join(" · ");
    out.push({
      id: "position", title: "Đang ở sóng nào, bậc nào, theo khung nào?", text: top || "Chưa có sóng con đang chạy.", n: m.rows.length,
      basis: `Một cây sóng ${m.version} trên ${m.barCount.toLocaleString("vi-VN")} phiên, Tuần → Ngày lồng nhau (${m.nested ? "lồng đúng" : "chưa lồng"}).`,
      quality: q(dq, lvlN(m.rows.length, 3, "bậc sóng"), val),
      details: m.rows.map((r) => `${r.frame} · ${DEGREE_VI[r.degree]} · ${r.title}${r.current ? ` · đang ${r.current.text}` : ""}`),
    });
    const c = m.cards;
    const lead = c[0];
    out.push({
      id: "scenario", title: "Cách đếm chính và thay thế (tỉ trọng điểm, không phải xác suất)?",
      text: c.length ? `Chính ${pct1(lead.weight)}${c.slice(1).map((x, k) => ` · Thay thế ${k + 1}: ${pct1(x.weight)}`).join("")}.${lead.weight < 0.6 && c.length > 1 ? " Cách đếm chưa rõ ràng." : ""}` : "Chưa có cách đếm.",
      n: c.length, basis: "Tỉ trọng tương đối giữa các cách đếm hợp lệ cùng bậc (điểm cấu trúc chuẩn hoá); chưa hiệu chỉnh thành xác suất.",
      quality: q(dq, lvlN(c.length, 2, "cách đếm"), val), details: c.map((x) => `${x.id === "primary" ? "Chính" : "Thay thế"} · ${pct1(x.weight)} · ${x.text}`),
    });
    const near = [...m.rows].reverse().find((r) => r.invalidation && r.level >= 2) ?? m.rows[0];
    const inv = near?.invalidation;
    out.push(inv && close
      ? { id: "invalidation", title: "Mức vô hiệu ở đâu, cách bao nhiêu %?", text: `Cách đếm ${DEGREE_VI[near.degree]} vô hiệu nếu giá ${inv.side === "below" ? "xuống dưới" : "vượt lên trên"} ${px(inv.price)} (${distPct(inv.price, close)} so với giá hiện tại).`,
          n: 1, basis: `Luật cứng của sóng đang chạy: ${inv.text}.`, quality: q(dq, ["ok", "Một mức theo luật cứng, không phải thống kê."], val), details: [] }
      : empty("invalidation", "Mức vô hiệu ở đâu, cách bao nhiêu %?", "Chưa có mức vô hiệu."));
    const tr = [...m.rows].reverse().find((r) => r.frame === "Tuần" && r.targets.length) ?? [...m.rows].reverse().find((r) => r.targets.length);
    out.push(tr && close
      ? { id: "target", title: "Vùng mục tiêu theo tỉ lệ sách (mô tả)?", text: `${tr.current?.text ?? DEGREE_VI[tr.degree]}: ${tr.targets.map((t) => px(t.price)).join(" – ")} (${tr.targets.map((t) => distPct(t.price, close)).join(" … ")} so với giá).`,
          n: tr.targets.length, basis: `Tỉ lệ Fibonacci trong sách: ${tr.targets.map((t) => t.label).join("; ")}. Chưa kiểm định.`, quality: q(dq, lvlN(tr.targets.length, 2, "mốc"), val), details: [] }
      : empty("target", "Vùng mục tiêu theo tỉ lệ sách (mô tả)?", "Chưa có vùng mục tiêu còn ở phía trước."));
    out.push(m.guide
      ? { id: "evidence", title: "Hướng dẫn (guidelines) thoả bao nhiêu?", text: `${m.guide.ok}/${m.guide.total} hướng dẫn thoả ở cấu trúc đã xong gần nhất.`, n: m.guide.total, basis: `${m.guide.title}. Hướng dẫn chỉ xếp hạng cách đếm, không phải luật cứng.`,
          quality: q(dq, lvlN(m.guide.total, 4, "hướng dẫn áp dụng được"), val), details: m.guide.items.map((x) => `${x.value > 0 ? "✓" : x.value < 0 ? "✗" : "·"} ${x.label}`) }
      : empty("evidence", "Hướng dẫn (guidelines) thoả bao nhiêu?", "Chưa có cấu trúc đã xong để chấm hướng dẫn."));
  }
  const miss = [`Kiểm định EW-r1: ${EWR1.verdict}${EWR1.failed.length ? ` (trượt ${EWR1.failed.join(", ")})` : ""} — kết quả đếm sóng chỉ là mô tả`, "Tỉ trọng giữa các cách đếm chưa hiệu chỉnh thành xác suất"];
  if (dq[0] !== "ok") miss.push(dq[1]);
  if (m && !m.nested) miss.push("Sóng Ngày chưa lồng đúng trong sóng Tuần");
  if (i.intraday) miss.push("Khung trong ngày: v4 chỉ có Tuần / Ngày");
  out.push({ id: "missing", title: "Điều gì chưa đo được / cần thận trọng?", text: `${miss.length} lưu ý: ${miss[0]}.`, n: miss.length, basis: "Tổng hợp từ các khối bên dưới.",
    quality: q(["partial", "Luôn có lưu ý về kiểm định."], ["partial", "Danh sách lưu ý, không phải mẫu thống kê."], val), details: miss });
  return out;
}

export interface V3AnswerInput {
  readonly tree: WaveTree | null;
  readonly scenarios: readonly ScenarioView[];
  readonly close: number | null;
  readonly dailyBars: number;
}

export function buildV3Answers(i: V3AnswerInput): ElliottAnswer[] {
  const { tree, scenarios, close } = i;
  const dq: [QualityLevel, string] = i.dailyBars >= 300 ? ["ok", `${i.dailyBars} phiên (cây v3 đếm trên tối đa 750 phiên, mỗi khung một cây).`] : i.dailyBars >= 60 ? ["partial", `Chỉ ${i.dailyBars} phiên (cần ≥ 300 để có khung Tuần).`] : ["na", "Chưa đủ nến."];
  const val: [QualityLevel, string] = ["partial", V3_VALIDATION_REASON];
  const out: ElliottAnswer[] = [];
  const levels = tree ? Math.max(0, tree.levels.length - 1) : 0;
  out.push({ id: "position", title: "Đang ở sóng nào, bậc nào, theo khung nào?", text: tree ? describePosition(tree) : "Chưa đủ nến để dựng cây sóng v3.", n: levels,
    basis: "Cây sóng v3 (ew-v3.1) của khung đang xem; khung Tuần / Ngày xem ở khối Vị trí.", quality: q(dq, lvlN(levels, 2, "bậc sóng"), val), details: [] });
  const pv = primaryScenario(scenarios as ScenarioView[]);
  out.push({ id: "scenario", title: "Kịch bản chính đang ở trạng thái nào?",
    text: pv ? `${pv.sc.title} ${arrow(pv.sc.dir)} (bậc ${pv.sc.level}) — ${pv.sc.provisional ? "tạm (pivot cuối chưa xác nhận)" : STATE_LABEL[pv.lc.state]}.` : "Chưa có kịch bản.",
    n: scenarios.length, basis: "Kịch bản có vòng đời, ghi sổ ew-scn-1.0 mỗi phiên (Gateway).", quality: q(dq, lvlN(scenarios.length, 1, "kịch bản"), val),
    details: scenarios.slice(0, 5).map((v) => `${v.sc.title} ${arrow(v.sc.dir)} · ${v.sc.provisional ? "tạm" : STATE_LABEL[v.lc.state]} · kích hoạt: ${v.sc.trigger.text}`) });
  out.push(pv && close
    ? { id: "invalidation", title: "Mức vô hiệu ở đâu, cách bao nhiêu %?", text: `Vô hiệu ${pv.sc.invalidation.text}: ${px(pv.sc.invalidation.price)} (${distPct(pv.sc.invalidation.price, close)} so với giá hiện tại).`, n: 1,
        basis: "Luật cứng của cấu trúc kịch bản.", quality: q(dq, ["ok", "Một mức theo luật cứng, không phải thống kê."], val), details: [] }
    : { id: "invalidation", title: "Mức vô hiệu ở đâu, cách bao nhiêu %?", text: "Chưa có.", n: 0, basis: "Chưa có kịch bản.", quality: q(dq, ["na", "Không có mẫu."], val), details: [] });
  out.push(pv && close && pv.sc.targets.length
    ? { id: "target", title: "Mục tiêu của kịch bản chính?", text: pv.sc.targets.map((t) => `${t.label} ${px(t.price)} (${distPct(t.price, close)})`).join(" · "), n: pv.sc.targets.length,
        basis: "Tỉ lệ Fibonacci của kịch bản; chưa kiểm định từng mục tiêu.", quality: q(dq, lvlN(pv.sc.targets.length, 2, "mục tiêu"), val), details: [] }
    : { id: "target", title: "Mục tiêu của kịch bản chính?", text: "Chưa có.", n: 0, basis: "Chưa có kịch bản.", quality: q(dq, ["na", "Không có mẫu."], val), details: [] });
  const b = EP5_BACKTEST;
  out.push({ id: "evidence", title: "Sổ kịch bản v3 cho thấy gì?", text: `${b.label}: đạt MT1 trước vô hiệu ${pct1(b.all.hitRate)} so với ngẫu nhiên ${pct1(b.all.expectedRate)} (n = ${b.all.n.toLocaleString("vi-VN")}).`, n: b.all.n,
    basis: "Walk-forward 5 năm, 272 mã (EP5). Hậu kiểm giả dược chỉ còn lợi thế nhỏ; chưa trừ phí.", quality: q(["ok", "Dữ liệu sổ lịch sử."], ["ok", `${b.all.n.toLocaleString("vi-VN")} kịch bản.`], val), details: [b.summary] });
  const miss = ["Lợi thế của sổ v3 nhỏ và chưa trừ phí giao dịch", "Cây v3 đếm trên tối đa 750 phiên: bậc cao (Cycle / Primary) không đủ lịch sử", "Kết quả đếm sóng là diễn giải — nhiều cách đếm hợp lệ cùng lúc"];
  if (i.dailyBars < 300) miss.unshift(dq[1]);
  out.push({ id: "missing", title: "Điều gì chưa đo được / cần thận trọng?", text: `${miss.length} lưu ý: ${miss[0]}.`, n: miss.length, basis: "Tổng hợp.", quality: q(["partial", "Luôn có lưu ý."], ["partial", "Danh sách lưu ý."], val), details: miss });
  return out;
}

export type { V4Row };
