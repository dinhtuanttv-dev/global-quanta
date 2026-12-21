// Nhật ký — bản JS của src/lib/quant-core/journal/fifo.ts + metrics.ts (buildEpisodes, journalStats, equityCurve, maxDrawdown) cho Gateway.
// Dùng cho công cụ journal_* của bậc D (T-108). PHẢI cho cùng kết quả với bản TS: test src/lib/quant-core/journal/__tests__/backendParity.test.ts
// so hai bản trên cùng bộ lệnh. Sửa một bên thì sửa bên kia.
const dayMs = 86_400_000;
const t0 = (d) => Date.parse(`${d}T00:00:00Z`);
export const MIN_TRADES_FOR_RATES = 30;

export function weekdaysBetween(a, b) {
  let n = 0;
  for (let t = t0(a) + dayMs; t <= t0(b); t += dayMs) { const w = new Date(t).getUTCDay(); if (w !== 0 && w !== 6) n++; }
  return n;
}

export function sortFills(fills) {
  return [...fills].sort((x, y) => x.date.localeCompare(y.date)
    || ((x.time && y.time) ? x.time.localeCompare(y.time) : 0)
    || ((x.time && y.time) ? 0 : (x.side === y.side ? 0 : x.side === "S" ? -1 : 1))
    || x.id.localeCompare(y.id));
}

const round = (v) => Math.round(v);
export function feeOf(f, s) {
  if (f.fee != null && Number.isFinite(f.fee)) return { fee: f.fee, estimated: false, missing: false };
  if (s.feeRate != null) return { fee: round(f.qty * f.price * s.feeRate), estimated: true, missing: false };
  return { fee: 0, estimated: false, missing: true };
}
export function taxOf(f, s) {
  if (f.side !== "S") return { tax: 0, estimated: false };
  if (f.tax != null && Number.isFinite(f.tax)) return { tax: f.tax, estimated: false };
  return { tax: round(f.qty * f.price * s.taxRate), estimated: true };
}

export function buildEpisodes(fills, settings) {
  const byTicker = new Map();
  for (const f of sortFills(fills)) { const l = byTicker.get(f.ticker) ?? []; l.push(f); byTicker.set(f.ticker, l); }
  const out = [];
  for (const [ticker, list] of byTicker) {
    let ep = null;
    let lots = [];
    let buyValue = 0, sellValue = 0, soldCost = 0;
    let seq = 0;
    const close = (e) => {
      e.avgBuy = e.buyQty ? buyValue / e.buyQty : 0;
      e.avgSell = e.sellQty ? sellValue / e.sellQty : null;
      e.openQty = lots.reduce((a, l) => a + l.qty, 0);
      e.openCostPerShare = e.openQty ? lots.reduce((a, l) => a + l.qty * l.costPerShare, 0) / e.openQty : null;
      e.returnPct = soldCost > 0 ? e.realizedPnl / soldCost : null;
      if (e.stop != null && e.stop >= e.avgBuy && e.buyQty) e.warnings.push({ code: "STOP_ABOVE_ENTRY", textVi: "Giá cắt lỗ không thấp hơn giá mua bình quân — không tính R." });
      e.initialRisk = e.stop != null && e.stop < e.avgBuy ? (e.avgBuy - e.stop) * e.buyQty : null;
      e.rMultiple = e.status === "closed" && e.initialRisk ? e.realizedPnl / e.initialRisk : null;
      e.holdingDays = e.exitDate ? Math.round((t0(e.exitDate) - t0(e.entryDate)) / dayMs) : null;
      out.push(e);
    };
    for (const f of list) {
      const warn = (w) => ep?.warnings.push(w);
      if (f.side === "B") {
        if (!ep) {
          ep = { key: `${ticker}:${f.date}:${seq++}`, ticker, status: "open", entryDate: f.date, exitDate: null, fillIds: [], buyQty: 0, sellQty: 0, openQty: 0, avgBuy: 0, avgSell: null,
            openCostPerShare: null, realizedPnl: 0, fees: 0, taxes: 0, returnPct: null, holdingDays: null, stop: null, initialRisk: null, rMultiple: null, setup: null, tags: [], warnings: [] };
          lots = []; buyValue = 0; sellValue = 0; soldCost = 0;
        }
        const { fee, estimated, missing } = feeOf(f, settings);
        if (estimated) warn({ code: "FEE_ESTIMATED", fillId: f.id, textVi: "Phí mua ước theo tỷ lệ phí đã nhập." });
        if (missing) warn({ code: "FEE_MISSING", fillId: f.id, textVi: "Chưa có phí mua (file thiếu cột phí, chưa nhập tỷ lệ phí)." });
        if (f.qty % 100 !== 0) warn({ code: "ODD_LOT", fillId: f.id, textVi: "Lô lẻ (dưới 100 cổ phiếu hoặc không chẵn 100)." });
        ep.fillIds.push(f.id);
        ep.buyQty += f.qty; buyValue += f.qty * f.price; ep.fees += fee;
        if (ep.stop == null && f.stop != null) ep.stop = f.stop;
        if (!ep.setup && f.setup) ep.setup = f.setup;
        for (const t of f.tags ?? []) if (!ep.tags.includes(t)) ep.tags.push(t);
        lots.push({ qty: f.qty, costPerShare: f.price + fee / f.qty, date: f.date, fillId: f.id });
        continue;
      }
      if (!ep) { out.push(orphanSell(f)); continue; }
      ep.fillIds.push(f.id);
      const held = lots.reduce((a, l) => a + l.qty, 0);
      const qty = Math.min(f.qty, held);
      if (f.qty > held) warn({ code: "OVERSELL", fillId: f.id, textVi: `Bán ${f.qty.toLocaleString("vi-VN")} nhưng chỉ có ${held.toLocaleString("vi-VN")} — phần vượt bị bỏ qua (thiếu lệnh mua trong file?).` });
      const part = { ...f, qty, fee: f.fee != null && f.qty ? (f.fee * qty) / f.qty : null, tax: f.tax != null && f.qty ? (f.tax * qty) / f.qty : null };
      const { fee, estimated, missing } = feeOf(part, settings);
      const { tax, estimated: taxEst } = taxOf(part, settings);
      if (estimated) warn({ code: "FEE_ESTIMATED", fillId: f.id, textVi: "Phí bán ước theo tỷ lệ phí đã nhập." });
      if (missing) warn({ code: "FEE_MISSING", fillId: f.id, textVi: "Chưa có phí bán." });
      if (taxEst) warn({ code: "TAX_ESTIMATED", fillId: f.id, textVi: "Thuế bán ước 0,1% giá trị bán." });
      let left = qty, cost = 0, t2 = false;
      while (left > 0 && lots.length) {
        const lot = lots[0];
        const take = Math.min(left, lot.qty);
        cost += take * lot.costPerShare;
        if (weekdaysBetween(lot.date, f.date) < 2) t2 = true;
        lot.qty -= take; left -= take;
        if (lot.qty === 0) lots.shift();
      }
      if (t2) warn({ code: "T2", fillId: f.id, textVi: "Bán trước T+2 so với lệnh mua (tính theo ngày làm việc, chưa trừ ngày lễ) — kiểm lại ngày trong file." });
      ep.sellQty += qty; sellValue += qty * f.price; soldCost += cost;
      ep.fees += fee; ep.taxes += tax;
      ep.realizedPnl += qty * f.price - fee - tax - cost;
      if (lots.length === 0) { ep.status = "closed"; ep.exitDate = f.date; close(ep); ep = null; }
    }
    if (ep) close(ep);
  }
  return out.sort((a, b) => (b.exitDate ?? b.entryDate).localeCompare(a.exitDate ?? a.entryDate) || a.ticker.localeCompare(b.ticker));
}

function orphanSell(f) {
  return { key: `${f.ticker}:${f.date}:orphan:${f.id}`, ticker: f.ticker, status: "closed", entryDate: f.date, exitDate: f.date, fillIds: [f.id], buyQty: 0, sellQty: 0, openQty: 0, avgBuy: 0, avgSell: null,
    openCostPerShare: null, realizedPnl: 0, fees: 0, taxes: 0, returnPct: null, holdingDays: null, stop: null, initialRisk: null, rMultiple: null, setup: null, tags: [],
    warnings: [{ code: "OVERSELL", fillId: f.id, textVi: "Lệnh bán không có lệnh mua trước đó trong Nhật ký — không tính lãi / lỗ." }] };
}

export function equityCurve(episodes) {
  const closed = episodes.filter((e) => e.status === "closed" && e.exitDate).sort((a, b) => a.exitDate.localeCompare(b.exitDate));
  const out = [];
  let eq = 0;
  for (const e of closed) {
    eq += e.realizedPnl;
    if (out.length && out[out.length - 1].date === e.exitDate) out[out.length - 1].equity = eq;
    else out.push({ date: e.exitDate, equity: eq });
  }
  return out;
}

export function maxDrawdown(equity) {
  let peak = 0, dd = 0;
  for (const v of equity) { peak = Math.max(peak, v); dd = Math.min(dd, v - peak); }
  return dd;
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export function journalStats(episodes) {
  const closed = episodes.filter((e) => e.status === "closed" && e.buyQty > 0);
  const pnl = closed.map((e) => e.realizedPnl);
  const winsA = pnl.filter((x) => x > 0), lossA = pnl.filter((x) => x < 0);
  const grossWin = winsA.reduce((a, b) => a + b, 0), grossLoss = -lossA.reduce((a, b) => a + b, 0);
  const rs = closed.map((e) => e.rMultiple).filter((x) => x != null && Number.isFinite(x));
  const avgWin = mean(winsA), avgLoss = mean(lossA);
  return {
    n: closed.length,
    nOpen: episodes.filter((e) => e.status === "open").length,
    wins: winsA.length,
    losses: lossA.length,
    enough: closed.length >= MIN_TRADES_FOR_RATES,
    winRate: closed.length ? winsA.length / closed.length : null,
    avgWin, avgLoss,
    payoff: avgWin != null && avgLoss != null && avgLoss < 0 ? avgWin / -avgLoss : null,
    expectancy: mean(pnl),
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    totalPnl: pnl.reduce((a, b) => a + b, 0),
    nR: rs.length,
    avgR: mean(rs),
    maxDrawdown: maxDrawdown(equityCurve(closed).map((p) => p.equity)),
    avgHoldingDays: mean(closed.map((e) => e.holdingDays).filter((x) => x != null)),
    totalFees: episodes.reduce((a, e) => a + e.fees, 0),
    totalTaxes: episodes.reduce((a, e) => a + e.taxes, 0),
  };
}
