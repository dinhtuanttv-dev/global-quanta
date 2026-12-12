// @gq/quant-core · Cổng 0 v0.4 — mức phù hợp cấu trúc (mục 8): bảng pha × tín hiệu 8.1 (đóng băng tới Cổng 1), cờ NZ-1..3 và PHA-LECH.
// Ở Cổng 1 NZ và PHA-LECH chỉ GẮN CỜ (Q-21, Q-10): mức "cuoi" bằng "goc" trừ khi công tắc chuyển sang "downgrade" (phiên bản quy tắc mới).
// Không quy tắc nào nâng bậc. AC-29: không đường mã nào hạ bậc theo nhãn đa khung hay nhãn kết nối.
import type { Cong0Config, Cong0Switches } from "./config";
import { SUIT_ORDER, type DowngradeCode, type NzCode, type Phase, type Signal, type Stage4, type Suit } from "./types";
import { phaLech } from "./weinstein";

const R = "RAT_PHU_HOP", P = "PHU_HOP", C = "CO_DIEU_KIEN", K = "KHONG_PHU_HOP";
/** Bảng 8.1 — cột M1, M2, M3, M4; B1–B4 luôn "Chỉ để thoát". */
export const SUIT_TABLE: Readonly<Record<Exclude<Phase, "P0">, readonly [Suit, Suit, Suit, Suit]>> = Object.freeze({
  P1: [C, C, C, K], P2: [P, R, R, C], P3: [R, P, P, C], P4: [K, K, K, K], P5: [K, K, K, K], P6: [K, K, K, C],
} as const);

export function baseSuit(phase: Phase, sig: Signal): Suit | null {
  if (phase === "P0") return null;
  if (sig[0] === "B") return "CHI_DE_THOAT";
  return SUIT_TABLE[phase][Number(sig[1]) - 1];
}

const lower = (a: Suit, b: Suit): Suit => (SUIT_ORDER.indexOf(a) >= SUIT_ORDER.indexOf(b) ? a : b);
const downOne = (a: Suit): Suit => SUIT_ORDER[Math.min(SUIT_ORDER.length - 1, SUIT_ORDER.indexOf(a) + 1)];

export interface NzInputs {
  close: number; atrD: number; devD: number;
  /** Đỉnh swing W1 gần nhất đã biết (kháng cự theo hướng mua); null nếu chưa có. */
  swingHighW: number | null;
  maD: number; maW: number; maDPrev: number; maWPrev: number; atrDPrev: number;
}

/** Cờ NZ cho sự kiện MUA (mục 8.2). Tín hiệu bán chỉ để thoát nên không xét NZ. */
export function nzFlags(x: NzInputs, cfg: Cong0Config): NzCode[] {
  const out: NzCode[] = [];
  const ok = (v: number) => Number.isFinite(v);
  if (x.swingHighW !== null && ok(x.atrD) && x.atrD > 0 && x.swingHighW > x.close && (x.swingHighW - x.close) / x.atrD < cfg.ROOM_MIN) out.push("NZ-1");
  if ([x.maD, x.maW, x.atrD, x.maDPrev, x.maWPrev, x.atrDPrev].every(ok) && x.atrD > 0 && x.atrDPrev > 0) {
    const s = Math.abs(x.maD - x.maW) / x.atrD, sPrev = Math.abs(x.maDPrev - x.maWPrev) / x.atrDPrev;
    if (s > cfg.SPREAD_MAX && s > sPrev) out.push("NZ-2");
  }
  if (ok(x.devD) && x.devD > cfg.NZ_DEV) out.push("NZ-3");
  return out;
}

export interface SuitResult { goc: Suit; cuoi: Suit; ly_do_ha_bac: DowngradeCode[]; co_nz: NzCode[]; pha_lech: boolean; pha_lech_s4: boolean }

export function suitability(phase: Phase, sig: Signal, stage: Stage4, nz: NzCode[], sw: Pick<Cong0Switches, "NZ_MODE" | "PHA_LECH_MODE">): SuitResult | null {
  const goc = baseSuit(phase, sig);
  if (!goc) return null;
  const lech = phaLech(phase, stage);
  const isBuy = sig[0] === "M";
  const s4 = isBuy && stage === "S4" && (phase === "P2" || phase === "P3");
  let cuoi = goc;
  const ly: DowngradeCode[] = [];
  if (isBuy && sw.NZ_MODE === "downgrade" && nz.length) { const n = lower(cuoi, "KHONG_PHU_HOP"); if (n !== cuoi) { cuoi = n; ly.push(...nz); } }
  if (isBuy && sw.PHA_LECH_MODE === "downgrade") {
    if (lech) { const n = downOne(cuoi); if (n !== cuoi) { cuoi = n; ly.push("PHA-LECH"); } }
    if (s4) { const n = lower(cuoi, "CO_DIEU_KIEN"); if (n !== cuoi) { cuoi = n; ly.push("PHA-LECH-S4"); } }
  }
  return { goc, cuoi, ly_do_ha_bac: ly, co_nz: isBuy ? nz : [], pha_lech: lech, pha_lech_s4: s4 };
}

export const isPositiveSuit = (s: Suit | null | undefined) => s === "RAT_PHU_HOP" || s === "PHU_HOP";
