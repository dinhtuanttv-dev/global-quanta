// Cycle3D v1.3 · hình học của bảng 3D và biểu đồ nến tuần đồng bộ (theo trang giao diện mẫu v1.3). Hàm thuần, không phụ thuộc React,
// để test được từng con số: mỗi điểm 3D là đúng ba con số đọc lại trên biểu đồ giá (tuần, % giá so MA30, độ dốc MA30).
// Chiếu trực giao (không phối cảnh) để khoảng cách trên trục không bị co giãn theo độ sâu; trục giữ biên độ thật, làm tròn lên nấc đẹp.
import type { CanonicalState } from "../../../lib/quant-core/phaseCore/canonical";
import { consensusTone, type ConsensusEvent, type ConsensusTone, type StructureSubPhase, type StructureWeek, type StructureZone, type SwingPivot, type TrajPoint, type WeekState } from "../../../lib/quant-core/cycle3d";

/** pha = giai đoạn 1–4 của lớp cấu trúc (lõi v1.2), phaCon = 11 pha con 1A–4C. Hai cách này chỉ có khi Gateway gửi `structure` (FEATURE_CYCLE3D_PHA). */
export type ColorBy = "pha" | "phaCon" | "cons" | "weinstein" | "cong0" | "wyckoff" | "timeCycle" | "q";
export type ViewMode = "3d" | "xy" | "yz";
/** Trục của hình 3D. gia: Y = % giá so MA30 tuần, Z = dốc MA30 (như main). chuky: Y = cấu trúc, Z = động lượng của lớp cấu trúc (v1.2, −1 đến 1). */
export type AxisMode = "gia" | "chuky";
/** Vùng trung tính của trục Chu kỳ (đặc tả v1.2: |Y| và |Z| < 0,15 thì giữ góc cũ). Giữ cùng số với params.neutral của lõi. */
export const CYCLE_NEUTRAL = 0.15;
/** Góc phần tư kiểu RRG của trục Chu kỳ (v1.2): 1 = Y<0, Z≥0; 2 = Y≥0, Z≥0; 3 = Y≥0, Z<0; 4 = Y<0, Z<0. */
export const QUAD_VI: Record<1 | 2 | 3 | 4, string> = { 1: "Cải thiện (cấu trúc yếu, động lượng lên)", 2: "Dẫn dắt (cấu trúc mạnh, động lượng lên)", 3: "Suy yếu (cấu trúc mạnh, động lượng xuống)", 4: "Tụt hậu (cấu trúc yếu, động lượng xuống)" };
/** Điểm của trục Chu kỳ: cùng tuần, cùng giá với quỹ đạo, chỉ thay Y, Z bằng hai trục của lớp cấu trúc. Tuần thiếu Y hoặc Z (chưa đủ lịch sử) giữ NaN: không vẽ, không đoán. */
export function cyclePoints(pts: readonly TrajPoint[], st: readonly ({ y: number | null; z: number | null } | undefined)[]): TrajPoint[] {
  return pts.map((p, j) => ({ ...p, y: st[j]?.y ?? NaN, z: st[j]?.z ?? NaN }));
}
export type StageTone = "GD0" | "GD1" | "GD2" | "GD3" | "GD4";
export type Tone = ConsensusTone | TrajPoint["q"] | StageTone | StructureSubPhase;

export const SUB_PHASES: readonly StructureSubPhase[] = ["1A", "1B", "1C", "2A", "2B", "2C", "3A", "3B", "4A", "4B", "4C"];
/** Tên giai đoạn và pha con (đặc tả v1.2, mục 4). Chỉ mô tả cấu trúc đã xảy ra, không phải tín hiệu. */
export const STAGE_VI: Record<StageTone, string> = { GD0: "Chưa đủ dữ liệu", GD1: "GĐ1 · Tích lũy (nền)", GD2: "GĐ2 · Tăng", GD3: "GĐ3 · Phân phối", GD4: "GĐ4 · Giảm" };
export const SUB_VI: Record<StructureSubPhase, string> = {
  "1A": "Dừng giảm", "1B": "Xây nền", "1C": "Kiểm định cuối", "2A": "Khởi đầu tăng", "2B": "Tăng trưởng thành", "2C": "Tăng muộn",
  "3A": "Đầu phân phối", "3B": "Cuối phân phối", "4A": "Khởi đầu giảm", "4B": "Giảm trưởng thành", "4C": "Kiệt sức",
};
/** Giai đoạn 1–4 (0 = khởi động, "D" = hủy niêm yết: không tô). */
export const hasStage = (s: StructureWeek | undefined): s is StructureWeek & { stage: 1 | 2 | 3 | 4 } => !!s && (s.stage === 1 || s.stage === 2 || s.stage === 3 || s.stage === 4);
export const stageTone = (s: StructureWeek | undefined): StageTone => (hasStage(s) ? (`GD${s.stage}` as StageTone) : "GD0");

export const VIEW_W = 640, VIEW_H = 460;

/** Màu trạng thái (trang mẫu v1.3). Lệch ngược đổi sang tím hồng để không lẫn với phân phối (vàng) như ở trang mẫu. */
export const TONE_COLOR: Record<Tone, string> = {
  TANG: "#8ce0cd", GIAM: "#e3a493", TICH_LUY: "#b8c4ff", PHAN_PHOI: "#fbbf24", KHONG_RO: "#5b656d", LECH: "#e879f9",
  TREN_LEN: "#34d399", TREN_XUONG: "#fbbf24", DUOI_LEN: "#60a5fa", DUOI_XUONG: "#f87171",
  // Giai đoạn cùng họ màu với trạng thái (tích lũy tím xanh, tăng xanh ngọc, phân phối vàng, giảm cam đỏ); pha con là ba sắc độ của màu giai đoạn.
  GD0: "#5b656d", GD1: "#b8c4ff", GD2: "#8ce0cd", GD3: "#fbbf24", GD4: "#e3a493",
  "1A": "#8e9cf0", "1B": "#b8c4ff", "1C": "#dde3ff", "2A": "#c2f2e7", "2B": "#8ce0cd", "2C": "#45b39a",
  "3A": "#fcd77a", "3B": "#e08e0b", "4A": "#f2c7ba", "4B": "#e3a493", "4C": "#bf6a52",
};
export const TONE_VI: Record<Tone, string> = {
  TANG: "Tăng", GIAM: "Giảm", TICH_LUY: "Tích lũy", PHAN_PHOI: "Phân phối", KHONG_RO: "Chưa rõ", LECH: "Lệch ngược",
  TREN_LEN: "Giá trên MA30, MA30 đi lên", TREN_XUONG: "Giá trên MA30, MA30 đi xuống", DUOI_LEN: "Giá dưới MA30, MA30 đi lên", DUOI_XUONG: "Giá dưới MA30, MA30 đi xuống",
  ...STAGE_VI, ...(Object.fromEntries(SUB_PHASES.map((k) => [k, `${k} · ${SUB_VI[k]}`])) as Record<StructureSubPhase, string>),
};
export const COLOR_BY_VI: Record<ColorBy, string> = { pha: "Giai đoạn", phaCon: "Pha con", cons: "Đồng thuận", weinstein: "Weinstein", cong0: "Cổng 0", wyckoff: "Wyckoff", timeCycle: "Chu kỳ", q: "Vị trí giá" };

/** Chú giải theo cách tô màu đang chọn. */
export function legendOf(by: ColorBy): { tone: Tone; name: string }[] {
  if (by === "pha") return (["GD1", "GD2", "GD3", "GD4", "GD0"] as const).map((t) => ({ tone: t, name: STAGE_VI[t] }));
  if (by === "phaCon") return [...SUB_PHASES.map((t) => ({ tone: t as Tone, name: TONE_VI[t] })), { tone: "GD0", name: "Không khớp pha con / chưa đủ dữ liệu" }];
  if (by === "q") return (["TREN_LEN", "TREN_XUONG", "DUOI_LEN", "DUOI_XUONG"] as const).map((t) => ({ tone: t, name: TONE_VI[t] }));
  if (by === "cons") return [
    { tone: "TANG", name: "Đồng thuận tăng" }, { tone: "GIAM", name: "Đồng thuận giảm" }, { tone: "TICH_LUY", name: "Đồng thuận tích lũy" },
    { tone: "PHAN_PHOI", name: "Đồng thuận phân phối" }, { tone: "LECH", name: "Lệch ngược" }, { tone: "KHONG_RO", name: "Chưa đồng thuận" }];
  return (["TANG", "GIAM", "TICH_LUY", "PHAN_PHOI", "KHONG_RO"] as const).map((t) => ({ tone: t, name: TONE_VI[t] }));
}

/** Trạng thái để tô màu tuần j. Thiếu lịch sử của tuần đó thì là Chưa rõ (không đoán). s: tuần cùng ngày của lớp cấu trúc (nếu có).
 *  Pha con: tuần không khớp pha con nào (giai đoạn theo Weinstein lõi) tô màu giai đoạn để vẫn đọc được giai đoạn. */
export function toneAt(p: TrajPoint, w: WeekState | undefined, by: ColorBy, s?: StructureWeek): Tone {
  if (by === "q") return p.q;
  if (by === "pha") return stageTone(s);
  if (by === "phaCon") return hasStage(s) && s.sub ? s.sub : stageTone(s);
  if (by === "cons") return consensusTone(w);
  return (w?.votes?.[by] as CanonicalState | undefined) ?? "KHONG_RO";
}

export const f1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
export const fmtVi = (v: number, d: number) => v.toFixed(d).replace(".", ",").replace("-", "−");
export const sgnVi = (v: number, d: number) => `${v > 0 ? "+" : ""}${fmtVi(v, d)}`;
export const fmtPrice = (v: number | undefined) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: v >= 1000 ? 0 : 2 }));
export const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
export const my = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(2, 4)}`;

/** Biên trục: Y làm tròn lên bội 10% (tối thiểu ±10%), Z làm tròn lên bội 0,5 %/tuần (tối thiểu ±0,5). Không ép về −1..1. */
export function axisRange(pts: readonly TrajPoint[]): { R: number; RZ: number } {
  const ym = Math.max(0, ...pts.map((p) => Math.abs(p.y)).filter(Number.isFinite)), zm = Math.max(0, ...pts.map((p) => Math.abs(p.z)).filter(Number.isFinite));
  return { R: Math.max(10, Math.ceil(ym / 10) * 10), RZ: Math.max(0.5, Math.ceil(zm * 2) / 2) };
}

/** Góc nhìn: 3D dùng góc xoay của người dùng; hai mặt cắt cố định. yz đặt Z sang phải (az = −90°). */
export function viewAngles(view: ViewMode, az: number, el: number): { az: number; el: number } {
  return view === "3d" ? { az, el } : view === "xy" ? { az: 0, el: 0 } : { az: -90, el: 0 };
}

export function projector(az: number, el: number, scale: number) {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, CX = 326, CY = 225;
  return (x: number, y: number, z: number): [number, number] => {
    const rx = x * Math.cos(a) - z * Math.sin(a), rz = x * Math.sin(a) + z * Math.cos(a);
    return [CX + rx * scale, CY - (y * Math.cos(e) + rz * Math.sin(e)) * scale];
  };
}

type Seg = { x1: number; y1: number; x2: number; y2: number };
export interface Geo3 {
  plane: string; planeLabel: [number, number] | null; edges: Seg[];
  ticks: { x: number; y: number; t: string; anchor: "start" | "middle" | "end" }[];
  axes: { x: number; y: number; t: string; anchor: "start" | "middle" | "end" }[];
  shadow: string; segs: (Seg & { c: string })[]; pts: [number, number][];
  marks: { d: string; fill: string; stroke: string }[]; drops: Seg[]; sel: [number, number] | null;
  /** Đường viền vùng trung tính (chỉ ở trục Chu kỳ). ok[j]: tuần j có đủ Y, Z để vẽ. */
  neutral: Seg[]; ok: boolean[];
}

const tri = (x: number, y: number, up: boolean, r: number) => up
  ? `M${f1(x)},${f1(y - r)}L${f1(x + r)},${f1(y + r * 0.8)}L${f1(x - r)},${f1(y + r * 0.8)}Z`
  : `M${f1(x)},${f1(y + r)}L${f1(x + r)},${f1(y - r * 0.8)}L${f1(x - r)},${f1(y - r * 0.8)}Z`;
const dia = (x: number, y: number, r: number) => `M${f1(x)},${f1(y - r)}L${f1(x + r)},${f1(y)}L${f1(x)},${f1(y + r)}L${f1(x - r)},${f1(y)}Z`;
export const EVENT_COLOR = { TANG: "#8ce0cd", GIAM: "#e3a493" } as const;

/** Năm nhãn tháng trên trục thời gian (đầu, ¼, ½, ¾, cuối). */
export const xTickIdx = (n: number) => (n <= 0 ? [] : n === 1 ? [0] : [...new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (n - 1))))]);

/** Từ hệ số phóng chữ này trở lên (khung hẹp, chữ bị phóng để không dưới ~9,5 px) thì rút gọn nhãn trục: ít vạch hơn, tên trục ngắn hơn. */
export const COMPACT_TEXT_SCALE = 1.3;

/** textScale: cỡ chữ thật / cỡ chữ gốc (1 = khung rộng). Mặc định 1 cho kết quả y hệt trước đây. */
export function geometry3d(pts: readonly TrajPoint[], tones: readonly Tone[], o: { view: ViewMode; az: number; el: number; sel: number; pivots: readonly SwingPivot[]; events: readonly ConsensusEvent[]; textScale?: number; axis?: AxisMode }): Geo3 {
  const t = Math.max(1, o.textScale ?? 1), compact = t >= COMPACT_TEXT_SCALE;
  const cyc = o.axis === "chuky";
  // Trục Chu kỳ: biên cố định −1 đến 1 (hai trục của lõi v1.2 đã chuẩn hóa), không co theo dữ liệu, để so được giữa các mã.
  const n = pts.length, { R, RZ } = cyc ? { R: 1, RZ: 1 } : axisRange(pts), H = 0.5;
  const ok = pts.map((p) => Number.isFinite(p.y) && Number.isFinite(p.z));
  const yLab = (v: number) => (cyc ? sgnVi(v, 1) : `${sgnVi(v, 0)}%`);
  const { az, el } = viewAngles(o.view, o.az, o.el);
  const P = projector(az, el, o.view === "3d" ? 270 : 380);
  const wx = (j: number) => (n > 1 ? j / (n - 1) - 0.5 : 0), wy = (v: number) => v / (2 * R), wz = (v: number) => v / (2 * RZ);
  const seg = (a: [number, number], b: [number, number]): Seg => ({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
  const cs = [-H, H], edges: Seg[] = [];
  cs.forEach((y) => cs.forEach((z) => edges.push(seg(P(-H, y, z), P(H, y, z)))));
  cs.forEach((x) => cs.forEach((z) => edges.push(seg(P(x, -H, z), P(x, H, z)))));
  cs.forEach((x) => cs.forEach((y) => edges.push(seg(P(x, y, -H), P(x, y, H)))));
  const pp = pts.map((p, j) => P(wx(j), wy(p.y), wz(p.z)));
  const plane = o.view === "xy" ? "" : [P(-H, 0, -H), P(H, 0, -H), P(H, 0, H), P(-H, 0, H)].map((p) => `${f1(p[0])},${f1(p[1])}`).join(" ");
  // Nhãn mặt giá = MA30 đặt ở góc mặt phẳng xa nhất bên phải màn hình, ngoài vùng quỹ đạo.
  const pl = [P(-H, 0, -H), P(H, 0, -H), P(H, 0, H), P(-H, 0, H)].reduce((a, b) => (b[0] > a[0] ? b : a));
  const ticks: Geo3["ticks"] = [];
  const tk = (p: [number, number], t: string, anchor: "start" | "middle" | "end", dx: number, dy: number) => ticks.push({ x: p[0] + dx, y: p[1] + dy, t, anchor });
  const zc = P(H, -H, H); // góc chung trục X và Z: bỏ vạch tháng quá gần góc này để không đè vạch Z
  const xIdx = compact ? [...new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (n - 1))))].filter((j) => n > 0 && j >= 0) : xTickIdx(n);
  if (!compact && o.view !== "yz") xIdx.forEach((j) => { const q = P(wx(j), -H, H); if (o.view !== "3d" || Math.hypot(q[0] - zc[0], q[1] - zc[1]) > 34) tk(q, my(pts[j].date), "middle", 0, 16); });
  (compact ? [-R, 0, R] : [-R, -R / 2, 0, R / 2, R]).forEach((v) => tk(P(-H, wy(v), H), yLab(v), "end", -6 * t, 4 * t));
  // Vạch Z đặt bên phải cạnh (không đặt dưới) để không đè nhãn tuần cuối ở góc chung (H, −H, H).
  if (o.view !== "xy") (compact ? [-RZ, RZ] : [-RZ, 0, RZ]).forEach((v) => tk(P(H, -H, wz(v)), sgnVi(v, 1), "start", 10 * t, (o.view === "yz" ? 16 : 4) * t));
  // Khung hẹp (chữ bị phóng): đặt vạch tháng SAU vạch Y/Z và bỏ vạch nào có hộp chữ chạm nhãn đã đặt (đo theo cỡ chữ thật), thay vì
  // bán kính cố định quanh góc: giữ được nhiều mốc thời gian nhất mà không đè nhau.
  if (compact && o.view !== "yz") {
    const fs = 11 * t, pad = 3 * t;
    const bx = (x: number, y: number, s: string, a: "start" | "middle" | "end") => { const w = s.length * 0.6 * fs, x0 = a === "end" ? x - w : a === "middle" ? x - w / 2 : x; return [x0 - pad, y - 0.8 * fs - pad, x0 + w + pad, y + 0.2 * fs + pad]; };
    const hit = (a: number[], b: number[]) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const placed = ticks.map((k) => bx(k.x, k.y, k.t, k.anchor));
    for (const j of xIdx) {
      const q = P(wx(j), -H, H), s = my(pts[j].date), b = bx(q[0], q[1] + 16 * t, s, "middle");
      if (placed.some((p) => hit(p, b))) continue;
      placed.push(b); tk(q, s, "middle", 0, 16 * t);
    }
  }
  const axes: Geo3["axes"] = [];
  if (o.view !== "yz") { const p = P(0, -H, H); axes.push({ x: p[0], y: p[1] + 46 * t, t: compact ? "X · tuần" : "X · thời gian (tuần)", anchor: "middle" }); }
  { const p = P(-H, H, H); axes.push({ x: p[0] - 6, y: p[1] - 10 * t, t: cyc ? (compact ? "Y · cấu trúc" : "Y · cấu trúc (−1 đến 1)") : compact ? "Y · % so MA30" : "Y · % giá so MA30", anchor: p[0] > 420 ? "end" : "start" }); }
  if (o.view !== "xy") { const p = P(H, -H, 0); axes.push({ x: p[0], y: p[1] + 30 * t, t: cyc ? (compact ? "Z · động lượng" : "Z · động lượng (−1 đến 1)") : compact ? "Z · dốc MA30" : "Z · dốc MA30 (%/tuần)", anchor: "middle" }); }
  // Tuần thiếu Y hoặc Z: ngắt bóng, bỏ đoạn nối, dấu và vòng chọn (không đoán vị trí).
  const shadow = o.view === "3d" ? pts.map((p, j) => { if (!ok[j]) return ""; const q = P(wx(j), wy(p.y), -H); return `${j && ok[j - 1] ? "L" : "M"}${f1(q[0])},${f1(q[1])}`; }).filter(Boolean).join(" ") : "";
  const segs = pp.slice(1).flatMap((b, j) => (ok[j] && ok[j + 1] ? [{ ...seg(pp[j], b), c: TONE_COLOR[tones[j + 1]] ?? TONE_COLOR.KHONG_RO }] : []));
  const marks: Geo3["marks"] = [];
  for (const pv of o.pivots) { const q = pp[pv.i]; if (q && ok[pv.i]) marks.push({ d: tri(q[0], q[1] + (pv.t === "H" ? -9 : 9), pv.t === "H", 4.5), fill: "none", stroke: "#f2f5f7" }); }
  for (const ev of o.events) { const q = pp[ev.i]; if (q && ok[ev.i]) marks.push({ d: dia(q[0], q[1], 5), fill: EVENT_COLOR[ev.t], stroke: "#070b0e" }); }
  const s = n ? Math.max(0, Math.min(n - 1, o.sel)) : -1, sp = s >= 0 && ok[s] ? pp[s] : null;
  const drops = o.view === "3d" && sp ? [P(wx(s), -H, wz(pts[s].z)), P(wx(s), wy(pts[s].y), -H)].map((q) => seg(sp, q)) : [];
  // Vùng trung tính |Y|, |Z| < 0,15: hình vuông ở mặt tuần mới nhất (x = H; mặt cắt Y–Z thấy trọn), thêm hai vạch Y = ±0,15 trên vách sau.
  const neutral: Seg[] = [];
  if (cyc) {
    const a = CYCLE_NEUTRAL;
    if (o.view !== "xy") { const c = [P(H, wy(-a), wz(-a)), P(H, wy(a), wz(-a)), P(H, wy(a), wz(a)), P(H, wy(-a), wz(a))]; c.forEach((q, i) => neutral.push(seg(q, c[(i + 1) % 4]))); }
    if (o.view !== "yz") [-a, a].forEach((v) => neutral.push(seg(P(-H, wy(v), o.view === "xy" ? 0 : -H), P(H, wy(v), o.view === "xy" ? 0 : -H))));
  }
  return { plane, planeLabel: plane ? [Math.min(pl[0] + 6, VIEW_W - 70), pl[1] - 6] : null, edges, ticks, axes, shadow, segs, pts: pp, marks, drops, sel: sp, neutral, ok };
}

/** Vùng củng cố của lõi v1.2 (đặc tả 5): A tích lũy, R tái tích lũy (nền trong xu hướng tăng), T phân phối, F cờ giảm. */
export const ZONE_VI: Record<StructureZone["type"], string> = { A: "Vùng tích lũy", R: "Vùng tái tích lũy", T: "Vùng phân phối", F: "Cờ giảm" };
export const ZONE_COLOR: Record<StructureZone["type"], string> = { A: "#b8c4ff", R: "#8ce0cd", T: "#fbbf24", F: "#e3a493" };
export type WyckoffKind = "SC" | "Spring" | "SOS" | "UTAD";
export const WYCKOFF_VI: Record<WyckoffKind, string> = {
  SC: "Cao trào bán: tuần nhận ra dừng giảm (1A), đã có phiên khối lượng gấp 3 lần ở đáy mới trong 4 tuần",
  Spring: "Spring: râu nến thủng đáy vùng nền rồi tuần vẫn đóng trong vùng",
  SOS: "Dấu hiệu sức mạnh: tuần đóng cửa phá lên khỏi vùng nền",
  UTAD: "Upthrust: râu nến vượt đỉnh vùng phân phối rồi tuần vẫn đóng trong vùng",
};
export interface WyckoffEvent { i: number; kind: WyckoffKind; zoneId?: string }

/** Ngày tuần → chỉ số trên quỹ đạo: tuần đầu ≥ ngày (from) hoặc tuần cuối ≤ ngày (to). -1 nếu ngoài cửa sổ. */
const idxFrom = (pts: readonly TrajPoint[], d: string) => pts.findIndex((p) => p.date >= d);
const idxTo = (pts: readonly TrajPoint[], d: string) => { for (let j = pts.length - 1; j >= 0; j--) if (pts[j].date <= d) return j; return -1; };
const near = (a: number, b: number) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 1e-4);

/** Vùng củng cố chạm cửa sổ quỹ đạo: chỉ số tuần đầu, cuối (vùng còn mở kéo tới tuần cuối). */
export function zoneSpans(pts: readonly TrajPoint[], zones: readonly StructureZone[]): { z: StructureZone; i0: number; i1: number }[] {
  if (!pts.length) return [];
  const out: { z: StructureZone; i0: number; i1: number }[] = [];
  for (const z of zones) {
    const i0 = Math.max(0, idxFrom(pts, z.startDate) < 0 ? pts.length : idxFrom(pts, z.startDate));
    const i1 = z.status === "open" ? pts.length - 1 : idxTo(pts, z.exitDate ?? z.endDate);
    if (i0 < pts.length && i1 >= i0) out.push({ z, i0, i1 });
  }
  return out;
}

/** Nhãn sự kiện kiểu Wyckoff suy từ lớp cấu trúc, chỉ dùng điều đã biết tại tuần đó (không vẽ lại):
 *  SC = tuần đầu của pha con 1A sau giai đoạn 4; Spring / UTAD = tuần có giá thấp / cao đúng bằng đáy spring / đỉnh upthrust của vùng
 *  (A, R / T) và nằm trong vùng; SOS = tuần vùng A, R phá lên. Mô tả, chưa kiểm định. */
export function wyckoffEvents(pts: readonly TrajPoint[], st: readonly (StructureWeek | undefined)[], zones: readonly StructureZone[]): WyckoffEvent[] {
  const out: WyckoffEvent[] = [];
  for (let j = 1; j < pts.length; j++) { const a = st[j - 1], b = st[j]; if (b?.sub === "1A" && a && a.sub !== "1A" && a.stage === 4) out.push({ i: j, kind: "SC" }); }
  for (const { z, i0, i1 } of zoneSpans(pts, zones)) {
    const last = z.exitDate ? Math.min(i1, idxTo(pts, z.exitDate)) : i1;
    if ((z.type === "A" || z.type === "R") && z.springLow != null) { const j = pts.findIndex((p, k) => k >= i0 && k <= last && near(p.low as number, z.springLow as number)); if (j >= 0) out.push({ i: j, kind: "Spring", zoneId: z.id }); }
    if (z.type === "T" && z.upthrustHigh != null) { const j = pts.findIndex((p, k) => k >= i0 && k <= last && near(p.high as number, z.upthrustHigh as number)); if (j >= 0) out.push({ i: j, kind: "UTAD", zoneId: z.id }); }
    if ((z.type === "A" || z.type === "R") && z.status === "broke_up" && z.exitDate) { const j = idxTo(pts, z.exitDate); if (j >= 0 && pts[j].date === z.exitDate) out.push({ i: j, kind: "SOS", zoneId: z.id }); }
  }
  return out.sort((a, b) => a.i - b.i);
}

/** Các đoạn liên tiếp cùng giai đoạn (để ghi nhãn trên dải giai đoạn). */
export function stageRuns(st: readonly (StructureWeek | undefined)[]): { i0: number; i1: number; tone: StageTone }[] {
  const out: { i0: number; i1: number; tone: StageTone }[] = [];
  st.forEach((w, j) => { const t = stageTone(w), r = out[out.length - 1]; if (r && r.tone === t && r.i1 === j - 1) r.i1 = j; else out.push({ i0: j, i1: j, tone: t }); });
  return out;
}

export interface Geo2 {
  /** Lớp cấu trúc (chỉ khi có): dải giai đoạn cố định, nhãn đoạn giai đoạn, hộp vùng củng cố, nhãn sự kiện Wyckoff. */
  stageBand: { x: number; w: number; c: string }[]; stageLabels: { x: number; t: string }[];
  zones: { x: number; y: number; w: number; h: number; c: string; t: string; pivotY: number | null; open: boolean }[];
  wyckoff: { x: number; y: number; t: WyckoffKind; above: boolean }[];
  hasOhlc: boolean;
  grid: { y: number; t: string }[]; pctGrid: { y: number; t: string }[]; zeroY: number;
  band: { x: number; w: number; c: string }[];
  candles: { x: number; yh: number; yl: number; bx: number; by: number; bw: number; bh: number; c: string; fill: string }[];
  close: string; ma: string; pct: string; xlab: { x: number; t: string }[];
  marks: { d: string; fill: string; stroke: string }[]; hits: { x: number; w: number }[];
  selX: number | null; selY: number | null; selPY: number | null;
}

/** Biểu đồ giá tuần: nến (nếu có OHLC, không thì đường giá đóng cửa), MA30, dải màu trạng thái, ô dưới là % so MA30 (trục Y của hình 3D). */
export function geometry2d(pts: readonly TrajPoint[], tones: readonly Tone[], o: { sel: number; pivots: readonly SwingPivot[]; events: readonly ConsensusEvent[]; st?: readonly (StructureWeek | undefined)[]; zones?: readonly StructureZone[]; wyckoff?: readonly WyckoffEvent[] }): Geo2 {
  const n = pts.length, { R } = axisRange(pts);
  const hasOhlc = n > 0 && pts.every((p) => Number.isFinite(p.open) && Number.isFinite(p.high) && Number.isFinite(p.low));
  const X0 = 40, X1 = 590, step = n ? (X1 - X0) / n : 0, bw = Math.max(1.6, step * 0.62);
  const cx = (j: number) => X0 + step * (j + 0.5);
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) { lo = Math.min(lo, hasOhlc ? (p.low as number) : p.close, p.ma30); hi = Math.max(hi, hasOhlc ? (p.high as number) : p.close, p.ma30); }
  if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
  if (hi - lo < 1e-9) { hi = lo + 1; }
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  const PY0 = 24, PY1 = 262, QY0 = 326, QY1 = 420;
  const py = (v: number) => PY1 - ((v - lo) / (hi - lo)) * (PY1 - PY0);
  const qy = (v: number) => (QY0 + QY1) / 2 - (v / (2 * R)) * (QY1 - QY0);
  const grid = [0, 1, 2, 3, 4].map((k) => { const v = lo + ((hi - lo) * (k + 0.5)) / 5; return { y: py(v), t: fmtPrice(v) }; });
  const candles = hasOhlc ? pts.map((p, j) => {
    const up = p.close >= (p.open as number), c = up ? "#8ce0cd" : "#e3a493";
    const t = py(Math.max(p.open as number, p.close)), b = py(Math.min(p.open as number, p.close));
    return { x: cx(j), yh: py(p.high as number), yl: py(p.low as number), bx: cx(j) - bw / 2, by: t, bw, bh: Math.max(0.8, b - t), c, fill: up ? "rgba(140,224,205,0.25)" : "#e3a493" };
  }) : [];
  const path = (f: (p: TrajPoint) => number, ys: (v: number) => number) => pts.map((p, j) => `${j ? "L" : "M"}${f1(cx(j))},${f1(ys(f(p)))}`).join(" ");
  const marks: Geo2["marks"] = [];
  for (const pv of o.pivots) marks.push({ d: pv.t === "H" ? tri(cx(pv.i), py(pv.v) - 8, true, 4) : tri(cx(pv.i), py(pv.v) + 8, false, 4), fill: "none", stroke: "#f2f5f7" });
  for (const ev of o.events) { const p = pts[ev.i]; if (!p) continue; const lowY = py(hasOhlc ? (p.low as number) : p.close), highY = py(hasOhlc ? (p.high as number) : p.close);
    marks.push({ d: ev.t === "TANG" ? dia(cx(ev.i), lowY + 17, 5) : dia(cx(ev.i), highY - 17, 5), fill: EVENT_COLOR[ev.t], stroke: "#070b0e" }); }
  const s = n ? Math.max(0, Math.min(n - 1, o.sel)) : -1;
  const st = o.st ?? [], hasSt = st.some(hasStage);
  const clampY = (v: number) => Math.max(PY0, Math.min(PY1, v));
  const zones: Geo2["zones"] = hasSt ? zoneSpans(pts, o.zones ?? []).map(({ z, i0, i1 }) => {
    const yt = clampY(py(z.top)), yb = clampY(py(z.bottom));
    return { x: X0 + step * i0, y: yt, w: step * (i1 - i0 + 1), h: Math.max(1, yb - yt), c: ZONE_COLOR[z.type], t: ZONE_VI[z.type],
      pivotY: z.type === "R" && Number.isFinite(z.pivot) && z.pivot !== z.top ? clampY(py(z.pivot)) : null, open: z.status === "open" };
  }) : [];
  const wyckoff: Geo2["wyckoff"] = hasSt ? (o.wyckoff ?? []).filter((e) => pts[e.i]).map((e) => {
    const p = pts[e.i], above = e.kind === "UTAD" || e.kind === "SOS";
    const yv = above ? py(hasOhlc ? (p.high as number) : p.close) - 28 : py(hasOhlc ? (p.low as number) : p.close) + 32;
    return { x: cx(e.i), y: Math.max(PY0 + 8, Math.min(PY1 + 12, yv)), t: e.kind, above };
  }) : [];
  return {
    stageBand: hasSt ? st.map((w, j) => ({ x: X0 + step * j, w: step + 0.3, c: TONE_COLOR[stageTone(w)] })) : [],
    stageLabels: hasSt ? stageRuns(st).filter((r) => r.tone !== "GD0" && r.i1 - r.i0 + 1 >= Math.max(4, Math.ceil(n / 14))).map((r) => ({ x: X0 + step * r.i0 + 2, t: r.tone.replace("GD", "GĐ") })) : [],
    zones, wyckoff,
    hasOhlc, grid, pctGrid: [R, 0, -R].map((v) => ({ y: qy(v), t: `${sgnVi(v, 0)}%` })), zeroY: qy(0),
    band: pts.map((_, j) => ({ x: X0 + step * j, w: step + 0.3, c: TONE_COLOR[tones[j]] ?? TONE_COLOR.KHONG_RO })),
    candles, close: hasOhlc ? "" : path((p) => p.close, py), ma: path((p) => p.ma30, py), pct: path((p) => p.y, qy),
    xlab: xTickIdx(n).map((j) => ({ x: cx(j), t: my(pts[j].date) })), marks,
    hits: pts.map((_, j) => ({ x: X0 + step * j, w: step })),
    selX: s >= 0 ? cx(s) : null, selY: s >= 0 ? py(pts[s].close) : null, selPY: s >= 0 ? qy(pts[s].y) : null,
  };
}

/** Kiểm tra khớp giá hiện trên giao diện (trang mẫu, mục "Kiểm tra khớp giá"): số điểm = số nến, Y tính lại từ giá đóng cửa và MA30, trục giữ biên độ thật. */
export function priceChecks(pts: readonly TrajPoint[]): { name: string; val: string; ok: boolean }[] {
  const { R, RZ } = axisRange(pts);
  const yErr = pts.reduce((m, p) => Math.max(m, Math.abs((p.close / p.ma30 - 1) * 100 - p.y)), 0);
  const candles = pts.filter((p) => Number.isFinite(p.high) && Number.isFinite(p.low)).length;
  return [
    { name: "Số điểm 3D bằng số nến tuần", val: `${pts.length} / ${candles || pts.length}`, ok: !candles || candles === pts.length },
    { name: "Y tính lại từ giá đóng cửa và MA30, sai lệch lớn nhất", val: `${fmtVi(yErr, 4)} điểm %`, ok: yErr < 0.01 },
    { name: "Trục giữ biên độ thật, không ép về −1 đến 1", val: `Y ±${R}% · Z ±${fmtVi(RZ, 1)}%/tuần`, ok: true },
  ];
}

/** Số tuần có trạng thái rõ (khác Chưa rõ) theo từng cách tô màu. Đồng thuận thường hiếm vì Wyckoff và chu kỳ thời gian hay "không rõ" ở khung tuần. */
export function toneCoverage(pts: readonly TrajPoint[], weeks: readonly (WeekState | undefined)[], modes: readonly ColorBy[], st: readonly (StructureWeek | undefined)[] = []): Record<ColorBy, number> {
  const out = {} as Record<ColorBy, number>;
  // Giai đoạn: số tuần đã có giai đoạn 1–4. Pha con: số tuần khớp một pha con (đủ điều kiện), không tính tuần chỉ có giai đoạn.
  for (const m of modes) out[m] = pts.reduce((c, p, j) => {
    if (m === "pha") return c + (hasStage(st[j]) ? 1 : 0);
    if (m === "phaCon") return c + (hasStage(st[j]) && st[j]!.sub ? 1 : 0);
    return c + (toneAt(p, weeks[j], m) === "KHONG_RO" ? 0 : 1);
  }, 0);
  return out;
}

/** Cách tô mặc định: Giai đoạn khi có lớp cấu trúc; nếu không thì Đồng thuận nếu ít nhất 15% số tuần có đồng thuận hoặc lệch ngược; nếu không thì Weinstein (trường phái có trạng thái rõ nhiều tuần nhất
 *  trong bốn trường phái bỏ phiếu), để hình không xám toàn bộ. Không có lịch sử thì Vị trí giá. */
export function defaultColorBy(n: number, cov: Partial<Record<ColorBy, number>>, hasHistory: boolean, hasStructure = false): ColorBy {
  // Có lớp cấu trúc: mặc định tô theo giai đoạn (ý tưởng gốc: vẽ cấu trúc, giai đoạn của từng mã); đồng thuận là lớp phụ.
  if (hasStructure && n && (cov.pha ?? 0) > 0) return "pha";
  if (!hasHistory || !n) return "q";
  if ((cov.cons ?? 0) >= 0.15 * n) return "cons";
  const best = (["weinstein", "cong0", "wyckoff", "timeCycle"] as const).reduce((a, b) => ((cov[b] ?? 0) > (cov[a] ?? 0) ? b : a), "weinstein" as ColorBy);
  return (cov[best] ?? 0) > 0 ? best : "q";
}
