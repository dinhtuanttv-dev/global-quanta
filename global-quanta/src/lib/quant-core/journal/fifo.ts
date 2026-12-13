// @gq/quant-core · Nhật ký (J2): ghép lệnh FIFO thành các vòng giao dịch, tính phí, thuế, lãi / lỗ đã chốt và R.
// Quy ước:
//   - Sắp lệnh theo ngày, rồi giờ khớp; cùng ngày mà không có giờ thì lệnh BÁN trước lệnh MUA (chốt vòng cũ rồi mới mở vòng mới).
//   - Phí: phí thực trong file; thiếu thì ước = KL × giá × feeRate (nếu đã nhập), đánh dấu "ước"; không có feeRate thì 0 và báo thiếu.
//   - Thuế bán: thuế thực trong file; thiếu thì ước = giá trị bán × taxRate (0,1%).
//   - T+2: cổ phiếu mua phiên T về tài khoản chiều T+2 -> bán sớm hơn 2 phiên làm việc là bất thường (cảnh báo; chưa trừ ngày lễ).
//   - Bán vượt số đang có: phần vượt bị bỏ qua và cảnh báo (không mô phỏng bán khống).
//   - 1R từ giá cắt lỗ người dùng nhập ở lệnh mua đầu tiên có cắt lỗ; không có thì R = null (không tự giả định mức cắt lỗ).
import type { Episode, EpisodeWarning, Fill, JournalSettings } from "./types";

const dayMs = 86_400_000;
const t0 = (d: string) => Date.parse(`${d}T00:00:00Z`);

/** Số phiên làm việc (thứ Hai – thứ Sáu) từ `a` đến `b`, không tính `a`. Chưa trừ ngày lễ. */
export function weekdaysBetween(a: string, b: string): number {
  let n = 0;
  for (let t = t0(a) + dayMs; t <= t0(b); t += dayMs) { const w = new Date(t).getUTCDay(); if (w !== 0 && w !== 6) n++; }
  return n;
}

export function sortFills(fills: readonly Fill[]): Fill[] {
  return [...fills].sort((x, y) => x.date.localeCompare(y.date)
    || ((x.time && y.time) ? x.time.localeCompare(y.time) : 0)
    || ((x.time && y.time) ? 0 : (x.side === y.side ? 0 : x.side === "S" ? -1 : 1))
    || x.id.localeCompare(y.id));
}

const round = (v: number) => Math.round(v);

export function feeOf(f: Fill, s: Pick<JournalSettings, "feeRate">): { fee: number; estimated: boolean; missing: boolean } {
  if (f.fee != null && Number.isFinite(f.fee)) return { fee: f.fee, estimated: false, missing: false };
  if (s.feeRate != null) return { fee: round(f.qty * f.price * s.feeRate), estimated: true, missing: false };
  return { fee: 0, estimated: false, missing: true };
}
export function taxOf(f: Fill, s: Pick<JournalSettings, "taxRate">): { tax: number; estimated: boolean } {
  if (f.side !== "S") return { tax: 0, estimated: false };
  if (f.tax != null && Number.isFinite(f.tax)) return { tax: f.tax, estimated: false };
  return { tax: round(f.qty * f.price * s.taxRate), estimated: true };
}

interface Lot { qty: number; costPerShare: number; date: string; fillId: string }

export function buildEpisodes(fills: readonly Fill[], settings: Pick<JournalSettings, "feeRate" | "taxRate">): Episode[] {
  const byTicker = new Map<string, Fill[]>();
  for (const f of sortFills(fills)) { const l = byTicker.get(f.ticker) ?? []; l.push(f); byTicker.set(f.ticker, l); }
  const out: Episode[] = [];
  for (const [ticker, list] of byTicker) {
    let ep: Episode | null = null;
    let lots: Lot[] = [];
    let buyValue = 0, sellValue = 0, soldCost = 0;
    let seq = 0;
    const close = (e: Episode) => {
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
      const warn = (w: EpisodeWarning) => ep?.warnings.push(w);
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
      // Bán
      if (!ep) { out.push(orphanSell(f)); continue; }
      ep.fillIds.push(f.id);
      const held = lots.reduce((a, l) => a + l.qty, 0);
      const qty = Math.min(f.qty, held);
      if (f.qty > held) warn({ code: "OVERSELL", fillId: f.id, textVi: `Bán ${f.qty.toLocaleString("vi-VN")} nhưng chỉ có ${held.toLocaleString("vi-VN")} — phần vượt bị bỏ qua (thiếu lệnh mua trong file?).` });
      const part: Fill = { ...f, qty, fee: f.fee != null && f.qty ? (f.fee * qty) / f.qty : null, tax: f.tax != null && f.qty ? (f.tax * qty) / f.qty : null };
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

function orphanSell(f: Fill): Episode {
  return { key: `${f.ticker}:${f.date}:orphan:${f.id}`, ticker: f.ticker, status: "closed", entryDate: f.date, exitDate: f.date, fillIds: [f.id], buyQty: 0, sellQty: 0, openQty: 0, avgBuy: 0, avgSell: null,
    openCostPerShare: null, realizedPnl: 0, fees: 0, taxes: 0, returnPct: null, holdingDays: null, stop: null, initialRisk: null, rMultiple: null, setup: null, tags: [],
    warnings: [{ code: "OVERSELL", fillId: f.id, textVi: "Lệnh bán không có lệnh mua trước đó trong Nhật ký — không tính lãi / lỗ." }] };
}

/** Biên độ giá theo sàn (HOSE ±7%, HNX ±10%, UPCoM ±15%) so với giá tham chiếu (giá đóng cửa phiên trước). */
export const PRICE_BAND: Record<"HOSE" | "HNX" | "UPCOM", number> = { HOSE: 0.07, HNX: 0.1, UPCOM: 0.15 };
export function outsideBand(price: number, refPrice: number, exchange: keyof typeof PRICE_BAND): boolean {
  if (!(refPrice > 0)) return false;
  const b = PRICE_BAND[exchange];
  // Làm tròn bước giá có thể lệch vài đồng -> nới 0,5%.
  return price > refPrice * (1 + b + 0.005) || price < refPrice * (1 - b - 0.005);
}
