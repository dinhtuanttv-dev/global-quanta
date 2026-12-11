// DA5 — "Khói chữ số": chuỗi ký tự thật mà hạt khói của thân hiện thành khi nhìn gần (kính lúp theo con trỏ).
// Chỉ từ dữ liệu thật: giá đóng cửa các mã điều ước + tỷ trọng tiền mặt Elite HL; không có dữ liệu -> chuỗi rỗng (tắt chữ).
import type { WishesDoc } from "./types";

const fmtPrice = (v: number) => Math.round(v).toLocaleString("vi-VN");
const fmtPct = (v: number) => (Math.round(v * 1000) / 10).toLocaleString("vi-VN", { maximumFractionDigits: 1 });

/** Chuỗi chữ số cho thân khói, ví dụ "VPL 103.100 · VPI 59.700 · TIỀN MẶT 4,8% · ". */
export function digitText(doc: Pick<WishesDoc, "wishes" | "cash"> | null | undefined): string {
  if (!doc) return "";
  const parts: string[] = [];
  for (const w of doc.wishes ?? []) if (w.close != null && Number.isFinite(w.close) && w.close > 0) parts.push(`${w.symbol} ${fmtPrice(w.close)}`);
  if (doc.cash != null && Number.isFinite(doc.cash) && doc.cash >= 0 && doc.cash <= 1) parts.push(`TIỀN MẶT ${fmtPct(doc.cash)}%`);
  return parts.length ? `${parts.join(" · ")} · ` : "";
}

/** Bộ ký tự duy nhất (giữ thứ tự xuất hiện) để dựng atlas glyph. */
export function glyphSet(text: string): string[] {
  const out: string[] = [];
  for (const ch of text) if (ch !== " " && !out.includes(ch)) out.push(ch);
  return out;
}

export interface GlyphSlot { index: number; cell: [number, number]; glyph: number }

/**
 * Xếp chữ vào thân: chia đám mây điểm (toạ độ chuẩn hoá) thành lưới ô cỡ một ký tự; mỗi ô chọn MỘT hạt gần tâm ô nhất làm
 * "hạt chữ", đọc theo hàng (trên -> dưới, trái -> phải) và gán lần lượt ký tự của chuỗi (lặp vòng). Khoảng trắng = ô trống.
 */
export function layoutGlyphs(cloud: [number, number][], text: string, cw = 0.05, ch = 0.075): GlyphSlot[] {
  const chars = [...text]; if (!chars.length || !cloud.length) return [];
  const set = glyphSet(text);
  const best = new Map<string, { i: number; d: number; cx: number; cy: number; gx: number; gy: number }>();
  cloud.forEach(([x, y], i) => {
    const gx = Math.floor(x / cw), gy = Math.floor(y / ch), cx = (gx + 0.5) * cw, cy = (gy + 0.5) * ch, d = (x - cx) ** 2 + (y - cy) ** 2;
    const k = `${gx}|${gy}`, cur = best.get(k);
    if (!cur || d < cur.d) best.set(k, { i, d, cx, cy, gx, gy });
  });
  const cells = [...best.values()].sort((a, b) => a.gy - b.gy || a.gx - b.gx);
  const out: GlyphSlot[] = [];
  let p = 0;
  for (const c of cells) {
    const chr = chars[p % chars.length]; p++;
    if (chr === " ") continue;
    out.push({ index: c.i, cell: [c.cx, c.cy], glyph: set.indexOf(chr) });
  }
  return out;
}
