// Smart Note Blueprint v2 — Bước 3: 4 MỐC CẢNH BÁO của một mô hình Pattern Scanner (để "🔔 Gắn cảnh báo lên Chart"):
// Phá vỡ biên (đường ĐỘNG — giá nội suy theo phiên), Pullback (mức phá vỡ), Thất bại 50%, Mục tiêu 1×. Chiều theo mô hình tăng / giảm.
import type { PatternAlertRole } from "../../priceAlerts";
import type { PatternInsight } from "./patternInsights";
import { lineAtIdx, triggerLine } from "./developingFit";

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
export const ROLE_LABEL: Record<Milestone["role"], string> = { breakout: "Phá vỡ biên", pullback: "Pullback", fail: "Thất bại 50%", target1: "Mục tiêu 1×" };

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
