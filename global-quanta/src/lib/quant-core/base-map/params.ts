// Tham số người dùng chỉnh được của "Nền giá" -> cấu hình từng khung. Thuần, không phụ thuộc React.
import { BM_DEFAULTS } from "./config";
import type { BaseMapsOptions } from "./frames";

export interface BmParams { stopAtrK: number; hvRatio: number; minWeeks: number; maxDepthPct: number; vcpRatio: number; vcpMinLegs: number; lcpSpreadPct: number; target1: number; target2: number }
const d = BM_DEFAULTS.D;
export const DEFAULT_BM_PARAMS: Readonly<BmParams> = Object.freeze({
  stopAtrK: d.stopAtrK, hvRatio: d.hvRatio, minWeeks: d.minWeeks, maxDepthPct: d.maxDepthPct, vcpRatio: d.vcpRatio, vcpMinLegs: d.vcpMinLegs, lcpSpreadPct: d.lcp?.maxSpreadPct ?? 5, target1: d.targetPcts[0], target2: d.targetPcts[1],
});
export interface BmParamMeta { key: keyof BmParams; label: string; unit: string; min: number; max: number; step: number; hint: string; /** Chỉ nhận số nguyên. */ int?: boolean }
export const BM_PARAMS: readonly BmParamMeta[] = [
  { key: "stopAtrK", label: "Biên cắt lỗ", unit: "× ATR", min: 0, max: 3, step: 0.1, hint: "Mức = đáy nến trừ số này; chỉ nâng, không hạ; đặt lại khi giá đóng cửa dưới mức" },
  { key: "hvRatio", label: "Khối lượng lớn", unit: "× TB", min: 1, max: 5, step: 0.1, hint: "Khối lượng nến phá vỡ so với trung bình các nến trước nó để ghi HV" },
  { key: "minWeeks", label: "Nền ngắn nhất", unit: "tuần", min: 2, max: 12, step: 1, int: true, hint: "Ngắn hơn thì không gọi là nền" },
  { key: "maxDepthPct", label: "Nền sâu nhất", unit: "%", min: 10, max: 70, step: 1, hint: "Sâu hơn thì không gọi là nền" },
  { key: "vcpRatio", label: "Tỉ lệ co VCP", unit: "lần", min: 0.3, max: 1, step: 0.05, hint: "Mỗi nhịp sâu tối đa bằng số này nhân nhịp trước, đúng với mọi nhịp" },
  { key: "vcpMinLegs", label: "Số nhịp VCP", unit: "nhịp", min: 2, max: 6, step: 1, int: true, hint: "Ít nhất bấy nhiêu nhịp điều chỉnh, nhịp sau hẹp hơn nhịp trước" },
  { key: "lcpSpreadPct", label: "Độ chụm LCP", unit: "%", min: 1, max: 10, step: 0.5, hint: "Khoảng cách giữa các đường trung bình (khung Ngày)" },
  { key: "target1", label: "Mốc thứ nhất", unit: "%", min: 5, max: 100, step: 5, hint: "Tính từ pivot" },
  { key: "target2", label: "Mốc thứ hai", unit: "%", min: 5, max: 200, step: 5, hint: "Tính từ pivot" },
];
/** Tham số đọc từ bộ nhớ / ô nhập -> hợp lệ: thiếu hoặc hỏng về mặc định, ngoài khoảng thì kẹp, hai mốc xếp tăng dần. */
export function cleanBmParams(raw: unknown): BmParams {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const p = Object.fromEntries(BM_PARAMS.map((m) => { const v = src[m.key]; return [m.key, typeof v === "number" && Number.isFinite(v) ? Math.min(m.max, Math.max(m.min, m.int ? Math.round(v) : v)) : DEFAULT_BM_PARAMS[m.key]]; })) as unknown as BmParams;
  return p.target1 <= p.target2 ? p : { ...p, target1: p.target2, target2: p.target1 };
}
export function bmConfigFrom(p: BmParams): NonNullable<BaseMapsOptions["config"]> {
  const common = { stopAtrK: p.stopAtrK, hvRatio: p.hvRatio, minWeeks: p.minWeeks, maxDepthPct: p.maxDepthPct, vcpRatio: p.vcpRatio, vcpMinLegs: p.vcpMinLegs, targetPcts: [p.target1, p.target2] as const };
  return { D: { ...common, ...(d.lcp ? { lcp: { ...d.lcp, maxSpreadPct: p.lcpSpreadPct } } : {}) }, W: common };
}
