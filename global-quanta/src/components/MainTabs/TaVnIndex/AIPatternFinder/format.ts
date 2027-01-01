// Chữ hiển thị của AI Pattern Finder: không để mã kỹ thuật lọt ra màn hình.
export const fmt = (n: number, d = 1) => n.toLocaleString("vi-VN", { maximumFractionDigits: d });
export const pct = (n: number) => (n > 0 ? "+" : "") + fmt(n * 100, 2) + "%";
/** 2026-12-30 -> 30/12/2026. Chuỗi khác dạng thì giữ nguyên. */
export const day = (s?: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.slice(8) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4) : (s ?? ""));
export const PARTS: Record<string, string> = {
  shape: "Hình dạng",
  correlation: "Tương quan",
  swing: "Biên độ nhịp",
  duration: "Thời lượng nhịp",
  curvature: "Độ cong",
  dtw: "So khớp co giãn (DTW)",
};
export const STATES: Record<string, string> = { PASS: "Đạt", FAIL: "Không đạt", UNKNOWN: "Thiếu dữ liệu" };
/** Giá trị giao dịch, đồng -> tỷ. */
export const billion = (v?: number | null) => (v != null && v > 0 ? fmt(v / 1e9, v < 1e10 ? 1 : 0) + " tỷ/phiên" : "");
/** Nguồn ghi "-" khi chưa biết ngành. */
export const hasSector = (s?: string | null): s is string => !!s && s !== "-";
export const nameLine = (name?: string | null, sector?: string | null) => [name, hasSector(sector) ? sector : ""].filter(Boolean).join(" · ");
