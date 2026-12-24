// T-229 F1 — Thần đèn nhân vật (docs/than-den/15): luật phân loại 3 trạng thái thị trường, 3 "giọng diễn" và dáng theo GenieState.
// Thuần TS, không DOM: bộ vẽ (F2, stage/figureDraw.ts) chỉ đọc Pose + FigureStyle. Màu KHÔNG ở đây (vẫn smokeParams, R12/R13c).
// Mô tả trạng thái thị trường, không phải tín hiệu mua bán. Ngưỡng là lựa chọn hiển thị đặt trước (Q2), không chỉnh bằng dữ liệu.
import { clamp01, mix, smooth } from "./flight";
import type { GenieState } from "./types";

export type MoodClass = "up" | "flat" | "down";

/** Q2: vào Tăng khi độ rộng ≥ 0,60, rời khi < 0,57; vào Giảm khi ≤ 0,40, rời khi > 0,43 (trễ ±0,03 chống nhảy qua lại). */
export const FIGURE_RULES = Object.freeze({ up: 0.6, down: 0.4, hyst: 0.03, sleepAfterS: 20, sleepRampS: 1.5, blendTau: 0.4 });

/**
 * Độ rộng = tăng / (tăng + giảm), HOSE (mood.inputs.breadth.value). null (chưa có số) -> Đi ngang.
 * prev = lớp đang hiển thị (để giữ trễ); null = lần đầu, so thẳng ngưỡng.
 */
export function moodClass(breadth: number | null | undefined, prev: MoodClass | null = null, R = FIGURE_RULES): MoodClass {
  if (typeof breadth !== "number" || !Number.isFinite(breadth)) return "flat";
  if (prev === "up" && breadth >= R.up - R.hyst) return "up";
  if (prev === "down" && breadth <= R.down + R.hyst) return "down";
  if (breadth >= R.up) return "up";
  if (breadth <= R.down) return "down";
  return "flat";
}

/** Giọng diễn: mọi trường là số (0..1 trừ khi ghi khác) để chuyển mượt bằng nội suy. */
export interface FigureStyle {
  /** Dáng gốc khi đứng yên. arms: 0 dang tay, 1 khoanh tay; raise: giơ hai tay; chin: tay chống cằm. */
  arms: number; raise: number; chin: number;
  /** smile −1 mếu … 1 cười tươi; brow −1 nhíu lo … 1 nhướng vui. */
  smile: number; brow: number;
  /** Nét hoạt hình (B). eyeScale: 1 thường, 1,35 mắt to. */
  outline: number; eyeScale: number; blush: number; bounce: number; sparkle: number;
  /** Khói sống (A): tỉ lệ đốm khói phủ thân (nhân với ngân sách đốm theo bậc máy). */
  dots: number;
  /** Điện ảnh (C): tia sáng, viền sáng, góc tối. */
  rays: number; rim: number; vignette: number;
  /** Nhịp chuyển động (1 = thường). */
  tempo: number;
}

/** Q1: Tăng = B hoạt hình vui nhộn, Đi ngang = A khói sống, Giảm = C điện ảnh. */
export const FIGURE_STYLES: Readonly<Record<MoodClass, Readonly<FigureStyle>>> = Object.freeze({
  up: Object.freeze({ arms: 0.2, raise: 1, chin: 0, smile: 1, brow: 1, outline: 1, eyeScale: 1.35, blush: 1, bounce: 1, sparkle: 1, dots: 0, rays: 0, rim: 0, vignette: 0, tempo: 1.25 }),
  flat: Object.freeze({ arms: 1, raise: 0, chin: 0, smile: 0.6, brow: 0.3, outline: 0, eyeScale: 1, blush: 0, bounce: 0, sparkle: 0, dots: 1, rays: 0, rim: 0, vignette: 0, tempo: 1 }),
  down: Object.freeze({ arms: 1, raise: 0, chin: 1, smile: -0.2, brow: -0.5, outline: 0, eyeScale: 1, blush: 0, bounce: 0, sparkle: 0, dots: 0.5, rays: 1, rim: 1, vignette: 1, tempo: 0.8 }),
});
const STYLE_KEYS = Object.keys(FIGURE_STYLES.flat) as (keyof FigureStyle)[];

export function blendStyle(a: FigureStyle, b: FigureStyle, k: number): FigureStyle {
  const t = clamp01(k), out = {} as FigureStyle;
  if (t === 0) return { ...a };
  if (t === 1) return { ...b }; // đúng đích, không sai số dấu phẩy động
  for (const key of STYLE_KEYS) out[key] = mix(a[key], b[key], t);
  return out;
}

/** Một bước chuyển giọng diễn về đích (~1,2 s gần trọn: blendTau 0,4 s). reduced -> nhảy thẳng tới đích, không chuyển tiếp. */
export function stepStyle(cur: FigureStyle, target: FigureStyle, dtS: number, reduced = false, R = FIGURE_RULES): FigureStyle {
  if (reduced) return { ...target };
  return blendStyle(cur, target, 1 - Math.exp(-Math.max(0, dtS) / R.blendTau));
}

/** Q3: ngoài giờ (closed) đứng yên ≥ 20 s thì ngủ gật (lên dần 1,5 s); có tương tác (idleS về 0) là tỉnh. */
export function sleepLevel(closed: boolean, idleS: number, R = FIGURE_RULES): number {
  return closed ? smooth(R.sleepAfterS, R.sleepAfterS + R.sleepRampS, idleS) : 0;
}

/** Dáng một khung hình. Góc tay dạng trọng số 0..1, bộ vẽ tự đổi ra toạ độ. */
export interface Pose {
  arms: number; raise: number; chin: number;
  wave: number; ear: number; offer: number;
  /** −1 chỉ sang trái … 1 sang phải, 0 không chỉ. */
  point: number;
  smile: number; brow: number;
  /** 0 mở mắt … 1 nhắm (ngủ). */
  sleep: number;
  /** Độ mở miệng khi nói (0..1). */
  talk: number;
  /** Nghiêng đầu/thân (radian). */
  tilt: number;
  /** Nảy lên (0..1, nhân với chiều cao thân ở bộ vẽ) + nén giãn. */
  hop: number; sx: number; sy: number;
  /** Hướng mắt thêm vào hướng nhìn con trỏ (−1..1). */
  lookY: number;
  /** Rũ vai khi mất dữ liệu (0..1). */
  slump: number;
}

export interface PoseInput {
  /** Giây kể từ khi cảnh chạy (đồng hồ của cảnh). */
  t: number;
  /** Độ mở miệng từ giọng nói (setMouth / pulseMouth, 0..1). */
  mouth?: number;
  /** Hướng chỉ (setPoint, −1..1). */
  point?: number;
  /** sleepLevel(). */
  sleep?: number;
  /** Giảm chuyển động: không nảy, không thở, không vung tay. */
  reduced?: boolean;
}

const MAX_TILT = 0.2;

export function poseOf(state: GenieState, s: FigureStyle, inp: PoseInput): Pose {
  const t = inp.reduced ? 0 : inp.t, w = t * s.tempo, mouth = clamp01(inp.mouth ?? 0), live = inp.reduced ? 0 : 1;
  const p: Pose = { arms: s.arms, raise: s.raise, chin: s.chin, wave: 0, ear: 0, offer: 0, point: 0, smile: s.smile, brow: s.brow, sleep: 0, talk: 0, tilt: 0, hop: 0, sx: 1, sy: 1, lookY: 0, slump: 0 };
  switch (state) {
    case "summoning": Object.assign(p, { arms: 0, raise: 0, chin: 0, smile: 0.7, brow: 0.4 }); break;
    case "returning": Object.assign(p, { arms: 0.3, raise: 0, chin: 0, wave: 1, smile: 0.4 }); break;
    case "listening": Object.assign(p, { ear: 1, chin: 0, raise: 0, tilt: 0.12 }); break;
    case "thinking": Object.assign(p, { chin: 1, raise: 0, lookY: -0.6, brow: Math.min(s.brow, 0.1) }); break;
    case "speaking": Object.assign(p, { arms: Math.min(s.arms, 0.5), raise: s.raise * 0.5, chin: 0, talk: mouth }); break;
    case "granting": Object.assign(p, { offer: 1, arms: 0, raise: 0.35, chin: 0, smile: 1, brow: 0.8 }); break;
    case "bullish": Object.assign(p, { raise: 1, chin: 0, smile: 1, brow: 1 }); break;
    case "bearish": Object.assign(p, { raise: 0, chin: 0.6, smile: -0.6, brow: -0.8 }); break;
    case "alert": Object.assign(p, { point: Math.max(-1, Math.min(1, inp.point ?? 1)) || 1, raise: 0, chin: 0, smile: 0.2, brow: 0.6 }); break;
    case "offline": Object.assign(p, { arms: 1, raise: 0, chin: 0, smile: 0, brow: -0.2, slump: 1 }); break;
    default: break; // idle, dormant: dáng gốc
  }
  if (state !== "alert" && inp.point) p.point = Math.max(-1, Math.min(1, inp.point)); // dẫn đường (setPoint) ở mọi trạng thái thức
  // Ngủ gật ghi đè: khoanh tay, nhắm mắt, nghiêng đầu, không nói.
  const z = clamp01(inp.sleep ?? 0);
  if (z > 0) {
    p.arms = mix(p.arms, 1, z); p.raise *= 1 - z; p.chin *= 1 - z; p.wave *= 1 - z; p.ear *= 1 - z; p.offer *= 1 - z; p.point *= 1 - z;
    p.talk *= 1 - z; p.smile = mix(p.smile, 0.2, z); p.brow = mix(p.brow, 0, z); p.tilt = mix(p.tilt, 0.16, z); p.sleep = z;
  }
  // Thở + nảy (B) + rũ vai (offline). Giảm chuyển động: đứng yên.
  const awake = 1 - z, slow = state === "offline" ? 0.5 : 1;
  const hopAbs = Math.abs(Math.sin(w * 3.2));
  const bounce = s.bounce * awake * live * (state === "idle" || state === "bullish" ? 1 : 0.35);
  p.hop = bounce * hopAbs;
  const land = bounce * (1 - hopAbs);
  const breathe = live * (z > 0 ? 0.03 * Math.sin(t * 1.2) : 0.015 * Math.sin(w * 1.8 * slow));
  p.sy = 1 + breathe - 0.08 * land - 0.03 * p.slump;
  p.sx = 1 - breathe * 0.5 + 0.06 * land;
  if (state === "speaking" && live) p.tilt += Math.sin(w * 1.3) * 0.05 * awake;
  p.tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, p.tilt + 0.06 * p.slump));
  return p;
}
