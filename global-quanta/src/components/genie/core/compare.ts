// A5 (docs/than-den/07 C9, R50): ghim tối đa 2 thẻ mã để so cùng trường. Khác phiên dữ liệu thì không so.
// Không có điểm tổng hợp, không xếp hạng, không tô "mã tốt hơn": chỉ đặt hai giá trị Gateway đã định dạng cạnh nhau.
import type { CardRow, TickerCard } from "./cards";
import { ddmm } from "./lines";

export type { TickerCard };
export const MAX_PINS = 2;

/** Ghim / bỏ ghim theo mã: mã đã ghim thì bỏ; chưa ghim thì thêm nếu còn chỗ (đủ 2 mã thì trả nguyên danh sách). */
export function togglePin(pins: readonly TickerCard[], card: TickerCard): TickerCard[] {
  if (pins.some((p) => p.ticker === card.ticker)) return pins.filter((p) => p.ticker !== card.ticker);
  if (pins.length >= MAX_PINS) return pins as TickerCard[];
  return [...pins, card];
}
export const isPinned = (pins: readonly TickerCard[], ticker: string) => pins.some((p) => p.ticker === ticker);

export interface CompareRow { id: string; labelVi: string; a: CardRow | null; b: CardRow | null }
export type Comparison =
  | { ok: true; asOf: string | null; rows: CompareRow[] }
  | { ok: false; reasonVi: string };

/** So hai thẻ: cùng `asOf` (cùng phiên) mới so (R50). Hàng theo thứ tự thẻ thứ nhất, rồi hàng chỉ thẻ thứ hai có. */
export function compareCards(a: TickerCard, b: TickerCard): Comparison {
  if (a.ticker === b.ticker) return { ok: false, reasonVi: "Hai thẻ cùng một mã." };
  if (a.asOf !== b.asOf) {
    return { ok: false, reasonVi: `Hai thẻ khác phiên dữ liệu (${a.ticker} phiên ${ddmm(a.asOf)}, ${b.ticker} phiên ${ddmm(b.asOf)}) nên không so. Hỏi lại cả hai mã để có cùng phiên.` };
  }
  const rows: CompareRow[] = [];
  for (const r of a.rows) rows.push({ id: r.id, labelVi: r.labelVi, a: r, b: b.rows.find((x) => x.id === r.id) ?? null });
  for (const r of b.rows) if (!a.rows.some((x) => x.id === r.id)) rows.push({ id: r.id, labelVi: r.labelVi, a: null, b: r });
  return { ok: true, asOf: a.asOf, rows };
}
