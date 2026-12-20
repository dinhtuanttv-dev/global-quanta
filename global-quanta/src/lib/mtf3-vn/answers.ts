// T-093 — khối "Câu trả lời" (tối đa 6 câu) của bảng Cấu trúc MTF v2. Mỗi câu có n, căn cứ và 3 trục chất lượng. Chỉ MÔ TẢ.
import type { Structure3Doc } from "../../hooks/useStructure3";
import type { PreparedBars } from "../ta-command-center/chart/mtf3Space/types";
import { MTF3_VERSION } from "../quant-core/mtf3/version";
import { STAGE_VI, TERMS } from "./terms";
import type {
  BookTemplateResult, ClimaxFlags, Mtf3Answer, QualityAxes, QualityLevel, RatioRow, RelativeStrength, Transition12Result, VnMarketFlags,
} from "./types";

export const VALIDATION_ENGINE = "3.0.0-s6";
export const validationLine = (doc: Structure3Doc): string => {
  const v = doc.evidence?.verdicts;
  const passed = v ? Object.values(v).filter((x) => x === "PASS").length : 0;
  const total = v ? Object.keys(v).length : 6;
  return `${passed}/${total} giả thuyết ĐẠT · số liệu kiểm định chạy trên engine ${VALIDATION_ENGINE}, bảng đang chạy ${MTF3_VERSION}`;
};

const fmtDate = (d?: string | null) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const pct1 = (x: number) => `${x.toFixed(1).replace(".", ",").replace("-", "−")}%`;

export interface AnswerInput {
  readonly doc: Structure3Doc;
  readonly prep: PreparedBars;
  readonly book: BookTemplateResult | null;
  readonly transition: Transition12Result | null;
  readonly climax: ClimaxFlags | null;
  readonly ratiosD: readonly RatioRow[];
  readonly rs: RelativeStrength | null;
  readonly vn: VnMarketFlags;
  readonly replaying: boolean;
}

function dataAxis(i: AnswerInput, needBars: boolean): { level: QualityLevel; reason: string } {
  const bars = i.prep.closedBars.length;
  if (needBars && !bars) return { level: "na", reason: i.prep.basisMismatch ? "Lệch cơ sở giá giữa chuỗi ngày và tài liệu cấu trúc nên không dùng chuỗi ngày." : "Chưa có chuỗi ngày đã đóng cùng cơ sở giá." };
  if (i.prep.basisMismatch) return { level: "partial", reason: "Lệch cơ sở giá giữa chuỗi ngày và tài liệu cấu trúc." };
  if (i.vn.lowLiquidity) return { level: "partial", reason: "Thanh khoản thấp (< 5 tỷ đồng/phiên)." };
  if (i.prep.partialBarDropped) return { level: "partial", reason: "Đã bỏ nến ngày chưa đóng; số liệu tính tới phiên đã đóng gần nhất." };
  if (needBars && bars < 252) return { level: "partial", reason: `Chỉ có ${bars} phiên đã đóng (< 252).` };
  return { level: "ok", reason: "Nến đã đóng, cùng cơ sở giá." };
}
function axes(data: { level: QualityLevel; reason: string }, sample: { level: QualityLevel; reason: string }, engine: boolean): QualityAxes {
  return {
    data: data.level, dataReason: data.reason, sample: sample.level, sampleReason: sample.reason,
    validation: engine ? "partial" : "na",
    validationReason: engine
      ? `MÔ TẢ · kiểm định MTF-v3 KHÔNG ĐẠT (engine kiểm định ${VALIDATION_ENGINE}; đang chạy ${MTF3_VERSION}).`
      : "Lớp đối chiếu sách: chưa có kiểm định đặt trước.",
  };
}
const sampleBy = (n: number, ok: number, label: string): { level: QualityLevel; reason: string } =>
  n >= ok ? { level: "ok", reason: `${n} ${label} (đủ ≥ ${ok}).` } : n > 0 ? { level: "partial", reason: `Chỉ ${n} ${label} (cần ≥ ${ok}).` } : { level: "na", reason: `Chưa có ${label}.` };

export function buildMtf3Answers(i: AnswerInput): Mtf3Answer[] {
  const { doc } = i;
  const ctx = doc.structure?.context ?? null, rb = doc.ribbon?.context ?? null;
  const out: Mtf3Answer[] = [];

  // 1. Giai đoạn
  if (ctx) {
    const d = ctx.D, w = ctx.W, m = ctx.M;
    const label = (x: typeof d) => `${STAGE_VI[x.stage] ?? x.stage}${x.stage !== "NA" ? ` (${x.stageAge} kỳ)` : ""}`;
    const nD = doc.bars?.D ?? 0;
    out.push({
      id: "stage", title: "Cổ phiếu đang ở giai đoạn mấy, bao lâu, theo khung nào?",
      text: `Ngày: ${label(d)} · Tuần: ${label(w)} · Tháng: ${label(m)}.`, n: nD,
      basis: "Giai đoạn theo engine MTF-v3 (EMA21/50/100 + MA200), khác sách ở đường trung bình và thiếu RS.",
      quality: axes(dataAxis(i, false), sampleBy(nD, 220, "nến ngày"), true),
      details: [`Tuổi giai đoạn tính theo kỳ của từng khung (Ngày: phiên, Tuần: tuần, Tháng: tháng).`, ...(m.stage === "NA" ? ["Khung Tháng chưa đủ 200 kỳ để tính MA200 (cần ≈ 18 năm)."] : [])],
    });
  } else out.push(emptyAnswer("stage", "Cổ phiếu đang ở giai đoạn mấy, bao lâu, theo khung nào?", "Chưa có cấu trúc để kết luận.", i));

  // 2. Trend Template theo sách
  if (i.book) {
    const b = i.book;
    const missing = b.items.filter((x) => x.ok === null && x.key !== "t8").map((x) => x.label);
    out.push({
      id: "book-tt", title: "Đã đạt bao nhiêu tiêu chí Trend Template theo sách?",
      text: `${b.pricePassed}/${Math.max(b.priceEvaluated, 0) < 7 ? 7 : b.priceEvaluated} tiêu chí giá · thiếu RS (#8).`, n: b.windowBars,
      basis: "Sách tr. 101–102, tính riêng từ nến ngày đã đóng bằng SMA50/150/200 (khác engine MTF-v3).",
      quality: axes(dataAxis(i, true), { level: b.partialWindow ? "partial" : b.windowBars >= 252 ? "ok" : "partial", reason: b.partialWindow ? `Tạm tính trên ${b.windowBars} phiên (< 252).` : `${b.windowBars} phiên.` }, false),
      details: [...b.items.map((x) => `${x.ok === true ? "✓" : x.ok === false ? "✗" : "—"} ${x.label}`), ...(missing.length ? [`Chưa đủ dữ liệu: ${missing.join("; ")}.`] : [])],
    });
  } else out.push(emptyAnswer("book-tt", "Đã đạt bao nhiêu tiêu chí Trend Template theo sách?", "Chưa có chuỗi ngày đã đóng cùng cơ sở giá để đối chiếu sách.", i));

  // 3. Nền
  const base = doc.bases?.D ?? doc.bases?.W ?? null, baseTf = doc.bases?.D ? "Ngày" : "Tuần";
  if (base) {
    const warn = i.vn.limitHitBars > 0 ? ` Có ${i.vn.limitHitBars} phiên nghi trần/sàn.` : "";
    out.push({
      id: "base", title: "Nền hiện tại: bao lâu, sâu bao nhiêu, co thắt mấy lần, khối lượng đã cạn chưa?",
      text: `Nền ${baseTf.toLowerCase()}: ${base.weeks} tuần (${base.bars} phiên), sâu ${pct1(base.depthPct)}, ${base.contractions.length} lần co thắt, khối lượng ${base.dryUp == null ? "chưa đo" : base.dry ? "đã cạn" : "chưa cạn"}${base.vShape ? ", dạng chữ V" : ""}.${warn}`,
      n: base.bars, basis: `Dấu chân ${base.footprint} · ${base.patternLabel}. Số 'nền thứ N' là ước lượng theo đỉnh sóng H (khác đếm nền thực của sách).`,
      quality: axes(dataAxis(i, false), sampleBy(base.bars, 15, "phiên trong nền"), true),
      details: [`Tỉ lệ khối lượng 10/50 phiên: ${base.dryUp == null ? "—" : base.dryUp.toFixed(2).replace(".", ",")} (ngưỡng engine ≤ 0,75; sách chỉ mô tả định tính).`, ...base.reasons.slice(0, 3)],
    });
  } else out.push({
    id: "base", title: "Nền hiện tại: bao lâu, sâu bao nhiêu, co thắt mấy lần, khối lượng đã cạn chưa?",
    text: "Chưa có nền đang hình thành (giá gần đỉnh mới hoặc chưa đủ 15 phiên).", n: 0, basis: "Engine nền giá MTF-v3 (Ngày/Tuần).",
    quality: axes(dataAxis(i, false), { level: "na", reason: "Không có nền." }, true), details: [],
  });

  // 4. Pivot
  const close = rb?.D.close ?? i.prep.closedBars[i.prep.closedBars.length - 1]?.close ?? null;
  if (base && close) {
    const dist = (base.pivot / close - 1) * 100;
    out.push({
      id: "pivot", title: "Điểm tựa (pivot) ở đâu, cách bao nhiêu %?",
      text: `Điểm tựa ${base.pivot.toLocaleString("vi-VN", { maximumFractionDigits: base.pivot < 100 ? 2 : 0 })} (${fmtDate(base.pivotDate)}), ${dist >= 0 ? "cao hơn" : "thấp hơn"} giá hiện tại ${pct1(Math.abs(dist))} (${TERMS.notSignal}; H3 ngoài mẫu −2,80%).`,
      n: base.contractions.length, basis: "Đường kháng cự yếu nhất bên phải nền (sách tr. 248).",
      quality: axes(dataAxis(i, false), sampleBy(base.contractions.length, 2, "nhịp co thắt"), true),
      details: [`Rủi ro T+2: nếu giá quay đầu sau khi mua, chưa bán được tới phiên T+2 (trước 29/08/2022 là T+3).`, ...(i.vn.maxTwoDayLimitLossPct != null ? [`Lỗ tối đa lý thuyết sau 2 phiên kịch sàn: ${pct1(i.vn.maxTwoDayLimitLossPct)}.`] : [])],
    });
  } else out.push(emptyAnswer("pivot", "Điểm tựa (pivot) ở đâu, cách bao nhiêu %?", "Chưa có nền nên chưa có điểm tựa.", i));

  // 5. Đồng thuận khung lớn
  if (ctx && rb) {
    const a = rb.align;
    const txt = a >= 2 ? "Các khung đồng thuận tăng" : a <= -2 ? "Các khung đồng thuận giảm" : "Các khung chưa đồng thuận";
    out.push({
      id: "align", title: "Khung lớn có đồng thuận không?",
      text: `${txt} (điểm xếp lớp ${a}/3)${rb.nested ? ` · mở rộng lồng khung ${rb.nested === "up" ? "tăng" : "giảm"}` : ""}. Tuần: ${STAGE_VI[ctx.W.stage]}; Tháng: ${STAGE_VI[ctx.M.stage]}.`,
      n: [ctx.D, ctx.W, ctx.M].filter((x) => x.stage !== "NA").length, basis: "Xếp lớp EMA21/50/100/MA200 ba khung (engine MTF-v3).",
      quality: axes(dataAxis(i, false), sampleBy([ctx.D, ctx.W, ctx.M].filter((x) => x.stage !== "NA").length, 3, "khung đủ dữ liệu"), true),
      details: [],
    });
  } else out.push(emptyAnswer("align", "Khung lớn có đồng thuận không?", "Chưa có dữ liệu xếp lớp.", i));

  // 6. Điều chưa đo được
  const miss: string[] = ["Xếp hạng RS (IBD) — tiêu chí #8 của sách (chưa đo)"];
  if (ctx?.M.stage === "NA") miss.push("MA200 khung Tháng (chưa đủ 200 kỳ)");
  if (ctx?.W.stage === "NA") miss.push("MA200 khung Tuần (chưa đủ 200 kỳ)");
  if (i.prep.basisMismatch) miss.push("Cơ sở giá của chuỗi ngày lệch tài liệu cấu trúc");
  if (i.prep.partialBarDropped) miss.push("Nến ngày hiện tại chưa đóng (đã loại)");
  if (i.vn.lowLiquidity) miss.push("Thanh khoản thấp (< 5 tỷ đồng/phiên)");
  if (i.vn.limitHitBars) miss.push(`${i.vn.limitHitBars} phiên nghi trần/sàn trong nền`);
  if (i.replaying) miss.push("Phát lại: không tính Elliott; bối cảnh hiện tại không dùng cho quá khứ");
  miss.push(`Kiểm định MTF-v3 0/6 ĐẠT (engine ${VALIDATION_ENGINE}, đang chạy ${MTF3_VERSION})`);
  out.push({
    id: "missing", title: "Điều gì chưa đo được / cần thận trọng?", text: `${miss.length} lưu ý: ${miss[0]}${miss.length > 1 ? ` và ${miss.length - 1} lưu ý khác` : ""}.`,
    n: miss.length, basis: "Tổng hợp từ các khối bên dưới.",
    quality: axes({ level: "partial", reason: "Luôn có lưu ý về RS và kiểm định." }, { level: "partial", reason: "Danh sách lưu ý, không phải mẫu thống kê." }, true), details: miss,
  });
  return out;
}

function emptyAnswer(id: Mtf3Answer["id"], title: string, text: string, i: AnswerInput): Mtf3Answer {
  return { id, title, text, n: 0, basis: "Chưa đủ dữ liệu.", quality: axes(dataAxis(i, id === "book-tt"), { level: "na", reason: "Không có mẫu." }, id !== "book-tt"), details: [] };
}
