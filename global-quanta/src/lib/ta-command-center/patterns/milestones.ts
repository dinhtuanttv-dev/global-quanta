// Smart Note Blueprint v2 — Bước 3: 4 MỐC CẢNH BÁO của một mô hình Pattern Scanner (để "🔔 Gắn cảnh báo lên Chart"):
// Phá vỡ biên (đường ĐỘNG — giá nội suy theo phiên), Pullback (mức phá vỡ), Thất bại 50%, Mục tiêu 1×. Chiều theo mô hình tăng / giảm.
import type { PatternAlertRole } from "../../priceAlerts";
import type { PatternInsight } from "./patternInsights";
import { lineAtIdx, triggerLine } from "./developingFit";
import { wavesOf } from "../chart/patternFullScene";
import { countedEnd } from "../patternWaves";

export interface Milestone {
  role: Exclude<PatternAlertRole, "developing">;
  label: string;
  /** above = báo khi giá ≥ mức, below = khi ≤. */
  kind: "above" | "below";
  /** Mức hiện tại (đường động: giá của đường tại nến cuối). */
  price: number;
  trendline?: { d0: string; p0: number; d1: string; p1: number };
  /** null = dùng được; chuỗi = lý do chưa dùng được. */
  disabled: string | null;
}
// T-237 F4: "Biên hôm nay" (trước: "Phá vỡ biên") — giá của đường biên tại nến cuối, khác "Giá đóng phiên phá vỡ" trong dòng mức giá.
export const ROLE_LABEL: Record<Milestone["role"], string> = { breakout: "Biên hôm nay", pullback: "Pullback", fail: "Thất bại 50%", target1: "Mục tiêu 1×", ewDone: "E hoàn tất", ewTarget: "Cú đẩy chạm mục tiêu" };

/** `${khung}|${loại}|${ngày bắt đầu}` — khoá mô hình lưu trong cảnh báo; đổi qua lại với id thẻ Smart Note. */
export const patternKeyOf = (ins: Pick<PatternInsight, "pattern">) => `${ins.pattern.timeframe}|${ins.pattern.type}|${ins.pattern.startDate}`;
/** CH3: cảnh báo của cốc tay cầm CAN SLIM dùng khoá `D|CAMSLIM_CUP|<ngày môi trái>` (khớp định dạng khoá Gateway) ↔ thẻ `camslim:<ngày>`. */
export const CUP_KEY_TYPE = "CAMSLIM_CUP";
export const cupKeyOf = (m: { id: string }) => `D|${CUP_KEY_TYPE}|${m.id.slice("camslim:".length)}`;
/** IHS: khoá `D|IHS|<ngày vai trái>` ↔ thẻ `ihs:<ngày>`. */
export const IHS_KEY_TYPE = "IHS";
export const ihsKeyOf = (m: { id: string }) => `D|${IHS_KEY_TYPE}|${m.id.slice("ihs:".length)}`;
export const noteIdFromKey = (key: string) => {
  const [tf, type, date] = key.split("|");
  return type === CUP_KEY_TYPE ? `camslim:${date}` : type === IHS_KEY_TYPE ? `ihs:${date}` : `patterns:${tf}:${type}:${date}`;
};

export function milestonesOf(ins: PatternInsight): Milestone[] {
  const p = ins.pattern, bull = p.dir === "bull", up = bull ? "above" : "below", down = bull ? "below" : "above";
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const tl = triggerLine(p, ins.bars), now = tl ? lineAtIdx(tl, ins.bars, ins.bars.length - 1) : null;
  const breakout: Milestone = tl && now != null
    ? { role: "breakout", label: ROLE_LABEL.breakout, kind: up, price: r2(now), trendline: { d0: tl.d0, p0: tl.p0, d1: tl.d1, p1: tl.p1 }, disabled: null }
    : p.levelNow != null ? { role: "breakout", label: ROLE_LABEL.breakout, kind: up, price: r2(p.levelNow), disabled: null }
      : { role: "breakout", label: ROLE_LABEL.breakout, kind: up, price: 0, disabled: "mô hình không có đường / mức phá vỡ" };
  const lvl = (role: Milestone["role"], kind: "above" | "below", v: number | null | undefined, why: string): Milestone =>
    v != null && v > 0 ? { role, label: ROLE_LABEL[role], kind, price: r2(v), disabled: null } : { role, label: ROLE_LABEL[role], kind, price: 0, disabled: why };
  return [
    breakout,
    lvl("pullback", down, p.levelAtBreakout, "chưa phá vỡ — chưa có mức pullback"),
    lvl("fail", down, p.failLevel, "chưa có mức thất bại"),
    lvl("target1", up, p.targets?.[0], "chưa có mục tiêu"),
  ];
}

/**
 * T-231 (FEATURE_PSV2_EW): 2 mốc Elliott (mô tả, chưa kiểm định) của mẫu đếm được sóng. Không đếm được / mẫu "thử" (chữ nhật) -> [].
 *   - ewDone "E hoàn tất" (chéo: "Sóng 5 hoàn tất"): giá vượt lại điểm cuối sóng áp chót (D / 4) — xác nhận sóng cuối đã xong
 *     (tài liệu: phá đường B-D / 2-4). Chiều theo hình học: điểm cuối thấp hơn điểm áp chót -> báo khi giá ≥ mức, và ngược lại.
 *     Mới có A–D (chờ E) -> khoá.
 *   - ewTarget: mục tiêu Elliott tham khảo (tam giác thu hẹp đủ E: cú đẩy ≈ chân rộng nhất; chéo kết thúc: về vùng sóng 2).
 * Giá đóng cửa nến cuối đã qua mức -> khoá (chuông sẽ kêu ngay, không còn ý nghĩa báo trước).
 */
export function waveMilestonesOf(ins: PatternInsight): Milestone[] {
  const w = wavesOf(ins.pattern);
  if (!w || w.trial) return [];
  const pts = [...(ins.pattern.points ?? [])].sort((a, b) => a.i - b.i);
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const diag = w.tag === "ED" || w.tag === "LD";
  const doneLabel = diag ? "Sóng 5 hoàn tất" : ROLE_LABEL.ewDone;
  const out: Milestone[] = [];
  // T-237 F5 (N8): điểm cuối / áp chót của CÁCH ĐẾM (nêm có thể còn một nhịp hồi sau sóng 5, nằm ngoài cách đếm).
  const end = countedEnd(w), last = pts[end], pen = pts[end - 1];
  if (w.pending) out.push({ role: "ewDone", label: doneLabel, kind: "above", price: 0, disabled: "chờ sóng E hình thành" });
  else if (last && pen) out.push({ role: "ewDone", label: doneLabel, kind: last.price < pen.price ? "above" : "below", price: r2(pen.price), disabled: null });
  const tLabel = diag ? "Chạm vùng sóng 2" : ROLE_LABEL.ewTarget;
  if (w.target && last) out.push({ role: "ewTarget", label: tLabel, kind: w.target.price >= last.price ? "above" : "below", price: r2(w.target.price), disabled: null });
  else out.push({ role: "ewTarget", label: tLabel, kind: "above", price: 0, disabled: w.pending ? "chờ sóng E hình thành" : "cách đếm này không có mục tiêu tham khảo" });
  const close = ins.bars.length ? ins.bars[ins.bars.length - 1][4] : null;
  return out.map((m) => (!m.disabled && close != null && (m.kind === "above" ? close >= m.price : close <= m.price)
    ? { ...m, disabled: `giá đóng cửa gần nhất (${close.toLocaleString("vi-VN")}) đã qua mức ${m.price.toLocaleString("vi-VN")} — ${m.role === "ewDone" ? "sóng cuối đã hoàn tất" : "đã chạm mục tiêu"}` } : m));
}
