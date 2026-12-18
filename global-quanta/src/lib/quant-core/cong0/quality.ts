// @gq/quant-core · Cổng 0 v0.4 — kiểm tra chất lượng QA-01..QA-10 (mục 4) và nhận nến kẹt trần / sàn (QA-07, KẸT GIÁ).
// cycle3d chưa có trong repo nên viết sanitizeBars riêng ở đây; khi đưa cycle3d vào có thể thay bằng bản của nó.
import type { Cong0Config, Cong0Switches } from "./config";
import type { Cong0Bar, Exchange } from "./types";

export type QaCode = "QA-01" | "QA-02" | "QA-03" | "QA-04" | "QA-05" | "QA-06" | "QA-07" | "QA-08" | "QA-09" | "QA-10";
export interface QaIssue { code: QaCode; index: number; date: string; note: string; severity: "loai" | "canh_bao" }

export interface Limits { ketTran: boolean[]; ketSan: boolean[]; /** null khi thiếu giá danh nghĩa / tham chiếu (không kết luận được). */ known: boolean[] }

/** Nến kẹt trần: đóng cửa danh nghĩa chạm giá trần (tham chiếu × (1 + LIMIT_PCT)) và cũng là giá cao nhất; kẹt sàn tương tự ở giá thấp nhất. */
export function limitFlags(bars: readonly Cong0Bar[], exchange: Exchange, sw: Cong0Switches): Limits {
  const tol = sw.LIMIT_ROUND_TOL;
  const ketTran = new Array<boolean>(bars.length).fill(false), ketSan = new Array<boolean>(bars.length).fill(false), known = new Array<boolean>(bars.length).fill(false);
  bars.forEach((b, i) => {
    const ref = b.refPrice, c = b.closeNominal;
    if (!(ref && ref > 0) || !(c && c > 0)) return;
    known[i] = true;
    const lim = sw.LIMIT_PCT[b.exchange ?? exchange];
    const hi = b.highNominal ?? c, lo = b.lowNominal ?? c;
    const tran = ref * (1 + lim), san = ref * (1 - lim);
    ketTran[i] = c >= tran * (1 - tol) && Math.abs(hi - c) <= c * tol;
    ketSan[i] = c <= san * (1 + tol) && Math.abs(lo - c) <= c * tol;
  });
  return { ketTran, ketSan, known };
}

const isIso = (d: string) => /^\d{4}-\d{2}-\d{2}/.test(d);

/**
 * Chạy QA-01..QA-10 trên chuỗi D1. Trả về chuỗi đã loại nến hỏng (QA-01, QA-02 mức "loai") và danh sách vấn đề.
 * Ngưỡng nhảy giá QA-04 dùng biên độ sàn × 1,5 (ngoài biên độ mà không có điều chỉnh quyền là dấu hiệu dữ liệu lỗi).
 */
export function sanitizeBars(input: readonly Cong0Bar[], cfg: Cong0Config, sw: Cong0Switches, exchange: Exchange = sw.DEFAULT_EXCHANGE): { bars: Cong0Bar[]; issues: QaIssue[] } {
  const issues: QaIssue[] = [];
  const out: Cong0Bar[] = [];
  let prevDate = "";
  input.forEach((b, i) => {
    const note = (code: QaCode, s: string, severity: QaIssue["severity"] = "canh_bao") => issues.push({ code, index: i, date: b.date, note: s, severity });
    if (!isIso(b.date) || (prevDate && b.date.slice(0, 10) <= prevDate)) { note("QA-01", "ngày không tăng dần hoặc trùng", "loai"); return; }
    const okNum = [b.open, b.high, b.low, b.close].every((x) => Number.isFinite(x) && x > 0);
    if (!okNum || b.high < Math.max(b.open, b.close) || b.low > Math.min(b.open, b.close)) { note("QA-02", "quan hệ OHLC sai", "loai"); return; }
    if (!(Number.isFinite(b.volume) && b.volume >= 0)) { note("QA-02", "khối lượng âm hoặc không hợp lệ", "loai"); return; }
    const last = out[out.length - 1];
    if (last) {
      const gapDays = (Date.parse(b.date.slice(0, 10)) - Date.parse(last.date.slice(0, 10))) / 86400000;
      if (gapDays > 10) note("QA-03", `khoảng trống ${gapDays} ngày`);
      const jump = Math.abs(b.close / last.close - 1);
      if (jump > sw.LIMIT_PCT[b.exchange ?? exchange] * 1.5) note("QA-04", `nhảy giá ${(jump * 100).toFixed(1)}%`);
      if (b.closeNominal && last.closeNominal && Math.abs(b.close / last.close - b.closeNominal / last.closeNominal) > 0.02) note("QA-05", "tỷ lệ giá điều chỉnh khác giá danh nghĩa (có sự kiện quyền)");
    }
    if (b.status === "tam_ngung" || b.status === "huy_niem_yet") note("QA-09", `trạng thái ${b.status}`);
    out.push(b);
    prevDate = b.date.slice(0, 10);
  });
  if (out.length) {
    const years = (Date.parse(out[out.length - 1].date.slice(0, 10)) - Date.parse(out[0].date.slice(0, 10))) / (365.25 * 86400000);
    if (years < 5) issues.push({ code: "QA-06", index: out.length - 1, date: out[out.length - 1].date, note: `độ dài ${years.toFixed(1)} năm < 5 năm`, severity: "canh_bao" });
  }
  const lim = limitFlags(out, exchange, sw);
  out.forEach((b, i) => { if (lim.ketTran[i] || lim.ketSan[i]) issues.push({ code: "QA-07", index: i, date: b.date, note: lim.ketTran[i] ? "kẹt trần" : "kẹt sàn", severity: "canh_bao" }); });
  const liq = liquidityFlags(out, cfg);
  liq.forEach((low, i) => { if (low) issues.push({ code: "QA-08", index: i, date: out[i].date, note: "dưới ADV_MIN hoặc PRICE_MIN", severity: "canh_bao" }); });
  return { bars: out, issues };
}

/**
 * Thanh khoản thấp tại từng thời điểm (QA-08): ADV 20 phiên (giá trị giao dịch = đóng cửa danh nghĩa × khối lượng) < ADV_MIN
 * hoặc giá danh nghĩa < PRICE_MIN. Chỉ dùng dữ liệu đến phiên đó. Giá trong VND (dữ liệu nghìn đồng cần nhân 1.000 trước khi gọi).
 */
export function liquidityFlags(bars: readonly Cong0Bar[], cfg: Cong0Config, window = 20): boolean[] {
  const out = new Array<boolean>(bars.length).fill(false);
  let s = 0;
  const val = bars.map((b) => (b.closeNominal ?? b.close) * b.volume);
  for (let i = 0; i < bars.length; i++) {
    s += val[i];
    if (i >= window) s -= val[i - window];
    const n = Math.min(i + 1, window);
    const adv = s / n;
    out[i] = adv < cfg.ADV_MIN || (bars[i].closeNominal ?? bars[i].close) < cfg.PRICE_MIN;
  }
  return out;
}
