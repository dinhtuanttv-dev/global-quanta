// Nhật ký — nối dữ liệu thị trường có sẵn (chỉ đọc): sổ tín hiệu Siêu quét (J7) và rủi ro vị thế đang mở (J8).
import { loadAdjustedSeries } from "../market/elite/adjustedCloses.js";
import { alignReturns } from "../market/elite/riskService.js";
import { portfolioRisk } from "../market/elite/riskCore.js";

const LEDGER = "market_signal_ledger";
const MIN_SESSIONS = 60;
const isoMinusDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
const vnToday = (nowMs) => new Date(nowMs + 7 * 3600_000).toISOString().slice(0, 10);

/** Sổ tín hiệu: ngày đầu tiên có tín hiệu (đệm 6 giờ) để biết lệnh mua nào nằm ngoài vùng có sổ, và tín hiệu của một mã trong khoảng ngày. */
export function createSignalLedgerReader({ store, now = () => Date.now() }) {
  let cov = null;
  return {
    async coverage() {
      if (cov && now() - cov.at < 6 * 3600_000) return cov.value;
      const [first] = await store.selectRows(LEDGER, { order: "signal_date.asc", limit: 1, select: "signal_date" });
      cov = { at: now(), value: { firstDate: first?.signal_date ?? null } };
      return cov.value;
    },
    between: (ticker, from, to) => store.selectRows(LEDGER, { eq: { symbol: ticker }, gte: { signal_date: from }, lte: { signal_date: to }, select: "symbol,signal_date,signal,direction" }),
  };
}

/** Rủi ro của các vị thế đang mở theo tỷ trọng (không cần số tiền): cùng lõi Ledoit–Wolf / VaR / Euler với tab Rủi ro danh mục. */
export function createPositionRisk({ store, adjustedCloses, vnIndex, now = () => Date.now(), log = console }) {
  return async function positionRisk(positions) {
    const to = vnToday(now());
    const tickers = positions.map((p) => p.ticker);
    const weights = positions.map((p) => p.weight);
    const invested = weights.reduce((a, w) => a + w, 0);
    const series = await loadAdjustedSeries({ adjustedCloses, store, symbols: tickers, from: isoMinusDays(to, 400), to, log });
    let bench = new Map();
    try { bench = new Map(await vnIndex()); } catch (e) { log.warn?.(`[journal] risk vnIndex: ${e.message}`); }
    const aligned = alignReturns(series, tickers, bench);
    const head = { date: to, kind: "JOURNAL_OPEN", label: "DESCRIPTIVE", invested, cash: Math.max(0, 1 - invested), generatedAt: new Date(now()).toISOString() };
    if (aligned.returns.length < MIN_SESSIONS) {
      const missing = tickers.filter((t) => !(series.get(t) ?? []).length);
      return { ...head, available: false, reasonVi: `Chỉ có ${aligned.returns.length} phiên giá chung cho ${tickers.length} mã (cần ≥ ${MIN_SESSIONS}).${missing.length ? ` Thiếu giá: ${missing.join(", ")}.` : ""}` };
    }
    return { ...head, available: true, ...portfolioRisk({ tickers, weights, ...aligned }) };
  };
}
