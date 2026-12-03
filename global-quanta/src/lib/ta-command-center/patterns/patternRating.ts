// Smart Note Blueprint v2 — Bước 1 (03/12/2026): CHẤM SAO CHẤT LƯỢNG HÌNH HỌC (1★–5★) cho một mô hình Pattern Scanner v2 (Pring).
// Hàm thuần, chỉ đọc PatternFull (Gateway /strategies/patterns/:symbol) — không gọi API, không đổi bộ lọc.
// GUARDRAIL: số sao đo ĐỘ CHUẨN HÌNH HỌC & BỐI CẢNH theo tiêu chí Pring — KHÔNG phải xác suất thắng. Nhãn kiểm định thống kê
// (EXPERIMENTAL / VALIDATED, doc.evidence.label) là tầng thông tin RIÊNG, hiển thị tách bạch.
import type { PatternFull } from "../../../hooks/usePatterns";

export type RatingKey = "pring" | "volume" | "context" | "trigger";
export interface RatingPart { key: RatingKey; label: string; score: number; max: number; notes: string[] }
export interface PatternRating {
  /** 0–100. */
  score: number;
  stars: 1 | 2 | 3 | 4 | 5;
  parts: RatingPart[];
  /** Câu tách bạch chất lượng cấu trúc với kiểm định thống kê (dùng cho tooltip). */
  disclaimer: string;
}

export const STAR_DISCLAIMER = "Số sao = độ chuẩn hình học & bối cảnh theo tiêu chí Pring, KHÔNG phải xác suất thắng. Kiểm định thống kê xem nhãn EXPERIMENTAL / VALIDATED riêng.";
/** Tiêu chí co hẹp khối lượng của bộ máy Pring (checks.key). */
const VOL_CONTRACT_KEYS = new Set(["vol", "volContract", "rsVol", "hvol"]);
const TRIANGLE_RE = /TRIANGLE|PENNANT/;
const round1 = (v: number) => Math.round(v * 10) / 10;

export function starsOf(score: number): 1 | 2 | 3 | 4 | 5 {
  return score >= 90 ? 5 : score >= 75 ? 4 : score >= 55 ? 3 : score >= 35 ? 2 : 1;
}

export function ratePattern(p: PatternFull): PatternRating {
  // 1. Tuân thủ tiêu chí Pring (30): tỷ lệ tiêu chí đạt trên số tiêu chí đánh giá được (ok !== null).
  const valid = (p.checks ?? []).filter((c) => c.ok !== null);
  const okN = valid.filter((c) => c.ok === true).length;
  const pring = 30 * (okN / Math.max(1, valid.length));

  // 2. Thanh khoản phá vỡ & co hẹp KL (25).
  let volume = 0; const vNotes: string[] = [];
  const vr = p.breakout?.volRatio ?? null;
  if (vr != null && vr >= 1.5) { volume += 15; vNotes.push(`KL phá vỡ ${vr.toFixed(2)}× ≥ 1,5×`); }
  else if (vr != null && vr >= 1.1) { volume += 8; vNotes.push(`KL phá vỡ ${vr.toFixed(2)}× (1,1–1,5×)`); }
  else if (p.breakout) vNotes.push("KL phá vỡ yếu / chưa có");
  else vNotes.push("chưa phá vỡ — chưa chấm KL phá vỡ");
  if ((p.checks ?? []).some((c) => VOL_CONTRACT_KEYS.has(c.key) && c.ok === true)) { volume += 10; vNotes.push("KL co hẹp trong thân mô hình"); }
  volume = Math.min(25, volume);

  // 3. Bối cảnh xu hướng & động lượng (25).
  let context = 0; const cNotes: string[] = [];
  const ctx = p.context;
  if (ctx?.withTrend === true && ctx?.counterTrend !== true) { context += 12; cNotes.push("thuận xu hướng chính"); }
  else cNotes.push(ctx?.counterTrend ? "ngược xu hướng chính" : "không thuận xu hướng chính");
  if (ctx?.divergence === false) { context += 7; cNotes.push("không phân kỳ động lượng"); }
  else if (ctx?.divergence === true) cNotes.push("có phân kỳ động lượng (cảnh báo)");
  const tri = TRIANGLE_RE.test(p.type);
  const tp = ctx?.trianglePosition ?? null;
  if (!tri || tp == null) { context += 6; if (tri) cNotes.push("chưa có vị trí phá vỡ trong tam giác"); }
  else if (tp >= 0.5 && tp <= 0.67) { context += 6; cNotes.push(`phá vỡ ở ${Math.round(tp * 100)}% chiều dài tam giác (½–⅔)`); }
  else cNotes.push(`vị trí tam giác ${Math.round(tp * 100)}% (ngoài ½–⅔)`);

  // 4. R:R & nến tại điểm kích hoạt (20).
  let trigger = 0; const tNotes: string[] = [];
  const rr = p.plan?.rr ?? null;
  if (rr != null && rr >= 3) { trigger += 10; tNotes.push(`R:R ${rr.toFixed(2)} ≥ 3`); }
  else if (rr != null && rr >= 2) { trigger += 5; tNotes.push(`R:R ${rr.toFixed(2)} (2–3)`); }
  else tNotes.push(rr == null ? "chưa có kế hoạch R:R" : `R:R ${rr.toFixed(2)} < 2`);
  const conf = p.barSignals?.confirm?.length ?? 0, warn = p.barSignals?.warn?.length ?? 0;
  if (conf > 0) { trigger += 10; tNotes.push(`${conf} nến xác nhận`); }
  if (warn > 0) { trigger -= 5; tNotes.push(`${warn} nến cảnh báo ngược hướng`); }
  trigger = Math.max(0, trigger);

  const parts: RatingPart[] = [
    { key: "pring", label: "Tiêu chí Pring", score: round1(pring), max: 30, notes: [`${okN}/${valid.length} tiêu chí đạt`] },
    { key: "volume", label: "Thanh khoản & co hẹp KL", score: volume, max: 25, notes: vNotes },
    { key: "context", label: "Bối cảnh xu hướng", score: context, max: 25, notes: cNotes },
    { key: "trigger", label: "R:R & nến kích hoạt", score: trigger, max: 20, notes: tNotes },
  ];
  const score = round1(parts.reduce((s, x) => s + x.score, 0));
  return { score, stars: starsOf(score), parts, disclaimer: STAR_DISCLAIMER };
}

export const starText = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);
