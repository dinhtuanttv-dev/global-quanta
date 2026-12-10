// Khói dữ liệu: quy đổi MoodDoc -> tham số vẽ (thuần). Công thức hue trùng backend moodRules.hueOf (R12) để
// đèn nổi tô ngọn lửa từ topbar có sẵn (0 request thêm), sân khấu dùng /api/genie/mood.
import type { BreadthData } from "../../../hooks/useTopbar";
import type { MoodDoc } from "./types";

export const HUE = Object.freeze({ red: 12, brass: 42, green: 145, low: 0.3, mid: 0.5, high: 0.7 });
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export function hueOfBreadth(breadth: number | null | undefined): number {
  if (breadth == null || !Number.isFinite(breadth)) return HUE.brass;
  const b = clamp(breadth, HUE.low, HUE.high);
  return b <= HUE.mid ? HUE.red + ((b - HUE.low) / (HUE.mid - HUE.low)) * (HUE.brass - HUE.red) : HUE.brass + ((b - HUE.mid) / (HUE.high - HUE.mid)) * (HUE.green - HUE.brass);
}

/** Độ rộng trong phiên từ khối breadth của topbar: tăng / (tăng + giảm). */
export function breadthShare(b: BreadthData | null | undefined): number | null {
  if (!b || !(b.advances + b.declines > 0)) return null;
  return b.advances / (b.advances + b.declines);
}

export type Quality = "high" | "medium" | "low";
export const PARTICLES: Record<Quality, number> = { high: 2600, medium: 1400, low: 500 };

export interface SmokeParams { hue: number; sat: number; light: number; speed: number; count: number; swirl: number; grey: boolean }

/** Tham số vẽ: offline -> xám (R13c); ngoài giờ -> chậm 50%; mật độ nhân số hạt; độ xoáy nhân xoáy + tốc độ. */
export function smokeParams(m: Pick<MoodDoc, "hue" | "turbulence" | "density" | "motion" | "state"> | null, q: Quality, reduced = false): SmokeParams {
  const grey = !m || m.state === "offline";
  const turb = grey ? 0.6 : clamp(m!.turbulence, 0.5, 2), dens = grey ? 0.6 : clamp(m!.density, 0.4, 1.8);
  const motion = (grey ? 0.5 : m!.motion) * (reduced ? 0.2 : 1);
  return {
    hue: grey ? 0 : m!.hue, sat: grey ? 0 : 78, light: grey ? 62 : 60,
    speed: Math.round(motion * (0.6 + 0.4 * turb) * 1000) / 1000,
    count: Math.round(PARTICLES[q] * clamp(0.55 + 0.45 * dens, 0.5, 1.4)), swirl: Math.round(turb * 1000) / 1000, grey,
  };
}

/** Chọn mức chất lượng theo thiết bị; người dùng giảm hoạt ảnh -> thấp. */
export function pickQuality(nav: { deviceMemory?: number; hardwareConcurrency?: number } | undefined, reduced: boolean, width: number): Quality {
  if (reduced) return "low";
  const mem = nav?.deviceMemory ?? 4, cpu = nav?.hardwareConcurrency ?? 4;
  if (width < 768 || mem <= 2 || cpu <= 2) return "low";
  if (mem >= 8 && cpu >= 8) return "high";
  return "medium";
}

/** Hạ mức khi fps đo được thấp (đo 2 s đầu). */
export function downgrade(q: Quality, fps: number): Quality {
  if (fps >= 45) return q;
  return q === "high" ? "medium" : "low";
}
