// DA3 — Đạo diễn: trạng thái máy + thời gian trong trạng thái + nghi thức phiên -> "shot" (máy quay, ánh sáng, tia sáng, bụi, hạt phim).
// Thuần TS, không DOM. K5: tăng / giảm (bullish / bearish) KHÔNG có ánh sáng riêng — không gợi ý mua / bán.
import type { GenieState } from "./types";
import type { Ritual } from "./rhythm";

export interface Light { rgb: [number, number, number]; key: number; rays: number }
export interface Shot {
  zoom: number; // 1 = khung chuẩn; > 1 = máy quay gần hơn
  panX: number; panY: number; // px, parallax theo con trỏ
  rays: number; // 0..1.5 cường độ tia sáng từ miệng thông phong
  flash: number; // 0..1 chớp sáng ở miệng thông phong (trở về)
  dust: number; // 0..1 độ hiện của bụi sáng
  grain: number; // 0..0.12 hạt phim
  light: Light;
}

/** Bảng ánh sáng theo nghi thức phiên (ý riêng số 3 của đặc tả 05). */
export const LIGHTS: Record<Ritual, Light> = Object.freeze({
  sleep: { rgb: [0.62, 0.72, 0.95], key: 0.55, rays: 0.15 }, // ánh trăng lạnh, ngày nghỉ
  dawn: { rgb: [1.0, 0.82, 0.5], key: 0.9, rays: 0.5 }, // bình minh trước giờ mở cửa
  ato: { rgb: [1.0, 0.78, 0.45], key: 1.1, rays: 0.7 },
  session: { rgb: [0.95, 0.85, 0.65], key: 1.0, rays: 0.35 },
  lunch: { rgb: [0.85, 0.75, 0.6], key: 0.6, rays: 0.15 }, // đèn vặn nhỏ
  atc: { rgb: [1.0, 0.7, 0.4], key: 1.2, rays: 0.8 }, // lửa bùng
  dusk: { rgb: [1.0, 0.66, 0.42], key: 0.75, rays: 0.3 }, // khói đọng
});
const OFFLINE: Light = { rgb: [0.7, 0.7, 0.7], key: 0.5, rays: 0 };

export const SUMMON_S = 2.5, RETURN_S = 1.5;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** Ease ra kiểu điện ảnh (gần cubic-bezier(.22,.8,.2,1) của --gn-ease-cine). */
export const easeCine = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const smooth = (a: number, b: number, x: number) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

export interface ShotInput { state: GenieState; age: number; t: number; ritual: Ritual; pointer: { x: number; y: number }; reduced: boolean }

export function shotOf({ state, age, t, ritual, pointer, reduced }: ShotInput): Shot {
  const light = state === "offline" ? OFFLINE : LIGHTS[ritual];
  const base: Shot = { zoom: 1, panX: 0, panY: 0, rays: light.rays, flash: 0, dust: 1, grain: 0.05, light };
  if (reduced) return { ...base, grain: 0, dust: state === "dormant" ? 0 : 0.6 }; // K4: khung tĩnh
  // Parallax 2 lớp: máy quay trôi nhẹ ngược con trỏ (bụi sáng trôi theo hướng ngược lại, ở lớp WebGL).
  const panX = -pointer.x * 6, panY = -pointer.y * 4;
  switch (state) {
    case "summoning": {
      const p = clamp01(age / SUMMON_S);
      return { ...base, zoom: 1.14 - 0.14 * easeCine(p), rays: light.rays + 0.8 * Math.sin(Math.PI * p), dust: smooth(0.4, 1, p), grain: 0.07 };
    }
    case "returning": {
      const p = clamp01(age / RETURN_S);
      return { ...base, zoom: 1 + 0.08 * easeCine(p), rays: light.rays * (1 - p), flash: smooth(0.7, 0.9, p) * (1 - smooth(0.9, 1, p)), dust: 1 - p, grain: 0.07 };
    }
    case "dormant": return { ...base, dust: 0, rays: 0 };
    case "thinking": return { ...base, zoom: 1.03 + 0.004 * Math.sin(t * 2.2), panX, panY, rays: light.rays * 0.6 };
    case "offline": return { ...base, grain: 0.1, dust: 0.4 };
    default: return { ...base, zoom: 1 + 0.004 * (0.5 + 0.5 * Math.sin(t * 0.8)), panX, panY }; // thở rất nhẹ
  }
}
