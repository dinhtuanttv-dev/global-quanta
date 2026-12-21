// T-102 — sáu câu trả lời của Trung tâm Dòng tiền v3. Hàm thuần: chỉ đọc kết quả các mô hình đã có (flowModel / flowState / pressureModel / bề mặt RV), KHÔNG đổi engine.
// Mọi thứ là MÔ TẢ: kiểm định luôn "partial" hoặc "na", không bao giờ "ok" (MF-r1 KHÔNG ĐẠT; FS-v1 không có vượt trội; bề mặt chỉ mô tả).
import type { FlowAnswer, QualityAxes, QualityLevel, SurfaceSummary } from "./types";

export const FLOW_VALIDATION_LINES = [
  "MF-r1 (Stealth 20, hướng mua, T+10, n = 2.192): vượt trội ròng −0,35%, KTC 95% [−0,87%; +0,18%], p một phía 0,906 — KHÔNG ĐẠT.",
  "FS-v1 (43.013 cặp mã–phiên, chưa trừ phí): không trạng thái nào có vượt trội T+5 / T+10 khác 0.",
  "Bề mặt biến động thực hiện và bề mặt khối lượng: mô tả mức dao động / phân bổ đã xảy ra, chưa kiểm định lợi thế.",
] as const;

export interface FlowAnswerInput {
  isIndex: boolean;
  asOf: string | null;
  /** Nhóm giá–KL ngày: dir = kết luận của priceVolumeDir; valid = số chỉ báo hợp lệ (0–3). null = chưa có nguồn. */
  pv: { dir: -1 | 0 | 1 | null; valid: number } | null;
  liquidity: { rvol: number | null; rvolMode: "intraday" | "daily" | null; avgValue20: number | null; p10Value20: number | null; amihud: number | null; sessions: number; pairs: number } | null;
  /** FS-v1: enabled=false khi cờ taFlowState tắt. */
  state: { enabled: boolean; label: string | null; bias: -1 | 0 | 1 | null; streak: number; flipDate: string | null; days: number } | null;
  structure: { position: "above" | "inside" | "below" | null; pocDistAtr: number | null; bars: number; avwapDistAtr: number | null } | null;
  /** Áp lực chủ động: requested=false khi chưa mở nguồn (không tự tải). */
  aggressor: { requested: boolean; loading: boolean; sessions: number; latestRatio: number | null; method: "BVC" | "LEE_READY" | null } | null;
  /** Tóm tắt bề mặt RV tại cột cuối và số quan sát RV20 hợp lệ. */
  surface: SurfaceSummary | null;
  rvObs: number;
}

const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const f1 = (x: number | null | undefined, d = 1) => (fin(x) ? x.toLocaleString("vi-VN", { maximumFractionDigits: d, minimumFractionDigits: d }) : "—");
const dmy = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const ty = (v: number | null) => (fin(v) ? `${(v / 1e9).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tỷ` : "—");
const q = (data: [QualityLevel, string], sample: [QualityLevel, string], validation: [QualityLevel, string]): QualityAxes => ({
  data: data[0], dataReason: data[1], sample: sample[0], sampleReason: sample[1], validation: validation[0], validationReason: validation[1],
});
const NA_INDEX = "Không áp dụng cho chỉ số (không có dòng lệnh / thanh khoản theo mã).";
const na = (reason: string): [QualityLevel, string] => ["na", reason];
const tiers = (n: number, ok: number, label: string): [QualityLevel, string] => (n >= ok ? ["ok", `${n} ${label} (đủ ≥ ${ok}).`] : n > 0 ? ["partial", `Chỉ ${n} ${label} (cần ≥ ${ok}).`] : ["na", `Chưa có ${label}.`]);
const val = (reason: string): [QualityLevel, string] => ["partial", `MÔ TẢ · chưa kiểm định: ${reason}`];

function mk(id: FlowAnswer["id"], title: string, text: string, n: number, basis: string, quality: QualityAxes, details: string[] = []): FlowAnswer {
  return { id, title, text, n, basis, quality, details };
}
function empty(id: FlowAnswer["id"], title: string, text: string, basis: string, reason: string): FlowAnswer {
  return mk(id, title, text, 0, basis, q(na(reason), na(reason), val("chưa có dữ liệu để kiểm.")));
}

export function buildFlowAnswers(i: FlowAnswerInput): FlowAnswer[] {
  const out: FlowAnswer[] = [];

  // A1 · giá – khối lượng
  const T1 = "Giá và khối lượng đang đồng thuận hay trái chiều?";
  if (!i.pv) out.push(empty("pv", T1, "Chưa có dữ liệu khối lượng ngày.", "OBV · CMF20 · KL tăng/giảm", "Chưa tải nguồn khối lượng ngày."));
  else {
    const d = i.pv.dir;
    const t = d === null ? "Chưa đủ chỉ báo hợp lệ để kết luận." : d > 0 ? "Giá và khối lượng đồng thuận phía tăng (đa số OBV / CMF20 / KL tăng-giảm nghiêng mua)." : d < 0 ? "Giá và khối lượng đồng thuận phía giảm (đa số chỉ báo nghiêng bán)." : "Các chỉ báo trái chiều hoặc trung tính — chưa có phía nổi trội.";
    out.push(mk("pv", T1, t, i.pv.valid, "OBV · CMF20 · KL tăng/giảm (một nhóm nguồn, cùng sinh từ giá × KL)",
      q(["ok", `Dữ liệu ngày tới ${dmy(i.asOf)}.`], i.pv.valid >= 3 ? ["ok", "3/3 chỉ báo hợp lệ."] : i.pv.valid > 0 ? ["partial", `${i.pv.valid}/3 chỉ báo hợp lệ.`] : na("0/3 chỉ báo hợp lệ."), val("nhóm giá–KL chỉ là MỘT nguồn; MF-r1 (Stealth) KHÔNG ĐẠT.")),
      ["Ba chỉ báo cùng sinh từ giá × khối lượng nên không phải ba bằng chứng độc lập."]));
  }

  // A2 · thanh khoản
  const T2 = "Thanh khoản có bất thường và dễ thoát vị thế không?";
  if (i.isIndex) out.push(empty("liquidity", T2, NA_INDEX, "RVOL · GTGD · Amihud", NA_INDEX));
  else if (!i.liquidity) out.push(empty("liquidity", T2, "Chưa có dữ liệu thanh khoản.", "RVOL · GTGD · Amihud", "Chưa tải nguồn khối lượng ngày."));
  else {
    const L = i.liquidity;
    const r = fin(L.rvol) ? `${L.rvolMode === "intraday" ? "RVOL cùng giờ" : "RVOL20"} ${f1(L.rvol, 2)}×` : "RVOL chưa có";
    const t = `${r}; GTGD TB20 ${ty(L.avgValue20)}${fin(L.p10Value20) ? ` (ngày xấu P10 ${ty(L.p10Value20)})` : ""}; Amihud ${fin(L.amihud) ? L.amihud.toExponential(1) : "—"}.`;
    out.push(mk("liquidity", T2, t, L.sessions, "RVOL · GTGD TB20 / P10 · Amihud (≤ 30 phiên đã chốt)",
      q(["ok", `Dữ liệu ngày tới ${dmy(i.asOf)}.`], L.sessions >= 20 ? ["ok", `${L.sessions} phiên.`] : L.sessions >= 10 ? ["partial", `${L.sessions} phiên (cần 20).`] : na(`Chỉ ${L.sessions} phiên (cần ≥ 10).`), val("thanh khoản là phép đo hiện trạng, không phải dự báo.")),
      [`Amihud dựa trên ${L.pairs} cặp phiên liền nhau.`]));
  }

  // A3 · trạng thái FS-v1
  const T3 = "Dòng tiền đang ở trạng thái nào, kéo dài bao lâu?";
  if (i.isIndex) out.push(empty("state", T3, NA_INDEX, "FS-v1", NA_INDEX));
  else if (!i.state || !i.state.enabled) out.push(empty("state", T3, "Trạng thái FS-v1 chưa bật (cờ taFlowState tắt).", "FS-v1", "Cờ FS-v1 đang tắt."));
  else if (!i.state.label) out.push(mk("state", T3, "Phiên mới nhất chưa phân loại được (thiếu đầu vào).", i.state.days, "FS-v1 · tối đa 20 phiên", q(["partial", "Thiếu đầu vào phiên mới nhất."], tiers(i.state.days, 20, "phiên phân loại được"), val("FS-v1 không có vượt trội T+5/T+10 khác 0."))));
  else {
    const S = i.state;
    out.push(mk("state", T3, `${S.label}${S.streak > 0 ? ` · ${S.streak} phiên liên tiếp cùng nghiêng` : ""}${S.flipDate ? `; đổi chiều gần nhất ${dmy(S.flipDate)}` : ""}.`, S.days, "FS-v1 · luật công khai, tối đa 20 phiên",
      q(["ok", `Dữ liệu ngày tới ${dmy(i.asOf)}.`], tiers(S.days, 20, "phiên phân loại được"), val("FS-v1 (43.013 cặp mã–phiên) không có vượt trội T+5/T+10 khác 0.")),
      ["Nghiêng = hướng gợi ý của luật mô tả, không phải xác suất."]));
  }

  // A4 · khối lượng theo giá
  const T4 = "Giá nằm ở đâu so với vùng tập trung khối lượng?";
  if (!i.structure || i.structure.position === null) out.push(empty("volprice", T4, "Chưa dựng được profile khối lượng (cần ≥ 20 nến).", "Volume Profile · POC · VA · AVWAP", "Chưa đủ nến để dựng profile."));
  else {
    const S = i.structure;
    const pos = S.position === "above" ? "trên vùng giá trị (VA)" : S.position === "below" ? "dưới vùng giá trị (VA)" : "trong vùng giá trị (VA)";
    out.push(mk("volprice", T4, `Giá ${pos}; POC cách ${fin(S.pocDistAtr) ? `${f1(S.pocDistAtr, 2)} ATR` : "—"}${S.avwapDistAtr !== null && fin(S.avwapDistAtr) ? `; AVWAP cách ${f1(S.avwapDistAtr, 2)} ATR` : ""}.`, S.bars, "Volume Profile tam giác xấp xỉ từ nến",
      q(["partial", "Profile xấp xỉ từ nến, chưa biết phân bố giao dịch thực tại từng mức giá."], S.bars >= 60 ? ["ok", `${S.bars} nến.`] : S.bars >= 20 ? ["partial", `${S.bars} nến (cần 60).`] : na(`Chỉ ${S.bars} nến (cần ≥ 20).`), val("profile mô tả nơi KL đã dồn; OBP-r1 (Order Block) KHÔNG ĐẠT."))));
  }

  // A5 · bên chủ động
  const T5 = "Bên nào chủ động, dữ liệu quan sát đủ chưa?";
  if (i.isIndex) out.push(empty("aggressor", T5, NA_INDEX, "Áp lực chủ động (BVC / Lee–Ready)", NA_INDEX));
  else if (!i.aggressor || !i.aggressor.requested) out.push(empty("aggressor", T5, "Chưa mở nguồn áp lực chủ động (không tự tải): bấm mở mục Dòng lệnh / Áp lực.", "Áp lực chủ động", "Nguồn chưa được yêu cầu."));
  else if (i.aggressor.loading) out.push(empty("aggressor", T5, "Đang tải áp lực chủ động…", "Áp lực chủ động", "Đang tải."));
  else {
    const A = i.aggressor, r = A.latestRatio;
    const t = !fin(r) ? "Chưa có tỷ lệ chủ động hợp lệ ở phiên gần nhất." : `Phiên gần nhất nghiêng ${r > 0.02 ? "mua chủ động" : r < -0.02 ? "bán chủ động" : "cân bằng"} (${f1(r * 100, 1)} điểm %), phương pháp ${A.method === "LEE_READY" ? "Lee–Ready (ĐO)" : A.method === "BVC" ? "BVC (ƯỚC LƯỢNG)" : "chưa rõ"}.`;
    out.push(mk("aggressor", T5, t, A.sessions, "Làn 60 phiên · phiên đối soát OK",
      q(A.method === "LEE_READY" ? ["ok", "Phiên chọn có độ phủ tick đủ (Lee–Ready)."] : ["partial", "BVC là ước lượng từ nến, không phải đo từng lệnh."], tiers(A.sessions, 20, "phiên đối soát OK"), val("tỷ lệ chủ động là mô tả; chưa kiểm định lợi thế."))));
  }

  // A6 · biến động
  const T6 = "Biến động ngắn hạn đang cao hay thấp hơn dài hạn?";
  const g = (id: string) => i.surface?.items.find((x) => x.id === id)?.value ?? null;
  const rv20 = g("rv20"), slope = g("slope"), chg5 = g("chg5");
  if (!i.surface || !fin(rv20)) out.push(empty("vol", T6, "Chưa đủ nến để tính biến động thực hiện (RV20 cần 21 nến liên tục).", "Biến động thực hiện close-to-close", "Chưa đủ nến."));
  else {
    const rel = !fin(slope) ? "chưa so được RV60 với RV5" : slope > 25 ? "biến động ngắn hạn THẤP hơn dài hạn" : slope < -25 ? "biến động ngắn hạn CAO hơn dài hạn" : "biến động ngắn và dài hạn gần nhau";
    out.push(mk("vol", T6, `RV20 ${f1(rv20)}%/năm; ${rel} (dốc ${fin(slope) ? `${slope >= 0 ? "+" : "−"}${f1(Math.abs(slope), 0)}%` : "—"}); so với 5 phiên trước ${fin(chg5) ? `${chg5 >= 0 ? "+" : "−"}${f1(Math.abs(chg5))} điểm %` : "—"}.`, i.rvObs, "Bề mặt biến động thực hiện 5–120 phiên",
      q(["ok", `Giá đóng cửa đã chốt tới ${dmy(i.surface.date)}.`], i.rvObs >= 60 ? ["ok", `${i.rvObs} quan sát RV20.`] : i.rvObs >= 20 ? ["partial", `${i.rvObs} quan sát RV20 (cần 60).`] : na(`Chỉ ${i.rvObs} quan sát RV20.`), val("bề mặt mô tả mức dao động giá đã xảy ra; không cho biết biến động tương lai.")),
      ["Dốc = 100·(RV60/RV5 − 1); chỉ số do dự án định nghĩa, không phải skew quyền chọn.", "Việt Nam không có quyền chọn niêm yết nên không có độ biến động ngụ ý."]));
  }
  return out;
}
