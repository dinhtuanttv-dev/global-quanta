// T-222 Đường bay Thần đèn (sau cờ FEATURE_GENIE_FLIGHT): bấm đèn -> Thần đèn bay ra, bảng kết từ hạt sáng; bấm lại -> cả hai tan và bị hút về đèn.
// Thuần TS, không DOM. Mọi thứ là hàm của tiến độ p (0 = trong đèn, 1 = bảng đã mở) nên ĐẢO CHIỀU GIỮA CHỪNG được: bấm liên tiếp chỉ đổi dấu dir,
// hình đi ngược lại từ đúng chỗ đang bay, không nhảy khung. Bộ vẽ (stage/flightFx.ts) và shader dùng cùng công thức particleAt ở đây.
export interface Pt { x: number; y: number }
export interface Rect { left: number; top: number; width: number; height: number }

/** hold: chờ ở đây khi khung bảng (chunk tải lười) chưa gắn xong. */
export const FLIGHT = Object.freeze({ openMs: 2000, closeMs: 1300, hold: 0.3, revealFrom: 0.3, revealTo: 0.94, dur: 0.42, fade: 0.1, extra: 0.65 });
export type FlightDir = 1 | -1;
export interface Flight { p: number; dir: FlightDir }

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (a: number, b: number, x: number) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const TAU = Math.PI * 2;

/** Một bước thời gian. ready=false (bảng chưa gắn) -> khi mở thì lơ lửng ở `hold`, không bao giờ kết một bảng chưa có. */
export function advance(f: Flight, dtMs: number, ready: boolean, F = FLIGHT): Flight {
  const step = Math.max(0, dtMs) / (f.dir === 1 ? F.openMs : F.closeMs);
  const cap = f.dir === 1 && !ready ? Math.max(f.p, F.hold) : 1;
  const p = Math.max(0, Math.min(cap, f.p + f.dir * step));
  return p === f.p ? f : { p, dir: f.dir };
}
/** Đã tới đích của chiều đang bay chưa. */
export const landed = (f: Flight) => (f.dir === 1 ? f.p >= 1 : f.p <= 0);

/** Tư thế toàn cảnh theo p. */
export interface Pose {
  /** Thần đèn: quãng đường đã đi từ miệng đèn tới chỗ đứng, độ hiện, cỡ, tay (0 = dang đón, 1 = khoanh), đuôi khói bắt đầu ở đâu trên đường bay. */
  travel: number; genie: number; size: number; arms: number; tailFrom: number;
  /** Bảng: tiến độ kết hạt, góc quạt đã hiện (0..1 vòng), nền tối, co về phía đèn. */
  reveal: number; sweep: number; dim: number; pull: number;
  /** Vòng xoáy nét cọ; ánh ở miệng đèn; burst = cú bật khi Thần đèn chui ra / bị hút vào. */
  vortex: number; lamp: number; burst: number;
}
export function poseOf(p: number, F = FLIGHT): Pose {
  const reveal = clamp01((p - F.revealFrom) / (F.revealTo - F.revealFrom));
  return {
    travel: smooth(0.03, 0.42, p), genie: smooth(0.02, 0.1, p) * (1 - smooth(0.78, 0.98, p)), size: mix(0.08, 1, smooth(0.04, 0.44, p)),
    arms: smooth(0.5, 0.74, p), tailFrom: smooth(0.6, 0.94, p),
    reveal, sweep: clamp01((reveal - F.dur) / (1 - F.dur - F.fade)), dim: smooth(0.08, 0.5, p), pull: 1 - smooth(0.45, 0.92, p),
    vortex: smooth(0.16, 0.42, p) * (1 - smooth(0.72, 0.97, p)), lamp: smooth(0, 0.06, p) * (1 - smooth(0.6, 0.97, p)), burst: smooth(0, 0.05, p) * (1 - smooth(0.08, 0.25, p)),
  };
}

/** Khung hình học của một chuyến bay: miệng đèn, tâm xoáy (tâm cảnh trong bảng), nửa cạnh bảng (xoáy dẹt theo dáng bảng), góc bắt đầu quét. */
export interface FlightGeom { lamp: Pt; center: Pt; half: Pt; from: number }

/** Góc theo chiều kim đồng hồ từ hướng 12 giờ — cùng quy ước với conic-gradient của CSS. */
export const clockAngle = (dx: number, dy: number) => { const a = Math.atan2(dx, -dy); return a < 0 ? a + TAU : a; };
/** Thứ tự kết của một điểm đích: 0 = đầu cánh quạt, 1 = cuối vòng. */
export function sweepOrder(g: FlightGeom, x: number, y: number): number {
  const a = clockAngle(x - g.center.x, y - g.center.y) - g.from;
  return (((a % TAU) + TAU) % TAU) / TAU;
}
/** Cánh quạt quét thuận kim đồng hồ, bắt đầu và khép vòng ở phía cây đèn. */
export function flightGeom(lamp: Pt, scene: Rect, panel: Rect): FlightGeom {
  const center = { x: scene.left + scene.width / 2, y: scene.top + scene.height / 2 };
  return { lamp, center, half: { x: Math.max(80, panel.width / 2), y: Math.max(80, panel.height / 2) }, from: (clockAngle(lamp.x - center.x, lamp.y - center.y) + 0.15) % TAU };
}

/** Vị trí hạt ở tiến độ kết R: rời miệng đèn, lượn xoáy dẹt quanh tâm bảng, đáp đúng đích. u = quãng riêng của hạt (0 trong đèn, 1 đã đáp). */
export function particleAt(g: FlightGeom, target: Pt, order: number, seed: number, R: number, F = FLIGHT): { x: number; y: number; u: number; a: number } {
  const delay = (1 - F.dur - F.fade) * order, u = clamp01((R - delay) / F.dur), e = u * u * (3 - 2 * u), s = Math.sin(Math.PI * u);
  const lx = (g.lamp.x - g.center.x) / g.half.x, ly = (g.lamp.y - g.center.y) / g.half.y, tx = (target.x - g.center.x) / g.half.x, ty = (target.y - g.center.y) / g.half.y;
  const aL = Math.atan2(ly, lx), rL = Math.hypot(lx, ly), rT = Math.hypot(tx, ty);
  let d = Math.atan2(ty, tx) - aL; d -= TAU * Math.floor(d / TAU); // luôn xoáy thuận kim đồng hồ
  if (seed > F.extra) d += TAU; // một phần hạt lượn thêm trọn một vòng cho xoáy dày
  const a = aL + d * u * (2 - u), r = mix(rL, rT, e) + s * (0.16 * Math.sin(seed * 40) + 0.06);
  const age = clamp01((R - delay - F.dur) / F.fade);
  return { x: g.center.x + Math.cos(a) * r * g.half.x, y: g.center.y + Math.sin(a) * r * g.half.y, u, a: smooth(0, 0.08, u) * (1 - age) * (0.55 + 0.45 * s) };
}

/** Đường bay của Thần đèn: bốc thẳng lên khỏi miệng đèn rồi lượn vào chỗ đứng. */
export function geniePath(from: Pt, to: Pt, k: number): Pt {
  const t = clamp01(k), dx = to.x - from.x, dy = to.y - from.y, lift = Math.max(90, Math.min(260, Math.hypot(dx, dy) * 0.45));
  const c1 = { x: from.x + dx * 0.02, y: from.y - lift }, c2 = { x: from.x + dx * 0.9 - Math.sign(dx || 1) * lift * 0.35, y: to.y + Math.max(40, lift * 0.55) };
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return { x: a * from.x + b * c1.x + c * c2.x + d * to.x, y: a * from.y + b * c1.y + c * c2.y + d * to.y };
}

/** Mặt nạ cánh quạt cho bảng (mép mềm). Trả null khi đã hiện đủ -> gỡ mặt nạ. */
export function sweepMask(g: FlightGeom, panel: Rect, sweep: number): string | null {
  if (sweep >= 1) return null;
  const deg = sweep * 384 - 24, x = (g.center.x - panel.left).toFixed(1), y = (g.center.y - panel.top).toFixed(1);
  return `conic-gradient(from ${((g.from * 180) / Math.PI).toFixed(1)}deg at ${x}px ${y}px, #000 ${Math.max(0, deg).toFixed(1)}deg, transparent ${Math.max(0, Math.min(360, deg + 24)).toFixed(1)}deg)`;
}

/** Màu khói trong bảng: hue của độ rộng thị trường, hoặc xám khi mất dữ liệu. Cả đường bay (Thần đèn, vòng xoáy, hạt) dùng chung một màu này. */
export interface Tint { hue: number; grey: boolean }
export type Rgb = [number, number, number];
/** Sắc đậm (chiều sâu), sắc chính, sắc sáng (điểm nhấn) của cùng một màu — rgb 0..1 cho shader. */
export interface Shades { deep: Rgb; main: Rgb; light: Rgb }
export function shadesOf({ hue, grey }: Tint): Shades {
  const rgb = (h: number, s: number, l: number): Rgb => {
    const k = (n: number) => (((n + h / 30) % 12) + 12) % 12, a = (grey ? 0 : s) * Math.min(l, 1 - l), f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return [f(0), f(8), f(4)];
  };
  return { deep: rgb(hue - 6, 1, 0.42), main: rgb(hue, 1, 0.56), light: rgb(hue + 4, 1, 0.74) };
}
export const cssRgb = (c: Rgb) => `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`;

/** Mức hiệu ứng. off: giảm chuyển động -> hiện / ẩn ngay như cũ. lite: ít hạt Canvas 2D, bảng chỉ mờ + co. full: hạt WebGL + quét cánh quạt. */
export type FlightTier = "off" | "lite" | "full";
export function flightTier(nav: { deviceMemory?: number; hardwareConcurrency?: number } | undefined, reduced: boolean): FlightTier {
  if (reduced) return "off";
  return (nav?.deviceMemory ?? 4) <= 2 || (nav?.hardwareConcurrency ?? 4) <= 2 ? "lite" : "full";
}
export const flightCount = (tier: FlightTier, width: number) => (tier === "full" ? (width < 768 ? 5000 : 11000) : tier === "lite" ? 260 : 0);
