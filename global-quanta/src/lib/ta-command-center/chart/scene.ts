// Mô hình lớp phủ biểu đồ (TA_VNINDEX_UPGRADE_SPEC §2.1.1) — toạ độ MIỀN (ngày, giá), không phải pixel.
// OverlayPrimitive (canvas, LWC v5) đổi sang pixel mỗi khung hình -> tự theo zoom/pan, bị cắt đúng trong vùng giá.
// Thuần TS, không phụ thuộc DOM: dựng + kiểm thử được độc lập.

export const GQ_COLORS = {
  bull: "#00F5A0",     // Neon Mint — dòng tiền mua / Bullish (anh duyệt 03/10/2026)
  bear: "#FF0055",     // Crimson Neon — phân phối / Bearish
  uv: "#A855F7",       // Ultraviolet — Wyckoff, Absorption, Sweep, hệ thống
  amber: "#FFB020",    // Amber — POC/OTE, sự kiện quyền, vùng giá đặc biệt
  cyan: "#22D3EE",     // thông tin trung tính
  text2: "#8A93A8",
} as const;

export const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

export interface ScenePoint { t: string; price: number }
/** Thẻ nền đặc có mũi chỉ vào điểm neo (tuỳ chọn; không có -> chữ trên nền tối như cũ). `color` của nhãn là màu chữ. */
export interface LabelTag { fill: string; tip: "left" | "up" }
export interface SceneLabel { text: string; color: string; priority: number; tag?: LabelTag }

export type SceneItem =
  | { kind: "zone"; t1: string; t2: string | null; top: number; bottom: number; fill: string; stroke?: string; dash?: number[]; label?: SceneLabel }
  // band = dải dọc toàn chiều cao; `strip` (T-238, tuỳ chọn): chỉ một vạch cao chừng này px ở đáy khung giá, nhãn nằm ngay trên vạch.
  | { kind: "band"; t1: string; t2: string; fill: string; stroke?: string; dash?: number[]; strip?: number; /** Chân nhãn cách đáy khung ngần này px (không có = nhãn ở mép trên như cũ). */ labelBottom?: number; label?: SceneLabel }
  | { kind: "hline"; t1: string; t2: string | null; price: number; color: string; dash?: number[]; width?: number; label?: SceneLabel; /** Nhãn giữa phần đường đang thấy; không có -> ở đầu đường. */ labelAlign?: "center" }
  | { kind: "vline"; t: string; color: string; dash?: number[]; label?: SceneLabel; labelPrice?: number } // nhãn neo vào giá (VD sự kiện Wyckoff)
  | { kind: "segment"; a: ScenePoint; b: ScenePoint; color: string; width?: number; dash?: number[]; arrow?: boolean }
  // nodeStyle "halo" (TA-T6b): như "plain" nhưng chữ 10px có viền tối — đọc được trên nền nến (mẫu hình / Elliott của thanh vẽ).
  // nodeStyle "plain" (DW6): nhãn chữ nhỏ không khung tròn, đặt trên đỉnh / dưới đáy; width 0 = không vẽ đường nối.
  | { kind: "poly"; points: ScenePoint[]; color: string; width?: number; dash?: number[]; nodeLabels?: string[]; nodeStyle?: "circle" | "plain" | "halo"; label?: SceneLabel }
  // Volume Profile: histogram ngang neo từ nến t1 tới nến t2 (độ dài thanh = KL/KL max × widthFrac × bề rộng [t1,t2]).
  | { kind: "profile"; t1: string; t2: string; bins: { low: number; high: number; volume: number }[]; maxVolume: number;
      vaLow: number; vaHigh: number; widthFrac: number; color: string; vaColor: string }
  // VÙNG TƯƠNG LAI (bên phải nến cuối): toạ độ = nến neo `from` + k nến (chỉ số logic của thư viện) -> vẫn ghim theo nến khi kéo/zoom.
  | { kind: "future"; from: string; points: { k: number; price: number }[]; color: string; width?: number; dash?: number[]; arrow?: boolean; label?: SceneLabel }
  | { kind: "cone"; from: string; fromPrice: number; steps: { k: number; lo: number; mid: number; hi: number }[]; fill: string; stroke: string; midColor: string;
      labels?: { k: number; price: number; label: SceneLabel }[] }
  // DW5: vòng tròn đánh dấu điểm kích hoạt (nến phá kênh / đường xu hướng) — neo (ngày, giá).
  // 25/10: mây Ichimoku — điểm theo chỉ số nến tính từ `from` (k có thể vượt nến cuối: vùng tương lai); tô xanh khi A ≥ B, đỏ khi A < B.
  | { kind: "cloud"; from: string; points: { k: number; a: number; b: number }[]; up: string; down: string; lineA: string; lineB: string }
  | { kind: "ring"; t: string; price: number; color: string; r?: number; /** Lệch dọc (px, dương = xuống). */ dy?: number; width?: number; label?: SceneLabel;
      // Smart Note Blueprint v2 (03/12/2026) — mở rộng TUỲ CHỌN (caller cũ không đổi hành vi):
      /** Hào quang phát sáng (radial gradient ~16px) + lõi tô đặc. */
      glow?: boolean;
      /** Chuông cảnh báo nổi phía trên vòng (nối nét đứt): armed = viền mảnh, triggered = tô đặc + chấm báo. */
      bell?: "armed" | "triggered";
      /** Vòng nét đứt (điểm dự kiến kích hoạt — Top-Fit đang phát triển). */
      dashed?: boolean;
      /** Id liên kết (cảnh báo / thẻ Smart Note) để bấm / rê chuột trên chart. */
      interactiveId?: string;
      /** Đang được chọn / rê chuột từ Smart Note — vẽ to và sáng hơn. */
      emphasis?: boolean }
  // SN2 (05/12/2026): cảnh báo giá kiểu TradingView — đường ngang nét đứt tại mức + thẻ chuông ở mép phải (giá, ×n khi trùng mức).
  // Không neo theo nến (cảnh báo là mức giá); ra ngoài khung nhìn thì thẻ bám mép trên / dưới.
  | { kind: "alertLine"; price: number; color: string; triggered: boolean; ids: string[]; text: string; title?: string; emphasis?: boolean }
  // DW5: chữ neo tại điểm (giá đỉnh/đáy, thẻ mô hình "ZZ" / "Sharp"…); dy = lệch dọc theo pixel (âm = lên trên).
  // align "end" (T-064, chỉ Pring Insight dùng): nhãn canh phải, kết thúc tại (t) — không tràn mép phải khung; không có -> như cũ.
  | { kind: "text"; t: string; price: number; label: SceneLabel; dy?: number; align?: "end" | "center" }
  // TA-T6a: tia (từ a qua b tới mép khung; both = kéo dài cả hai phía) và đa giác tô màu (kênh song song, hình học).
  | { kind: "ray"; a: ScenePoint; b: ScenePoint; both?: boolean; color: string; width?: number; dash?: number[] }
  | { kind: "polygon"; points: ScenePoint[]; fill: string; stroke?: string; width?: number; dash?: number[] }
  // TA-T6b: đường / hình học tự do theo điểm (đổi sang pixel mỗi khung hình): open/closed = gấp khúc, quad = cong bậc 2 (điểm 2 = điều khiển),
  // arc = cong đi qua điểm 2, cubic = cong bậc 3, circle = tâm + điểm trên đường tròn, ellipse = 2 góc khung, rotRect = cạnh + bề rộng.
  | { kind: "pathx"; points: ScenePoint[]; mode: "open" | "closed" | "quad" | "arc" | "cubic" | "circle" | "ellipse" | "rotRect"; color: string;
      width?: number; dash?: number[]; fill?: string; round?: boolean; arrow?: boolean }
  // TA-T6b: chu kỳ — a, b = một chu kỳ; lines = vạch dọc cách đều, arcs = các nửa vòng tròn nối tiếp, sine = đường sin qua 2 cực trị.
  | { kind: "cycle"; a: ScenePoint; b: ScenePoint; mode: "lines" | "arcs" | "sine"; color: string; dash?: number[] }
  // TA-T6b: dấu mũi tên lên / xuống neo tại (ngày, giá) — mũi chạm đúng giá.
  | { kind: "glyph"; t: string; price: number; dir: "up" | "down"; color: string; label?: SceneLabel }
  // TA-T8 (chữ trên chart): ghi chú người dùng — chữ 12px có nền, LUÔN hiện (không qua ngân sách nhãn 9px); neo góc trái-dưới tại (ngày, giá).
  // T-148: align "center" = chữ căn giữa tại (t) — tiêu đề mô hình đặt giữa, phía trên mô hình; không có -> như cũ (bắt đầu tại t).
  | { kind: "note"; t: string; price: number; text: string; color: string; dy?: number; align?: "center" };
/** Kích thước chữ ghi chú (note) — dùng chung cho vẽ và bấm chọn. */
export const NOTE_FONT_PX = 12;
/** Bề rộng ước lượng (px) của ghi chú khi không có canvas (bấm chọn): ~0,6 em mỗi ký tự + đệm. */
export const noteWidth = (text: string) => Math.max(24, Math.ceil(text.length * NOTE_FONT_PX * 0.6) + 8);

/** labelBudget (EP3): ngân sách nhãn của scene (mặc định LABEL_BUDGET) — Elliott Pro nâng theo chế độ. */
export interface Scene { items: SceneItem[]; labelBudget?: number }
export const EMPTY_SCENE: Scene = { items: [] };

/** Ngân sách nhãn: tối đa 12 nhãn trong vùng nhìn thấy (đặc tả §2.1.1). */
export const LABEL_BUDGET = 12;

export interface LabelBox { x: number; y: number; w: number; h: number; text: string; color: string; priority: number; tag?: LabelTag; /** Điểm mũi thẻ chỉ vào. */ tipX?: number; tipY?: number }

/**
 * Chọn nhãn để vẽ (hàm thuần): bỏ nhãn ngoài khung, ưu tiên priority cao rồi nhãn bên phải (gần hiện tại),
 * tham lam: bỏ nhãn chồng lên nhãn đã chọn; tối đa `budget`.
 */
export function placeLabels(candidates: LabelBox[], width: number, height: number, budget = LABEL_BUDGET): LabelBox[] {
  const inside = candidates.filter((c) => c.x >= 0 && c.y - c.h >= 0 && c.x + c.w <= width && c.y <= height);
  const sorted = [...inside].sort((a, b) => b.priority - a.priority || b.x - a.x);
  const placed: LabelBox[] = [];
  const overlaps = (a: LabelBox, b: LabelBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y - a.h < b.y && b.y - b.h < a.y;
  for (let c of sorted) {
    if (placed.length >= budget) break;
    // Thẻ chạm nhãn khác: dời thân (mũi trái: lên / xuống tối đa một chiều cao; mũi lên: xuống tối đa hai), mũi vẫn chỉ đúng chỗ.
    if (c.tag) { const o = c; c = (o.tag!.tip === "left" ? [0, -0.5, 0.5, -1, 1] : [0, 0.5, 1, 1.5, 2]).map((k) => ({ ...o, y: o.y + k * o.h })).find((q) => q.y - q.h >= 0 && q.y <= height && !placed.some((p) => overlaps(p, q))) ?? o; }
    if (placed.some((p) => overlaps(p, c))) continue;
    placed.push(c);
  }
  return placed;
}

/** Thứ tự ưu tiên nhãn (đặc tả §2.1.1): CHoCH > Sweep > OB chưa test > FVG chưa lấp > BOS > khác. */
export const LABEL_PRIORITY = { choch: 90, sweep: 80, obActive: 70, fvgOpen: 60, bos: 50, wyckoff: 45, liquidity: 40, user: 85, other: 10 } as const;
