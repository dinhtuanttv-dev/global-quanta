// T-098 — khối "Câu trả lời" của bảng Wyckoff (hợp nhất v2 mặc định + Wyckoff Pro). Hàm thuần: chỉ đọc kết quả engine có sẵn, KHÔNG đổi engine.
// Mọi thứ là MÔ TẢ: v2 chưa có lợi thế dự báo (10/2024–10/2026), Wyckoff Pro WY-r1 và WY-r2 đều KHÔNG ĐẠT.
import type { QualityAxes, QualityLevel } from "../mtf3-vn/types";
import { WYCKOFF_PHASE_LABEL, type WyckoffResult } from "../ta-command-center/detectors/wyckoffDetector";
import type { WyScreen, WyScreenFrame } from "../quant-core/wyckoffPro/screen";

export interface WyAnswer {
  readonly id: "position" | "events" | "levels" | "consensus" | "volume" | "validation";
  readonly title: string;
  readonly text: string;
  readonly n: number;
  readonly basis: string;
  readonly quality: QualityAxes;
  readonly details: readonly string[];
}
export type WySide = "long" | "short" | null;

export const WY_KIND_VI: Record<string, string> = {
  accumulation: "Tích luỹ", "re-accumulation": "Tái tích luỹ", distribution: "Phân phối", "re-distribution": "Tái phân phối", undetermined: "Chưa rõ phía",
};
export const WY_VALIDATION_LINES = [
  "Wyckoff v2 (mặc định): kiểm định 10/2024–10/2026 — nhãn pha chưa có lợi thế dự báo nhất quán.",
  "Wyckoff Pro WY-r1 (04/12/2026): cổng mô tả và cổng lợi suất đều KHÔNG ĐẠT (docs/wyckoff-pro/18).",
  "Wyckoff Pro WY-r2 (16/12/2026): KHÔNG ĐẠT → quy tắc dừng, mô tả vĩnh viễn.",
] as const;
export const WY_VALIDATION_REASON = "MÔ TẢ · chưa kiểm định: v2 chưa có lợi thế dự báo; Wyckoff Pro WY-r1 và WY-r2 đều KHÔNG ĐẠT. Không phải tín hiệu giao dịch.";

const px = (v: number) => Math.round(v).toLocaleString("vi-VN");
const dmy = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const q = (data: [QualityLevel, string], sample: [QualityLevel, string], validation: [QualityLevel, string]): QualityAxes => ({
  data: data[0], dataReason: data[1], sample: sample[0], sampleReason: sample[1], validation: validation[0], validationReason: validation[1],
});
/** Khoảng cách tới mức giá so với giá hiện tại, "+3,2%" / "−4,1%". */
export const distPct = (price: number, close: number): string => {
  if (!(close > 0)) return "—";
  const d = (price / close - 1) * 100;
  return `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(1).replace(".", ",")}%`;
};

/** Phía của kết quả v2: tích luỹ/spring/test/markup = mua; phân phối/markdown = bán; còn lại không rõ. */
export function v2Side(r: WyckoffResult | null): WySide {
  if (!r || (r.status && r.status !== "active")) return null;
  if (r.phase === "accumulation" || r.phase === "spring" || r.phase === "test" || r.phase === "markup") return "long";
  if (r.phase === "distribution" || r.phase === "decline") return "short";
  return null;
}
const SIDE_VI = (s: WySide) => (s === "long" ? "phía mua" : s === "short" ? "phía bán" : "chưa rõ phía");

export function frameLine(fr: WyScreenFrame | null): string {
  if (!fr) return "không có cấu trúc";
  const kind = WY_KIND_VI[fr.kind] ?? fr.kind;
  return `${kind} · Phase ${fr.phase}${fr.status === "done" ? " (vừa xong)" : fr.status === "failed" ? " (vừa thất bại)" : ""}${fr.match ? ` · gần mẫu ${fr.match.short} ${fr.match.matched}/${fr.match.total}` : ""}`;
}

export interface WyAnswerInput {
  readonly v2: WyckoffResult | null;
  readonly alt: WyckoffResult | null;
  readonly screen: WyScreen | null;
  readonly close: number | null;
  readonly barCount: number;
}

export function buildWyckoffAnswers(i: WyAnswerInput): WyAnswer[] {
  const r = i.v2, s = i.screen, close = i.close;
  const status = r ? (r.status ?? (r.phase === "undetermined" ? "insufficient" : "active")) : "insufficient";
  const active = !!r && status === "active" && r.phase !== "undetermined";
  const events = r ? [...r.events].sort((a, b) => a.index - b.index) : [];
  const dq: [QualityLevel, string] = !r ? ["na", "Chưa có kết quả engine."] : i.barCount >= 250 ? ["ok", `${i.barCount} nến.`] : ["partial", `Chỉ ${i.barCount} nến (cần ≥ 250 cho engine v2).`];
  const sq = (n: number, label: string): [QualityLevel, string] => (n >= 4 ? ["ok", `${n} ${label} (đủ ≥ 4).`] : n > 0 ? ["partial", `Chỉ ${n} ${label} (cần ≥ 4).`] : ["na", `Chưa có ${label}.`]);
  const val: [QualityLevel, string] = ["partial", WY_VALIDATION_REASON];

  // 1) Vị trí
  const posText = !r ? "Chưa có kết quả." : active
    ? `v2: ${WYCKOFF_PHASE_LABEL[r.phase]}${r.wyckoffPhase ? ` · Phase ${r.wyckoffPhase}` : ""}.`
    : status === "historical" ? "v2: chưa xác định pha hiện tại (chỉ còn cấu trúc cũ hết hiệu lực)." : "v2: chưa đủ bằng chứng để kết luận pha.";
  const proText = s ? ` Pro — Ngày: ${frameLine(s.D)}; Tuần: ${frameLine(s.W)}.` : " Pro: chưa có (cần khung Ngày ≥ 60 phiên).";
  const position: WyAnswer = { id: "position", title: "Đang ở cấu trúc và pha nào?", text: posText + proText, n: events.length, basis: "v2 · Wyckoff Pro Ngày/Tuần", quality: q(dq, sq(events.length, "sự kiện"), val),
    details: [r?.statusReason ?? "", r?.historical ? `Cấu trúc gần nhất: ${WYCKOFF_PHASE_LABEL[r.historical.phase]} ${dmy(r.historical.startDate)} → ${dmy(r.historical.endDate)} — ${r.historical.reason}` : ""].filter(Boolean) };

  // 2) Sự kiện
  const last = events.slice(-3).map((e) => `${e.event} ${dmy(e.date)}${e.confirmedIndex === null ? " (chờ xác nhận)" : ""}`);
  const nxt = s?.D?.match?.next ? `Bước kế trong sơ đồ (Ngày): ${s.D.match.next}.` : s?.D?.match ? "Đã qua bước bắt buộc cuối của sơ đồ gần nhất (Ngày)." : s?.D ? "Ngày còn ở Phase A/B: chưa phân biệt được sơ đồ nào." : "";
  const evText = events.length ? `Gần nhất: ${last.join(" · ")}.${nxt ? ` ${nxt}` : ""}` : `Chưa có sự kiện nào đã nhận diện.${nxt ? ` ${nxt}` : ""}`;
  const eventsA: WyAnswer = { id: "events", title: "Đã có những sự kiện nào, bước kế là gì?", text: evText, n: events.length, basis: "sự kiện v2 + sơ đồ khớp gần nhất của Pro", quality: q(dq, sq(events.length, "sự kiện"), val),
    details: events.slice(-8).map((e) => `${e.event} · ${dmy(e.date)}${e.confirmedDate && e.confirmedDate !== e.date ? ` · xác nhận ${dmy(e.confirmedDate)}` : ""}`) };

  // 3) Mức
  const lo = r?.rangeLow ?? null, hi = r?.rangeHigh ?? null;
  const side = v2Side(r);
  const inval = lo == null || hi == null ? "" : side === "long" ? ` Cấu trúc phía mua mất hiệu lực nếu đóng cửa dưới ${px(lo)}${close ? ` (${distPct(lo, close)} so với giá)` : ""}.`
    : side === "short" ? ` Cấu trúc phía bán mất hiệu lực nếu đóng cửa trên ${px(hi)}${close ? ` (${distPct(hi, close)} so với giá)` : ""}.` : " Chưa rõ phía nên chưa có mức vô hiệu một chiều.";
  const levels: WyAnswer = { id: "levels", title: "Range và mức vô hiệu ở đâu?", text: lo != null && hi != null ? `${active ? "Range" : "Range lịch sử"} ${px(lo)}–${px(hi)}${r?.rangeStartDate ? ` từ ${dmy(r.rangeStartDate)}` : ""}.${inval}` : "Chưa tìm thấy trading range.",
    n: lo != null ? 1 : 0, basis: "biên range của engine v2", quality: q(dq, lo != null ? ["partial", "Một range, chưa có lần lặp để đối chiếu."] : ["na", "Chưa có range."], val), details: s?.D ? [`Pro Ngày: range ${px(s.D.support)}–${px(s.D.resistance)} từ ${dmy(s.D.start)}`] : [] };

  // 4) Đồng thuận
  const sides: { name: string; side: WySide }[] = [{ name: "v2", side: v2Side(r) }, { name: "Pro Ngày", side: s?.D?.side ?? null }, { name: "Pro Tuần", side: s?.W?.side ?? null }];
  const known = sides.filter((x) => x.side);
  const longN = known.filter((x) => x.side === "long").length, shortN = known.filter((x) => x.side === "short").length;
  const verdict = known.length < 2 ? "chưa đủ nguồn có phía để so sánh" : longN && shortN ? "KHÔNG đồng thuận (có nguồn phía mua, có nguồn phía bán)" : `đồng thuận ${SIDE_VI(longN ? "long" : "short")} (${known.length}/3 nguồn)`;
  const consensus: WyAnswer = { id: "consensus", title: "Các engine và các khung có đồng thuận không?", text: `${sides.map((x) => `${x.name}: ${SIDE_VI(x.side)}`).join(" · ")} → ${verdict}.${s?.dw === "opposite" ? " Ngày ngược phía Tuần chứa nó." : ""}`,
    n: known.length, basis: "so phía của v2, Pro Ngày, Pro Tuần", quality: q(dq, known.length >= 3 ? ["ok", "Cả 3 nguồn có phía."] : known.length ? ["partial", `${known.length}/3 nguồn có phía.`] : ["na", "Không nguồn nào có phía."], val),
    details: [i.alt ? `Engine ${i.alt.engine ?? "v3"} (thử nghiệm): ${i.alt.status === "active" && i.alt.phase !== "undetermined" ? WYCKOFF_PHASE_LABEL[i.alt.phase] : "chưa xác định"}` : "", s ? `Ngày ↔ Tuần: ${s.dw === "same" ? "Tuần cùng phía" : s.dw === "opposite" ? "Tuần NGƯỢC phía" : s.dw === "open" ? "Ngày hoặc Tuần chưa rõ phía" : "không có cấu trúc Tuần chứa"}` : ""].filter(Boolean) };

  // 5) Khối lượng
  const checks = r?.checks ?? [];
  const okN = checks.filter((c) => c.ok === true).length, avail = checks.filter((c) => c.ok !== null).length;
  const volume: WyAnswer = { id: "volume", title: "Bằng chứng khối lượng (VSA) ủng hộ không?", text: avail ? `${okN}/${avail} tiêu chí đạt (đếm tiêu chí, không phải xác suất).${r?.evidence ? " Có bảng bằng chứng VSA theo tài liệu (khối D)." : ""}` : "Chưa áp dụng tiêu chí nào (cần cấu trúc đang hoạt động).",
    n: avail, basis: "tiêu chí của engine v2", quality: q(dq, sq(avail, "tiêu chí"), val), details: checks.map((c) => `${c.ok === true ? "✓" : c.ok === false ? "✗" : "–"} ${c.label}`) };

  // 6) Kiểm định
  const validation: WyAnswer = { id: "validation", title: "Đã kiểm định chưa?", text: "Chưa: v2 không có lợi thế dự báo nhất quán; Wyckoff Pro trượt WY-r1 và WY-r2. Dùng để đọc hình thái, không dùng làm tín hiệu.", n: 3, basis: "ba kết quả kiểm định đã chốt", quality: q(["ok", "Kết quả lưu trong repo (docs/wyckoff-pro)."], ["ok", "WY-r1 30 mã; v2 10/2024–10/2026."], ["partial", "Không đạt tiêu chí làm tín hiệu."]), details: WY_VALIDATION_LINES };
  return [position, eventsA, levels, consensus, volume, validation];
}
