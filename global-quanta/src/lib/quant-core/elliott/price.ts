/**
 * Giá để đọc. Lịch sử dài của cổ phiếu tính bằng NGHÌN đồng (10,35), chỉ số bằng điểm, biểu đồ bằng đồng (10.350): dưới 1.000 phải giữ
 * hai số lẻ, làm tròn về số nguyên sẽ biến 10,35 thành "10". Phép chiếu tuyến tính có thể ra số âm: không phải là giá, nói rõ thay vì in ra.
 */
export const fmtPrice = (v: number): string =>
  !Number.isFinite(v) ? "—" : v <= 0 ? "dưới 0" : v.toLocaleString("vi-VN", { maximumFractionDigits: v >= 1000 ? 0 : 2 });

/** Đọc giá người dùng gõ. "12.173" và "12,173" đều được; chọn cách hiểu (đồng hay nghìn đồng) gần giá hiện tại nhất. null = không đọc được. */
export function readPrice(raw: string, close: number | null | undefined, px: number | null | undefined): number | null {
  const s = raw.trim();
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const vi = Number(s.replace(/\./g, "").replace(",", ".")), dot = Number(s.replace(/,/g, ""));
  const read = [vi, ...(/^\d+\.\d+$/.test(s) ? [dot] : [])].flatMap((v) => (px && px > 1 ? [v, v / px] : [v])).filter((v) => Number.isFinite(v) && v > 0);
  if (!read.length) return null;
  if (!close || !(close > 0)) return read[0];
  return read.reduce((a, b) => (Math.abs(Math.log(b / close)) < Math.abs(Math.log(a / close)) - 1e-9 ? b : a));
}
