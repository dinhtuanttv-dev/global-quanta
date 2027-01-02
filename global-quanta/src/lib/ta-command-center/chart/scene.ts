// Mô hình lớp phủ biểu đồ (TA_VNINDEX_UPGRADE_SPEC §2.1.1) — toạ độ MIỀN (ngày, giá), không phải pixel.
// OverlayPrimitive (canvas, LWC v5) đổi sang pixel mỗi khung hình -> tự theo zoom/pan, bị cắt đúng trong vùng giá.
// Thuần TS, không phụ thuộc DOM: dựng + kiểm thử được độc lập.

import type { PivotRow } from "./pivotColumns";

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

/** f (T-248): phần lẻ của nến, nét vẽ tay mượt giữa hai nến. */
export interface ScenePoint { t: string; price: number; f?: number }
/** Thẻ nền đặc có mũi chỉ vào điểm neo (tuỳ chọn; không có -> chữ trên nền tối như cũ). `color` của nhãn là màu chữ. */
export interface LabelTag { fill: string; tip: "left" | "up" }
export interface SceneLabel { text: string; color: string; priority: number; tag?: LabelTag; /** Chữ thay thế khi chữ đầy đủ tràn mép trái khung (nhãn canh phải). */ short?: string }

/** `lit` (T-249): vẽ nét trắng sáng ở tâm — viền tối, quầng mờ, thân, lõi trắng (xem draw2/lit.ts); nền sáng nhất ở giữa. Không có -> một nét như cũ. */
/** `core` (T-252): nét mờ (vạch lặp nhiều lần) vẫn có lõi trắng mảnh. `marker`: bút dạ — dải trắng trong, không viền tối. */
export type SceneItem = SceneShape & { lit?: boolean; core?: boolean; marker?: boolean };
export type SceneShape =
  | { kind: "zone"; t1: string; t2: string | null; top: number; bottom: number; fill: string; stroke?: string; width?: number; dash?: number[]; label?: SceneLabel }
  // band = dải dọc toàn chiều cao; `strip` (T-238, tuỳ chọn): chỉ một vạch cao chừng này px ở đáy khung giá, nhãn nằm ngay trên vạch.
  | { kind: "band"; t1: string; t2: string; fill: string; stroke?: string; dash?: number[]; strip?: number; /** Chân nhãn cách đáy khung ngần này px (không có = nhãn ở mép trên như cũ). */ labelBottom?: number; label?: SceneLabel }
  | { kind: "hline"; t1: string; t2: string | null; price: number; color: string; dash?: number[]; width?: number; label?: SceneLabel; /** Nhãn giữa phần đường đang thấy; "view" (EW-56): ở đầu phần đường đang thấy, tràn mép phải thì lùi vào; không có -> ở đầu đường. */ labelAlign?: "center" | "view" }
  | { kind: "vline"; t: string; color: string; width?: number; dash?: number[]; label?: SceneLabel; labelPrice?: number } // nhãn neo vào giá (VD sự kiện Wyckoff)
  | { kind: "segment"; a: ScenePoint; b: ScenePoint; color: string; width?: number; dash?: number[]; arrow?: boolean }
  // nodeStyle "halo" (TA-T6b): như "plain" nhưng chữ 10px có viền tối — đọc được trên nền nến (mẫu hình / Elliott của thanh vẽ).
  // nodeStyle "plain" (DW6): nhãn chữ nhỏ không khung tròn, đặt trên đỉnh / dưới đáy; width 0 = không vẽ đường nối.
  | { kind: "poly"; points: ScenePoint[]; color: string; width?: number; dash?: number[]; nodeLabels?: string[]; nodeStyle?: "circle" | "plain" | "halo"; /** T-333 (halo): điểm trong hình, vẽ chấm nhỏ không số. */ nodeDots?: boolean[]; label?: SceneLabel }
  // Volume Profile: histogram ngang neo từ nến t1 tới nến t2 (độ dài thanh = KL/KL max × widthFrac × bề rộng [t1,t2]).
  | { kind: "profile"; t1: string; t2: string; bins: { low: number; high: number; volume: number }[]; maxVolume: number;
      vaLow: number; vaHigh: number; widthFrac: number; color: string; vaColor: string }
  // VÙNG TƯƠNG LAI (bên phải nến cuối): toạ độ = nến neo `from` + k nến (chỉ số logic của thư viện) -> vẫn ghim theo nến khi kéo/zoom.
  | { kind: "future"; from: string; points: { k: number; price: number }[]; color: string; width?: number; dash?: number[]; arrow?: boolean; label?: SceneLabel }
  | { kind: "cone"; fitScale?: boolean; from: string; fromPrice: number; steps: { k: number; lo: number; mid: number; hi: number }[]; fill: string; stroke: string; midColor: string;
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
      /** Một chữ số nằm giữa vòng, nền vòng tô đặc (thang 4 bước, T-258). */
      num?: string;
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
  | { kind: "text"; t: string; price: number; label: SceneLabel; dy?: number; align?: "end" | "center"; /** T-247: số đo của hình vẽ — chữ tràn mép khung thì dời vào trong, không bỏ. */ fit?: boolean }
  // EW-56: cột nhãn sóng tại một điểm xoay (chỉ lớp Elliott phát ra). Đặt SAU nhãn các lớp khác nên không đổi chỗ nhãn nào của chúng.
  | { kind: "pivots"; t: string; side: "H" | "L"; price: number; rows: PivotRow[] }
  // TA-T6a: tia (từ a qua b tới mép khung; both = kéo dài cả hai phía) và đa giác tô màu (kênh song song, hình học).
  | { kind: "ray"; a: ScenePoint; b: ScenePoint; both?: boolean; color: string; width?: number; dash?: number[] }
  | { kind: "polygon"; points: ScenePoint[]; fill: string; stroke?: string; width?: number; dash?: number[] }
  // TA-T6b: đường / hình học tự do theo điểm (đổi sang pixel mỗi khung hình): open/closed = gấp khúc, quad = cong bậc 2 (điểm 2 = điều khiển),
  // arc = cong đi qua điểm 2, cubic = cong bậc 3, circle = tâm + điểm trên đường tròn, ellipse = 2 góc khung, rotRect = cạnh + bề rộng.
  | { kind: "pathx"; points: ScenePoint[]; mode: "open" | "closed" | "quad" | "arc" | "cubic" | "circle" | "ellipse" | "rotRect"; color: string;
      width?: number; dash?: number[]; fill?: string; round?: boolean; arrow?: boolean }
  // TA-T6b: chu kỳ — a, b = một chu kỳ; lines = vạch dọc cách đều, arcs = các nửa vòng tròn nối tiếp, sine = đường sin qua 2 cực trị.
  | { kind: "cycle"; a: ScenePoint; b: ScenePoint; mode: "lines" | "arcs" | "sine"; color: string; width?: number; dash?: number[] }
  // TA-T6b: dấu mũi tên lên / xuống neo tại (ngày, giá) — mũi chạm đúng giá.
  | { kind: "glyph"; t: string; price: number; dir: "up" | "down"; color: string; label?: SceneLabel }
  // TA-T8 (chữ trên chart): ghi chú người dùng — chữ 12px có nền, LUÔN hiện (không qua ngân sách nhãn 9px); neo góc trái-dưới tại (ngày, giá).
  // T-148: align "center" = chữ căn giữa tại (t) — tiêu đề mô hình đặt giữa, phía trên mô hình; không có -> như cũ (bắt đầu tại t).
  | { kind: "note"; t: string; price: number; text: string; color: string; dy?: number; align?: "center" }
  // T-249: số đo / mức giá của hình vẽ kiểu mới — chữ 12px có nền, luôn hiện, kẹp trong khung khi điểm neo còn thấy. (dx, dy) = lệch px; dy tính ở GIỮA chữ.
  // side "out": chữ nằm bên trái điểm neo, hết chỗ thì vào trong, ngay trên đường (mức Fibonacci).
  | { kind: "tag"; t: string; price: number; text: string; color: string; dx?: number; dy?: number; align?: "start" | "center" | "end"; side?: "out"; bold?: boolean; plate?: boolean;
      /** Các dòng sau màu trắng, cùng một khối với dòng đầu. */ sub?: string; /** Nhường chỗ: đè lên nhãn đã vẽ thì ẩn. */ yields?: boolean; /** Chữ dài nhất của nhóm: cả nhóm chọn cùng một bên. */ widest?: string;
      /** Ngày cuối của hình: đã ra ngoài mép trái thì ẩn chữ. */ until?: string; /** Mức giá không được che: quá gần thì chữ sang phía bên kia điểm neo; phía kia (`behind`) cũng chật thì đẩy hẳn ra ngoài chữ của mức đó. */ clear?: number; behind?: number }
  // T-249: điểm kéo của hình đang chọn / dưới con trỏ. hot = đang rê đúng điểm này; ghost = hình chỉ đang được rê.
  | { kind: "knob"; t: string; price: number; f?: number; color: string; hot?: boolean; ghost?: boolean }
  // T-249: tâm ngắm khi vẽ bằng ngón tay (hai đường mảnh qua cả khung) và vòng báo đã bám vào giá.
  | { kind: "aim"; t: string; price: number; cross: boolean; snapped: boolean };
/** Kích thước chữ ghi chú (note) — dùng chung cho vẽ và bấm chọn. */
export const NOTE_FONT_PX = 12;
/** Bề rộng ước lượng (px) của ghi chú khi không có canvas (bấm chọn): ~0,6 em mỗi ký tự + đệm. */
export const noteWidth = (text: string) => Math.max(24, Math.ceil(text.length * NOTE_FONT_PX * 0.6) + 8);

/** labelBudget (EP3): ngân sách nhãn của scene (mặc định LABEL_BUDGET) — Elliott Pro nâng theo chế độ. */
/** keepClear (T-238): nhãn né nhãn Cao / Thấp và bảng HTML nằm trên chart; không có -> như cũ. */
export interface Scene { items: SceneItem[]; labelBudget?: number; keepClear?: boolean }
export const EMPTY_SCENE: Scene = { items: [] };

/** Ngân sách nhãn: tối đa 12 nhãn trong vùng nhìn thấy (đặc tả §2.1.1). */
export const LABEL_BUDGET = 12;

export interface LabelBox { x: number; y: number; w: number; h: number; text: string; color: string; priority: number; tag?: LabelTag; /** Điểm mũi thẻ chỉ vào. */ tipX?: number; tipY?: number }

/** Vùng đã có chữ khác (px trong pane giá). solid = nền đặc nằm trên canvas (bảng HTML): nhãn không né được thì bỏ, vì có vẽ cũng không ai thấy. */
export interface LabelBlock { x0: number; y0: number; x1: number; y1: number; solid?: boolean }
/** Nhãn thường chỉ dời tối đa chừng này để còn đọc được là của đường nào. */
const MAX_DODGE = 40;

/** Dời nhãn ra khỏi `blocks` theo chiều dọc; null = đang nằm dưới vùng đặc và không có chỗ gần. Thẻ có mũi nằm dưới vùng đặc: bỏ (mũi chỉ vào chỗ không thấy). */
function dodge(c: LabelBox, blocks: readonly LabelBlock[], free: (c: LabelBox) => boolean): LabelBox | null {
  const hit = (q: LabelBox, solid = false) => blocks.filter((b) => (!solid || b.solid) && q.x < b.x1 && q.x + q.w > b.x0 && q.y - q.h < b.y1 && q.y > b.y0);
  if (c.tag && blocks.some((b) => b.solid && c.tipX! > b.x0 && c.tipX! < b.x1 && c.tipY! > b.y0 && c.tipY! < b.y1)) return null;
  if (!hit(c).length) return c;
  const up = c.tag?.tip === "up", y0 = c.tag ? c.tipY! + (up ? 22 : 8) : c.y, max = c.tag ? c.h * (up ? 2 : 1.25) : MAX_DODGE; // y0: chỗ gốc, để thân thẻ không rời xa mũi
  const ys = blocks.flatMap((b) => [b.y0 - 1, b.y1 + c.h + 1]).filter((y) => Math.abs(y - y0) <= max && !(up && y < y0)).sort((a, b) => Math.abs(a - c.y) - Math.abs(b - c.y));
  for (const y of ys) { const q = { ...c, y }; if (!hit(q).length && free(q)) return q; }
  return hit(c, true).length ? null : c;
}

/**
 * Chọn nhãn để vẽ (hàm thuần): bỏ nhãn ngoài khung, ưu tiên priority cao rồi nhãn bên phải (gần hiện tại),
 * tham lam: bỏ nhãn chồng lên nhãn đã chọn; tối đa `budget`. `blocks`: vùng phải né (dời lên / xuống chỗ trống gần nhất).
 */
export function placeLabels(candidates: LabelBox[], width: number, height: number, budget = LABEL_BUDGET, blocks: readonly LabelBlock[] = []): LabelBox[] {
  const inside = candidates.filter((c) => c.x >= 0 && c.y - c.h >= 0 && c.x + c.w <= width && c.y <= height);
  const sorted = [...inside].sort((a, b) => b.priority - a.priority || b.x - a.x);
  const placed: LabelBox[] = [], moved: { was: LabelBox; box: LabelBlock }[] = []; // nhãn đã phải dời: nhãn khác bị nó lấn cũng được dời, không mất oan (vốn đã chồng ở chỗ cũ thì vẫn bỏ như trước)
  const overlaps = (a: LabelBox, b: LabelBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y - a.h < b.y && b.y - b.h < a.y;
  for (let c of sorted) {
    if (placed.length >= budget) break;
    // Thẻ chạm nhãn khác: dời thân (mũi trái: lên / xuống tối đa một chiều cao; mũi lên: xuống tối đa hai), mũi vẫn chỉ đúng chỗ.
    if (c.tag) { const o = c; c = (o.tag!.tip === "left" ? [0, -0.5, 0.5, -1, 1] : [0, 0.5, 1, 1.5, 2]).map((k) => ({ ...o, y: o.y + k * o.h })).find((q) => q.y - q.h >= 0 && q.y <= height && !placed.some((p) => overlaps(p, q))) ?? o; }
    if (!c.tag && moved.some((m) => overlaps(m.was, c))) continue;
    if (blocks.length) {
      const q = dodge(c, [...blocks, ...moved.map((m) => m.box)], (b) => b.y - b.h >= 0 && b.y <= height && !placed.some((p) => overlaps(p, b)));
      if (!q) continue;
      if (q !== c) moved.push({ was: c, box: { x0: q.x, x1: q.x + q.w, y0: q.y - q.h, y1: q.y } });
      c = q;
    }
    if (placed.some((p) => overlaps(p, c))) continue;
    placed.push(c);
  }
  return placed;
}

/** Thứ tự ưu tiên nhãn (đặc tả §2.1.1): CHoCH > Sweep > OB chưa test > FVG chưa lấp > BOS > khác. */
export const LABEL_PRIORITY = { choch: 90, sweep: 80, obActive: 70, fvgOpen: 60, bos: 50, wyckoff: 45, liquidity: 40, user: 85, other: 10 } as const;
