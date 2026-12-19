// Sổ phiên đối soát PR 3 (FEATURE_FLOW_LEDGER, T-065, docs/dong-tien/04_SO_PHIEN.md mục 4).
// Mỗi mã mỗi phiên một dòng vẽ từ SỐ SÀN (market_daily): KL/GT khớp, thoả thuận, giá bình quân thật, khối ngoại, trần/sàn;
// tách pha (ATO / liên tục / ATC / PLO) từ nến phút theo giờ của sàn; ĐỐI SOÁT I1 (Σ nến phút ≈ KL khớp, lệch ≤ 1%) trước khi vẽ.
// Thiếu thì để trống (null), không ghi 0. Hàm dựng dòng là hàm thuần; job chỉ đọc nến phút / tick / market_daily rồi upsert.

import { FLOW_DEFS_VERSION, exchangeByDate, phaseVolumes } from "../flowDefs.js";
import { groupSessions } from "../scanner/intradayService.js";
import { groupTickRows } from "../scanner/tickFlowService.js";
import { summarizeSessions } from "./flowHistory.js";
import { KV } from "../scanner/scannerJobs.js";
import { lastCompletedSessionDate } from "../calendar.js";
import { mapLimit } from "../util.js";

export const LEDGER_TABLE = "market_session_ledger";
/** Ngưỡng đối soát I1: |Σ KL nến phút ÷ KL khớp sàn − 1| ≤ 1%. */
export const RECON_TOLERANCE = 0.01;
export const LEDGER_SESSIONS = 120;

const fin = (v) => (v === null || v === undefined || v === "" ? null : (Number.isFinite(Number(v)) ? Number(v) : null));

/** Đối soát I1: OK (✓, lệch ≤ 1%) · MISMATCH (⚠, không vẽ pha) · MISSING (∅, thiếu số sàn hoặc thiếu nến phút). */
export function reconcile(minuteVolume, matchVolume, tolerance = RECON_TOLERANCE) {
  if (!(matchVolume > 0) || !(minuteVolume > 0)) return { status: "MISSING", ratio: null };
  const ratio = minuteVolume / matchVolume - 1;
  return { status: Math.abs(ratio) <= tolerance + 1e-12 ? "OK" : "MISMATCH", ratio };
}

/**
 * Khối ngoại của phiên. market_daily lưu 0 khi nguồn không trả số ngoại (cột NOT NULL default 0), nên không phân biệt được
 * "không giao dịch" với "không có số". Quy ước: mua = bán = 0 cả KL lẫn GT và room null -> coi là THIẾU (null, nguồn 'MISSING').
 */
export function foreignOf(daily) {
  if (!daily) return { buyVal: null, sellVal: null, netVal: null, room: null, source: null };
  const room = fin(daily.foreignRoom);
  const vals = [daily.foreignBuyVol, daily.foreignSellVol, daily.foreignBuyVal, daily.foreignSellVal].map((v) => fin(v) ?? 0);
  if (vals.every((v) => v === 0) && room === null) return { buyVal: null, sellVal: null, netVal: null, room: null, source: "MISSING" };
  const buyVal = fin(daily.foreignBuyVal) ?? 0, sellVal = fin(daily.foreignSellVal) ?? 0;
  return { buyVal, sellVal, netVal: buyVal - sellVal, room, source: "MARKET_DAILY" };
}

/** Đóng cửa ở trần / sàn (giá danh nghĩa): kết quả giá bị chặn bởi biên độ. */
export function limitLockOf(daily) {
  const close = fin(daily?.close), ceiling = fin(daily?.ceiling), floor = fin(daily?.floor);
  if (!(close > 0)) return null;
  if (ceiling > 0 && close >= ceiling) return "CEILING";
  if (floor > 0 && close <= floor) return "FLOOR";
  return null;
}

/**
 * Một dòng sổ phiên (hàm thuần).
 * @param {{ symbol: string, date: string, bars: any[]|null, daily: any|null, exchange: string, flow?: any|null }} p
 *   flow: dòng sessionFlowRow ở chế độ sổ phiên (method, delta, bvcDelta) nếu có.
 */
export function buildLedgerRow({ symbol, date, bars, daily, exchange, flow = null }) {
  const ph = bars?.length ? phaseVolumes(bars, exchange, date) : null;
  const matchVolume = fin(daily?.volume);
  const matchValue = fin(daily?.value);
  const recon = reconcile(ph?.total ?? 0, matchVolume);
  const f = foreignOf(daily);
  return {
    symbol, trading_date: date, exchange, defs_version: FLOW_DEFS_VERSION,
    vol_ato: ph ? ph.ATO : null, vol_continuous: ph ? ph.LO : null, vol_atc: ph ? ph.ATC : null, vol_plo: ph ? ph.PLO : null, vol_other: ph ? ph.other : null,
    minute_volume: ph ? ph.total : null,
    match_volume: matchVolume, match_value: matchValue,
    deal_volume: daily ? fin(daily.dealVolume) : null, deal_value: daily ? fin(daily.dealValue) : null,
    vwap: matchVolume > 0 && matchValue > 0 ? matchValue / matchVolume : null,
    close: fin(daily?.close), ref_price: fin(daily?.refPrice), ceiling: fin(daily?.ceiling), floor: fin(daily?.floor),
    limit_lock: limitLockOf(daily),
    recon_ratio: recon.ratio, recon_status: recon.status,
    foreign_buy_val: f.buyVal, foreign_sell_val: f.sellVal, foreign_net_val: f.netVal, foreign_room: f.room, foreign_source: f.source,
    method: flow?.method ?? null, delta: fin(flow?.delta), bvc_delta: fin(flow?.bvcDelta),
    updated_at: new Date().toISOString(),
  };
}

/** Các dòng sổ phiên cho những phiên đã gom (groupSessions) của một mã. */
export function ledgerRowsFor(symbol, grouped, dailyRows, flowRows = []) {
  const dailyByDate = new Map((dailyRows ?? []).map((r) => [r.date, r]));
  const flowByDate = new Map((flowRows ?? []).map((f) => [f.date, f]));
  const exByDate = exchangeByDate(dailyRows, grouped.map((g) => g.date));
  return grouped.map((g) => buildLedgerRow({ symbol, date: g.date, bars: g.bars, daily: dailyByDate.get(g.date) ?? null, exchange: exByDate.get(g.date) ?? "HOSE", flow: flowByDate.get(g.date) ?? null }));
}

/** Tóm tắt đối soát của một lô dòng: tỷ lệ phiên đạt I1 (ghi số thật, mục tiêu ≥ 95%). */
export function reconSummary(rows) {
  const out = { rows: rows.length, ok: 0, mismatch: 0, missing: 0, okPct: null };
  for (const r of rows) {
    if (r.recon_status === "OK") out.ok++;
    else if (r.recon_status === "MISMATCH") out.mismatch++;
    else out.missing++;
  }
  const checked = out.ok + out.mismatch;
  out.okPct = checked ? Math.round((out.ok / checked) * 1000) / 10 : null;
  return out;
}

const heapMb = () => Math.round(process.memoryUsage().heapUsed / 1_048_576);

/**
 * Job nạp sổ phiên cho LEDGER_SESSIONS phiên gần nhất của các mã chưa đủ (ngoài giờ giao dịch, chỉ khi cờ bật).
 * Phiên mới hằng ngày do researchFlow ghi cùng lúc với market_flow_daily; job này chỉ lấp lịch sử, tối đa `maxSymbols` mã/lần.
 */
export function createSessionLedgerJobs(service, { now = Date.now, maxSymbols = () => Number(process.env.FLOW_LEDGER_BACKFILL_MAX) || 30 } = {}) {
  const store = service.store;
  async function backfill() {
    const provider = service.router?.providers?.ssiFcV2;
    if (!provider?.isConfigured?.()) throw new Error("Chưa cấu hình SSI FC Data cho nến phút.");
    const started = Date.now(), heap0 = heapMb();
    const tickers = (await store.getKv(KV.universe))?.value?.tickers ?? [];
    const symbols = [...tickers].sort((x, y) => (y.avgValue20 ?? 0) - (x.avgValue20 ?? 0)).map((t) => t.ticker);
    const lastClosed = lastCompletedSessionDate(new Date(now()));
    const dates = (await store.getMarketDailyDates()).filter((d) => d <= lastClosed).slice(-LEDGER_SESSIONS);
    if (!dates.length || !symbols.length) return { skipped: true, reason: "Chưa có universe hoặc dữ liệu ngày." };
    const have = new Map();
    for (const r of await store.selectRows(LEDGER_TABLE, { select: "symbol,trading_date", gte: { trading_date: dates[0] } })) {
      if (!have.has(r.symbol)) have.set(r.symbol, new Set());
      have.get(r.symbol).add(r.trading_date);
    }
    const todo = symbols.filter((s) => dates.some((d) => !have.get(s)?.has(d))).slice(0, maxSymbols());
    const written = [];
    let failed = 0;
    await mapLimit(todo, 2, async (symbol) => {
      const missing = dates.filter((d) => !have.get(symbol)?.has(d));
      try {
        const from = missing[0], to = missing.at(-1);
        const bars = from === to ? await provider.getIntradayOhlcv(symbol, from) : await provider.getIntradayRange(symbol, from, to);
        const wanted = new Set(missing);
        const grouped = groupSessions(bars).filter((g) => wanted.has(g.date));
        const daily = await store.getMarketDailyRange({ from, to, symbols: [symbol] });
        const ticks = typeof store.getTickFlowRange === "function" ? groupTickRows(await store.getTickFlowRange({ symbol, from, to })) : new Map();
        const refByDate = new Map(daily.filter((r) => r.refPrice > 0).map((r) => [r.date, r.refPrice]));
        const { flow } = summarizeSessions(grouped, { tickByDate: ticks, refByDate, exchangeByDate: exchangeByDate(daily, grouped.map((g) => g.date)) });
        const rows = ledgerRowsFor(symbol, grouped, daily, flow);
        if (rows.length) await store.upsertRows(LEDGER_TABLE, rows, "symbol,trading_date");
        written.push(...rows.map((r) => ({ recon_status: r.recon_status })));
      } catch (error) {
        failed++;
        console.warn(`[flow-ledger] backfill ${symbol}: ${error.message}`);
      }
    });
    return {
      symbols: todo.length, remaining: Math.max(0, symbols.filter((s) => dates.some((d) => !have.get(s)?.has(d))).length - todo.length), failed,
      recon: reconSummary(written), ms: Date.now() - started, heapDeltaMb: heapMb() - heap0, window: [dates[0], dates.at(-1)],
    };
  }
  return { flowLedgerBackfill: backfill };
}

export const FLOW_LEDGER_SCHEDULE = [{ name: "flowLedgerBackfill", at: "21:40", tradingDayOnly: false, timeoutMs: 2 * 3_600_000 }];
