// T-065 ĐĐ PR 7: báo cáo thử ghi nền 20–30 mã × 10 phiên (tick Lee–Ready + sổ lệnh theo phút).
// Hàm thuần: nhận các dòng đã đọc từ kho, trả bảng từng (mã, phiên) và tóm tắt có tiêu chí đạt / chưa đạt.
// Tiêu chí (đề xuất, chờ người dùng duyệt): trung vị độ phủ tick ≥ 90%; mỗi sàn có ≥ 30 phiên phủ ≥ 90% (đủ một ô dải sai số);
// dòng sổ lệnh ≤ 12 KB; ước tính dung lượng sổ lệnh cho số mã thử ≤ 15 MB/năm sau khi dọn 60 ngày.
export const TRIAL_CRITERIA = Object.freeze({ medianCoverage: 0.9, cellSamples: 30, bookRowKb: 12, bookMbPerYear: 15 });

const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const r3 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);

/**
 * @param {{ symbols: string[], dates: string[], exchangeOf: (s: string) => string|null,
 *   flowRows: any[], tickByKey: Map<string, number>, bookRows: any[], keepDays?: number }} input
 *   flowRows: market_flow_daily (symbol, trading_date, continuous_volume, method, tick_coverage?)
 *   tickByKey: "MÃ|ngày" -> KL đã phân loại (Σ buy + sell + unknown của market_tick_flow)
 *   bookRows: market_book_minutes (symbol, trading_date, minutes, summary)
 */
export function trialReport({ symbols, dates, exchangeOf, flowRows, tickByKey, bookRows, keepDays = 60 }) {
  const flow = new Map(flowRows.map((r) => [`${r.symbol}|${r.trading_date}`, r]));
  const book = new Map(bookRows.map((r) => [`${r.symbol}|${r.trading_date}`, r]));
  const rows = [];
  for (const symbol of symbols) for (const date of dates) {
    const k = `${symbol}|${date}`;
    const f = flow.get(k), b = book.get(k);
    const cont = Number(f?.continuous_volume);
    const classified = tickByKey.get(k) ?? 0;
    const stored = f?.tick_coverage == null ? null : Number(f.tick_coverage);
    const coverage = stored ?? (cont > 0 ? classified / cont : null);
    rows.push({
      symbol, date, exchange: exchangeOf(symbol), method: f?.method ?? null, coverage: r3(coverage), classified,
      bookMinutes: b?.minutes?.m?.length ?? 0, bookKb: b ? r3(Buffer.byteLength(JSON.stringify(b.minutes ?? {})) / 1024) : null,
      maxGapSec: b?.summary?.maxGapSec ?? null, gaps: b?.summary?.gaps ?? null,
    });
  }
  const covs = rows.map((r) => r.coverage).filter((x) => x != null);
  const byEx = {};
  for (const r of rows) {
    const e = (byEx[r.exchange ?? "?"] ??= { sessions: 0, covered90: 0, covered60: 0 });
    e.sessions++;
    if (r.coverage >= 0.9) e.covered90++;
    if (r.coverage >= 0.6) e.covered60++;
  }
  const kbs = rows.map((r) => r.bookKb).filter((x) => x != null);
  const avgKb = kbs.length ? kbs.reduce((a, b) => a + b, 0) / kbs.length : null;
  const maxKb = kbs.length ? Math.max(...kbs) : null;
  // Dung lượng sổ lệnh khi giữ `keepDays` phiên: số mã × keepDays × KB TB (bảng được dọn nên không tăng theo năm).
  const heldMb = avgKb == null ? null : (symbols.length * keepDays * avgKb) / 1024;
  const writtenMbYear = avgKb == null ? null : (symbols.length * 250 * avgKb) / 1024;
  const med = median(covs);
  const checks = [
    { id: "coverage", ok: med != null && med >= TRIAL_CRITERIA.medianCoverage, text: `Trung vị độ phủ tick ${med == null ? "chưa có" : `${Math.round(med * 100)}%`} (cần ≥ 90%)` },
    ...Object.entries(byEx).map(([ex, e]) => ({ id: `cell:${ex}`, ok: e.covered90 >= TRIAL_CRITERIA.cellSamples, text: `${ex}: ${e.covered90}/${e.sessions} phiên phủ ≥ 90% (cần ≥ 30 cho một ô dải sai số)` })),
    { id: "bookRow", ok: maxKb != null && maxKb <= TRIAL_CRITERIA.bookRowKb, text: `Dòng sổ lệnh lớn nhất ${maxKb == null ? "chưa có" : `${maxKb.toFixed(1)} KB`} (cần ≤ 12 KB)` },
    { id: "bookStorage", ok: heldMb != null && heldMb <= TRIAL_CRITERIA.bookMbPerYear, text: `Sổ lệnh giữ ${keepDays} phiên cho ${symbols.length} mã ≈ ${heldMb == null ? "?" : heldMb.toFixed(1)} MB (cần ≤ 15 MB)` },
  ];
  return {
    symbols: symbols.length, sessions: dates.length, rows,
    summary: { medianCoverage: r3(med), byExchange: byEx, book: { rows: kbs.length, avgKb: r3(avgKb), maxKb: r3(maxKb), heldMb: r3(heldMb), writtenMbYear: r3(writtenMbYear) },
      sessionsWithGaps: rows.filter((r) => r.gaps > 0).length },
    checks, pass: checks.every((c) => c.ok),
    note: "Chưa gồm RSS / số lần khởi động lại của Gateway: xem /api/market/status và Railway Metrics trong 10 phiên thử.",
  };
}
