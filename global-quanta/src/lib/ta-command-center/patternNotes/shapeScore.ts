// T-233 R3 (25/12/2026, cờ FEATURE_SN_V3) — "ĐỘ CHUẨN HÌNH": mô hình khớp tiêu chí sách và hình học tới đâu.
// KHÔNG phải xác suất thắng, KHÔNG phải tín hiệu mua / bán. Chưa từng đo với kết cục (R5 sẽ đo mô tả trên dữ liệu ≤ 2021).
// Không mô hình nào trong Smart Note có prereg ĐẠT (docs/smartnote-t233/00_KE_HOACH.md mục 1) → nhãn "Mô tả, chưa kiểm định" giữ nguyên.
//
// Chỉ đọc trường có sẵn của thẻ (NoteModel) nên áp dụng chung cho mọi bộ lọc; không đổi công thức bộ lọc nào.
// Ba thành phần, chỉ tính thành phần đánh giá được (trọng số chia lại trên phần đánh giá được):
//   1. Tiêu chí sách (0,6): tỷ lệ tiêu chí ĐẠT trên số tiêu chí đánh giá được (ratios + checks; `ok = null` không tính là đạt).
//   2. Thứ tự mức giá (0,25): mô hình tăng dừng lỗ < phá vỡ / vào lệnh < mục tiêu 1 (mô hình giảm ngược lại). Thiếu mức → không tính.
//   3. Dữ liệu mới (0,15): kết quả quét không cũ hơn phiên của chart.
// Không cộng điểm riêng cho khối lượng / số lần chạm / hợp lưu (đã đo: không có lợi thế — I11, I12, P3 C1, IHS-H8).
// Thứ hạng: còn hiệu lực trước → đã đạt mục tiêu → thất bại / hết hiệu lực; trong cùng bậc điểm cao trước; bằng nhau giữ thứ tự Gateway.
import type { NoteModel } from "../../../hooks/usePatternNotes";

export const SHAPE_WEIGHTS = { book: 0.6, levels: 0.25, fresh: 0.15 } as const;
export type LifeTier = 0 | 1 | 2;
export const LIFE_VI: Record<LifeTier, string> = { 0: "còn hiệu lực", 1: "đã đạt mục tiêu", 2: "thất bại / hết hiệu lực" };

export interface ShapeScore {
  /** 0–100, null khi không thành phần nào đánh giá được. */
  score: number | null;
  book: { passed: number; total: number } | null;
  /** true: thứ tự đúng; false: sai chiều; null: thiếu mức. */
  levelsOk: boolean | null;
  fresh: boolean;
  tier: LifeTier;
}

/** Bậc vòng đời từ trạng thái của bộ lọc (mã trạng thái khác nhau giữa các nguồn → so khớp theo từ khoá). */
export function lifeTier(status: string | null | undefined): LifeTier {
  const s = String(status ?? "").toUpperCase();
  if (/FAIL|INVALID|EXPIRE|BROKEN|BUST|STOPPED/.test(s)) return 2;
  if (/TARGET|DONE|COMPLETE/.test(s)) return 1;
  return 0;
}

function levelsOrder(m: NoteModel): boolean | null {
  const lv = (k: string) => m.levels.find((l) => l.kind === k)?.price;
  const stop = m.plan?.stop ?? lv("stop") ?? lv("invalid");
  const mid = lv("pivot") ?? m.plan?.entry ?? lv("entry");
  const target = lv("target") ?? m.plan?.target;
  if (![stop, mid, target].every((v) => typeof v === "number" && Number.isFinite(v))) return null;
  return m.dir === "bull" ? stop! < mid! && mid! < target! : stop! > mid! && mid! > target!;
}

/**
 * v4 (FEATURE_SN_V4, T1): điểm = tỷ lệ tiêu chí đạt trên số tiêu chí ĐÁNH GIÁ ĐƯỢC — không còn 40 điểm cộng sẵn cho thứ tự mức giá
 * và dữ liệu mới. Hai điều kiện đó thành cờ cảnh báo: mô hình sai chiều mức giá hoặc dữ liệu cũ xếp sau trong cùng bậc.
 */
export function shapeScore(m: NoteModel, { v4 = false }: { v4?: boolean } = {}): ShapeScore {
  const items = [...m.ratios.map((r) => r.ok), ...m.checks.map((c) => c.ok)].filter((ok): ok is boolean => ok === true || ok === false);
  const book = items.length ? { passed: items.filter(Boolean).length, total: items.length } : null;
  const levelsOk = levelsOrder(m);
  const fresh = !m.stale;
  if (v4) return { score: book ? Math.round((book.passed / book.total) * 100) : null, book, levelsOk, fresh, tier: lifeTier(m.status) };
  let w = 0, sum = 0;
  if (book) { w += SHAPE_WEIGHTS.book; sum += SHAPE_WEIGHTS.book * (book.passed / book.total); }
  if (levelsOk !== null) { w += SHAPE_WEIGHTS.levels; sum += levelsOk ? SHAPE_WEIGHTS.levels : 0; }
  // Chỉ "dữ liệu mới" thì không đủ để chấm hình: cần ít nhất một trong hai thành phần hình học.
  if (w > 0) { w += SHAPE_WEIGHTS.fresh; sum += fresh ? SHAPE_WEIGHTS.fresh : 0; }
  return { score: w > 0 ? Math.round((sum / w) * 100) : null, book, levelsOk, fresh, tier: lifeTier(m.status) };
}

/** Sắp xếp ổn định theo (bậc vòng đời, −điểm, thứ tự gốc). Điểm null xếp cuối bậc. */
export function rankByShape(models: readonly NoteModel[], opts: { v4?: boolean } = {}): { m: NoteModel; s: ShapeScore }[] {
  const bad = (s: ShapeScore) => (opts.v4 && (s.levelsOk === false || !s.fresh) ? 1 : 0);
  return models.map((m, i) => ({ m, s: shapeScore(m, opts), i }))
    .sort((a, b) => a.s.tier - b.s.tier || bad(a.s) - bad(b.s) || (b.s.score ?? -1) - (a.s.score ?? -1) || a.i - b.i)
    .map(({ m, s }) => ({ m, s }));
}
