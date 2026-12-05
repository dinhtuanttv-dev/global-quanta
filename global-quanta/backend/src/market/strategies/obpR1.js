// SM2 · OBP-r1 (docs/smc-ob-probability/01_PREREG_OBP-r1.md): chạy kiểm định xác suất OB giữ vùng MỘT lần trên Gateway.
// Khoá: KV `prereg:obp-r1`. Đã có kết quả -> KHÔNG BAO GIỜ chạy lại (mọi định nghĩa mới là OBP-r2 với prereg mới).
// Chỉ đọc kho nến (screenerSeries), xử lý từng mã rồi bỏ nến (RAM nhỏ). Báo cáo phụ §6 chỉ mô tả.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildObRecords, baseRates, obProbability, scoreObp, OBP_ENGINE, OBP_SPLIT, OBP_HP } from "../vendor/quantCore.mjs";

export const OBP_R1_KV = "prereg:obp-r1";
export const OBP_R1_RUNNING_KV = "prereg:obp-r1:running";
export const OBP_R1_HISTORY_DAYS = 1500; // phủ từ đầu lịch sử có (06/2023)
const ROUND_TRIP_COST = 0.006; // phí 0,15% + trượt 0,1% mỗi chiều + thuế 0,1% (như backtest bộ lọc) — chỉ báo cáo phụ
const HOLD_DAYS = 10;

const VENDOR = fileURLToPath(new URL("../vendor/quantCore.mjs", import.meta.url));
export const engineHash = () => createHash("sha256").update(readFileSync(VENDOR, "utf8").replace(/\r\n/g, "\n")).digest("hex");

const day = (d) => String(d).slice(0, 10);
const quarter = (d) => `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;
const r4 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4);

/** Chuẩn hoá nến giống runTechnicalFilters + chỉ phiên đã đóng trước ngày chạy, ngày YYYY-MM-DD. */
export function cleanBars(raw, beforeDate) {
  const out = [];
  for (const b of raw ?? []) {
    if (b.partial || !(b.open > 0 && b.high > 0 && b.low > 0 && b.close > 0)) continue;
    const date = day(b.date);
    if (!(date < beforeDate)) continue;
    if (out.length && !(date > out[out.length - 1].date)) continue; // trùng / lùi ngày -> bỏ
    out.push({ date, open: b.open, high: Math.max(b.high, b.open, b.close), low: Math.min(b.low, b.open, b.close), close: b.close, volume: Math.max(0, Number(b.volume) || 0) });
  }
  return out;
}

/** Lợi nhuận 10 phiên mua ở giá mở cửa sau nến tương tác đầu (OB tăng), ròng phí — báo cáo phụ §6. */
function touchReturn(bars, rec) {
  const k = rec.outcome.touchIndex;
  if (rec.dir !== "bullish" || k == null || k + HOLD_DAYS > bars.length - 1) return null;
  return bars[k + HOLD_DAYS].close / bars[k + 1].open - 1 - ROUND_TRIP_COST; // vào mở cửa k+1, ra đóng cửa k+10
}

/**
 * Chạy OBP-r1. `loadSeries(symbol)` -> { bars }. Trả về tài liệu kết quả (chưa ghi KV).
 */
export async function computeObpR1({ tickers, loadSeries, today, log = console }) {
  const snap = createHash("sha256");
  const bySymbol = new Map();
  const returns = new Map(); // key symbol|t|dir -> lợi nhuận 10 phiên
  const skipped = [];
  let first = null;
  let last = null;
  for (const symbol of [...tickers].sort()) {
    let bars;
    try {
      bars = cleanBars((await loadSeries(symbol))?.bars, today);
    } catch (e) {
      skipped.push({ symbol, reason: e instanceof Error ? e.message : String(e) });
      continue;
    }
    if (!bars.length) { skipped.push({ symbol, reason: "NO_BARS" }); continue; }
    snap.update(symbol + "\n" + bars.map((b) => `${b.date},${b.open},${b.high},${b.low},${b.close},${b.volume}`).join("\n") + "\n");
    if (!first || bars[0].date < first) first = bars[0].date;
    if (!last || bars[bars.length - 1].date > last) last = bars[bars.length - 1].date;
    let recs;
    try { recs = buildObRecords(symbol, bars); } catch (e) { skipped.push({ symbol, reason: e instanceof Error ? e.message : String(e) }); continue; }
    bySymbol.set(symbol, recs);
    for (const r of recs) { const x = touchReturn(bars, r); if (x != null) returns.set(`${symbol}|${r.t}|${r.dir}`, x); }
  }
  log.log?.(`[obp-r1] ${bySymbol.size} mã, bỏ qua ${skipped.length}, nến ${first} → ${last}`);

  const verdict = scoreObp(bySymbol, OBP_SPLIT);

  // ---- Báo cáo phụ §6 (chỉ mô tả) ----
  const all = [...bySymbol.values()].flat();
  const rates = baseRates(all, OBP_SPLIT);
  const counts = {};
  const bump = (period, cellKey, kind) => {
    const k = `${period}|${cellKey}`;
    counts[k] ??= { HOLD: 0, BREAK: 0, NO_TOUCH: 0, EXPIRED: 0, CENSORED: 0 };
    counts[k][kind]++;
  };
  const sources = {};
  const bins = Array.from({ length: 5 }, () => ({ n: 0, sumP: 0, hold: 0 }));
  const byQuarter = {};
  let hpWithNoHistory = 0;
  const hpSymbols = new Set();
  const ret = { hp: [], other: [] };
  for (const [symbol, recs] of bySymbol) {
    for (const r of recs) {
      const cell = `D${+r.cell.d}V${+r.cell.v}${r.cell.kind}`;
      bump(r.date < OBP_SPLIT ? "IS" : "OOS", cell, r.outcome.kind);
      if (r.date < OBP_SPLIT || !r.followUpOk) continue;
      const pr = obProbability(r, recs, rates);
      const x = returns.get(`${symbol}|${r.t}|${r.dir}`);
      if (x != null && pr.p != null) (pr.hp ? ret.hp : ret.other).push(x);
      if (r.outcome.y == null || pr.p == null) continue;
      sources[pr.source] = (sources[pr.source] ?? 0) + 1;
      const b = bins[Math.min(4, Math.floor(pr.p * 5))];
      b.n++; b.sumP += pr.p; b.hold += r.outcome.y;
      const q = (byQuarter[quarter(r.date)] ??= { n: 0, hold: 0, bs: 0, bsRef: 0 });
      q.n++; q.hold += r.outcome.y; q.bs += (pr.p - r.outcome.y) ** 2; q.bsRef += (rates.r0 - r.outcome.y) ** 2;
      if (pr.hp) { hpSymbols.add(symbol); if (pr.g + pr.h === 0) hpWithNoHistory++; }
    }
  }
  const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
  const cellBase = Object.fromEntries(Object.entries(rates.cells).map(([k, v]) => [k, { n: v.n, hold: v.hold, rate: r4(v.hold / v.n) }]));

  return {
    rule: "OBP-r1",
    engine: OBP_ENGINE,
    engineHash: engineHash(),
    runAt: new Date().toISOString(),
    trials: 1,
    data: {
      source: "screenerSeries (nến Ngày điều chỉnh, kho Gateway)",
      firstDate: first, lastDate: last, tickers: bySymbol.size, tickerList: [...bySymbol.keys()],
      skipped, snapshotHash: snap.digest("hex"), records: all.length,
    },
    verdict: {
      ...verdict,
      r0: r4(verdict.r0), holdRate: r4(verdict.holdRate), skill: r4(verdict.skill), hpHoldRate: r4(verdict.hpHoldRate),
      skillCi: verdict.skillCi && { lo: r4(verdict.skillCi.lo), hi: r4(verdict.skillCi.hi), undefinedDraws: verdict.skillCi.undefinedDraws },
      calib: verdict.calib && { a: r4(verdict.calib.a), b: r4(verdict.calib.b) },
    },
    descriptive: {
      baseSet: { before: OBP_SPLIT, n: rates.n, hold: rates.hold, r0: r4(rates.r0), cells: cellBase },
      counts,
      priorSources: sources,
      hp: { threshold: OBP_HP, symbols: hpSymbols.size, withNoHistory: hpWithNoHistory },
      calibrationBins: bins.map((b, i) => ({ range: `${i * 20}–${(i + 1) * 20}%`, n: b.n, meanP: r4(b.n ? b.sumP / b.n : null), holdRate: r4(b.n ? b.hold / b.n : null) })),
      byQuarter: Object.fromEntries(Object.entries(byQuarter).sort().map(([k, q]) => [k, { n: q.n, holdRate: r4(q.hold / q.n), skill: r4(q.bsRef > 0 ? 1 - q.bs / q.bsRef : null) }])),
      touchReturn10d: { note: "OB tăng, mua mở cửa sau nến tương tác đầu, giữ 10 phiên, ròng 0,6% — CHỈ MÔ TẢ", hp: { n: ret.hp.length, mean: r4(mean(ret.hp)) }, other: { n: ret.other.length, mean: r4(mean(ret.other)) } },
    },
  };
}

/**
 * Chạy một lần: đã có kết quả -> trả lại, không chạy. Đang chạy (cờ < 2 giờ) -> không chạy trùng.
 * Cờ chạy dở do sập tiến trình (chưa ra kết quả nào, tức chưa "nhìn" kết quả) -> cho chạy lại, ghi số lần thử.
 */
export async function runObpR1Once({ store, tickersOf, prepareSeries, today, log = console, now = Date.now }) {
  const done = (await store.getKv(OBP_R1_KV))?.value;
  if (done) return { ran: false, reason: "ALREADY_DONE", result: done };
  const running = (await store.getKv(OBP_R1_RUNNING_KV))?.value;
  if (running && now() - Date.parse(running.startedAt) < 2 * 3600_000) return { ran: false, reason: "RUNNING" };
  const attempt = (running?.attempt ?? 0) + 1;
  await store.setKv(OBP_R1_RUNNING_KV, { startedAt: new Date(now()).toISOString(), attempt });
  const tickers = await tickersOf();
  if (!tickers.length) throw new Error("Chưa có universe.");
  const loadSeries = await prepareSeries(tickers);
  const result = await computeObpR1({ tickers, loadSeries, today, log });
  result.attempt = attempt;
  if ((await store.getKv(OBP_R1_KV))?.value) return { ran: false, reason: "ALREADY_DONE" }; // phòng hai tiến trình
  await store.setKv(OBP_R1_KV, result);
  log.log?.(`[obp-r1] XONG: ${result.verdict.pass ? "ĐẠT" : "KHÔNG ĐẠT"} ${JSON.stringify(result.verdict.criteria)} n=${result.verdict.n}`);
  return { ran: true, result };
}
