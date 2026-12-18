// Cổng 0 v0.4 — Bộ Lọc PHẦN 1 trên Gateway (đặc tả v0.4 mục 3.3).
//   GET /api/market/cong0-summary   Bản tóm tắt toàn universe: pha W1, giai đoạn mtf3, vùng điều chỉnh, sự kiện Granville v0.4,
//                                   mức phù hợp, cờ, đa khung Tháng · Tuần · Ngày. Job scanCong0 chạy 15:50, sau scanStructure (15:47).
//   GET /api/market/cong0/:symbol   Bản ghi đầy đủ một mã theo khuôn JSON mục 13 (đặc tả mục 3.1) — cùng nguồn nến với job quét để thẻ
//                                   chi tiết khớp bảng; đệm 60 giây khi đang giao dịch, 10 phút ngoài giờ (theo mẫu structure3).
// Lõi tính toán ở quant-core (src/lib/quant-core/cong0, đóng gói vào vendor/quantCore.mjs). Dịch vụ này chỉ nạp nến, gọi lõi và lưu
// MỘT tệp tóm tắt trên Railway Volume (cùng thư mục với tóm tắt cấu trúc), thêm một bản nhỏ vào KV làm dự phòng khởi động lạnh.
// Mọi nhãn chỉ MÔ TẢ cho tới khi qua Cổng 1 (evidence = "MO_TA"); không job nào ở đây chặn, ẩn hay hạ bậc mã của bộ lọc khác (AC-29).
import * as Q from "../vendor/quantCore.mjs";
import { createScreenerSeries } from "../strategies/screenerSeries.js";
import { createStructureDisk } from "../structure/structureDisk.js";
import { canonicalSymbol, isValidSymbol } from "../normalizer.js";
import { ValidationError } from "../errors.js";
import { LEDGER_TABLE } from "../strategies/signalTracking.js";

export const CONG0_SUMMARY_KV = "cong0:summary";
const SUMMARY_FILE = "cong0-summary";
export const EXCHANGES = new Set(["HOSE", "HNX", "UPCOM"]);
/** Đủ dữ liệu tối thiểu để máy pha ra khỏi P0: MA_N = 20 nến W1 + INIT_LOOKBACK_W1 ≈ 130 phiên; lấy 260 như job cấu trúc. */
export const MIN_BARS = 260;

/**
 * "Kết nối phần 2" của bảng phần 1 (giao diện mẫu, mục 3.3): bộ lọc phần 2 nào đang bắt mã — đọc ĐÚNG bản quét mà các bảng phần 2 đang hiện
 * (KV strategies:<id>, job scanStrategies 15:45), chỉ phía MUA như Golden SEPA đang đối chiếu chéo. Golden SEPA = danh sách SEPA (cùng lõi).
 * Bản quét khác ngày dữ liệu với Cổng 0 thì không tính (mục 3.3: "dữ liệu khác ngày" không tính Hợp lưu). Không đổi kết quả bộ lọc nào.
 */
const SEPA_SHOWN = new Set(["SẴN SÀNG MUA", "CẢNH BÁO MUA", "THEO DÕI"]);
const PRING_ACTIVE = new Set(["BREAKOUT", "CONFIRMED", "PULLBACK"]);
const PART2_PICK = {
  camslim: { keys: ["camslim"], pick: () => true },
  "base-breakout": { keys: ["base-breakout"], pick: () => true },
  convergence: { keys: ["convergence"], pick: (r) => r.side !== "sell" },
  sepa: { keys: ["sepa", "golden"], pick: (r) => SEPA_SHOWN.has(r.list) },
  patterns: { keys: ["pattern"], pick: (r) => (r.patterns ?? []).some((p) => p.dir === "bull" && PRING_ACTIVE.has(p.state)) },
};
export function part2Hits(docs, asOf) {
  const hits = new Map(), used = [], stale = [];
  for (const [id, { keys, pick }] of Object.entries(PART2_PICK)) {
    const doc = docs[id];
    if (!doc) continue;
    if (asOf && doc.dataAsOf && String(doc.dataAsOf).slice(0, 10) !== asOf) { stale.push(id); continue; }
    used.push(id);
    for (const r of doc.results ?? []) {
      if (!r?.ticker || !pick(r)) continue;
      const cur = hits.get(r.ticker) ?? [];
      for (const k of keys) if (!cur.includes(k)) cur.push(k);
      hits.set(r.ticker, cur);
    }
  }
  return { hits, used, stale };
}

/** Nến của Gateway -> nến Cổng 0 (giữ giá danh nghĩa và giá tham chiếu nếu nguồn có, để nhận kẹt trần / sàn — mục 4). */
export function toCong0Bars(bars, mark = null) {
  // Mã đã chuyển sàn (mark = { symbol, exchange, moved }): nến trước ngày hiệu lực ghi sàn nguồn để biên độ trần/sàn đúng sàn lúc đó.
  const m = mark?.moved?.get?.(mark.symbol);
  // Mã ngoài danh sách (không biết sàn hiện tại) mà có trong danh sách đã chuyển -> sàn hiện tại là sàn đích.
  const current = mark?.exchange ?? (m ? m.to : undefined);
  const prior = m && current && m.from !== current ? m : null;
  return bars.filter((b) => !b.partial && b.close > 0).map((b) => ({
    date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? 0,
    ...(b.closeNominal > 0 ? { closeNominal: b.closeNominal, highNominal: b.highNominal, lowNominal: b.lowNominal } : {}),
    ...(b.refPrice > 0 ? { refPrice: b.refPrice } : {}),
    ...(prior && b.date < prior.effective ? { exchange: prior.from } : {}),
  }));
}

/** Mã đã chuyển sàn theo lịch (KV exchange:moved do applyExchangeTransitions ghi) -> Map mã -> { from, effective }. Lỗi/chưa có -> rỗng. */
export async function loadMovedSymbols(store) {
  const out = new Map();
  try {
    const v = (await store.getKv("exchange:moved"))?.value ?? {};
    for (const [effective, t] of Object.entries(v)) for (const s of t?.symbols ?? []) out.set(s, { from: t.from, to: t.to, effective });
  } catch { /* không có danh sách -> như trước */ }
  return out;
}

/** Tài liệu tóm tắt Cổng 0 từ các dòng đã tính (dùng chung cho scanCong0 và scanPhaseStack). */
/**
 * BẤT THƯỜNG (Q-13) — bộ đếm dùng chung cho scanCong0 và scanPhaseStack. Ngoài tổng (so / nenW1, cách đo cũ), đếm thêm để theo dõi
 * đúng câu hỏi của Q-13 mà không đổi quy tắc v0.4:
 *   oCam      số nến theo từng ô cấm (P1>P4, P4>P6 …)
 *   dot       số ĐỢT: các tuần liên tiếp khớp cùng một ô gộp thành một (một chuyển bị cấm "muốn xảy ra")
 *   chuyen    số chuyển pha W1 thật (không tính INIT) — mẫu số của "5% số chuyển W1"
 *   truocMocKhoa  cùng các số đó chỉ trên tuần trước 01/01/2025 (tập phát triển; tập khóa từ 2025 không dùng để sửa ma trận)
 */
export const CONG0_LOCK_START = "2025-01-01";
export function newAnomalyAcc() {
  const part = () => ({ so: 0, nenW1: 0, dot: 0, chuyen: 0 });
  return { ...part(), oCam: {}, truocMocKhoa: part() };
}
export function addAnomalies(acc, a) {
  const wb = a.frames.w1.bars, dev = (w) => String(wb[w]?.date ?? "").slice(0, 10) < CONG0_LOCK_START;
  acc.so += a.phaseRun.anomalies.length; acc.nenW1 += wb.length;
  for (let w = 0; w < wb.length; w++) if (dev(w)) acc.truocMocKhoa.nenW1++;
  for (const t of a.phaseRun.transitions) {
    if (t.kind === "INIT") continue;
    acc.chuyen++; if (String(t.date).slice(0, 10) < CONG0_LOCK_START) acc.truocMocKhoa.chuyen++;
  }
  let prev = null;
  for (const x of a.phaseRun.anomalies) {
    acc.oCam[x.cell] = (acc.oCam[x.cell] ?? 0) + 1;
    const d = dev(x.w);
    if (d) acc.truocMocKhoa.so++;
    if (!(prev && prev.cell === x.cell && x.w === prev.w + 1)) { acc.dot++; if (d) acc.truocMocKhoa.dot++; }
    prev = x;
  }
  return acc;
}
const ratios = (p) => ({ ...p, tyLe: p.nenW1 ? p.so / p.nenW1 : null, tyLeDot: p.chuyen ? p.dot / p.chuyen : null });

export function cong0DocFrom({ rows, skipped, anomalies, cfgHash, now }) {
  const asOf = rows.reduce((m, r) => (r.asOf > m ? r.asOf : m), "");
  return {
    engine: "cong0", ruleVersion: Q.CONG0_RULE_VERSION, cfgHash, generatedAt: new Date(now).toISOString(), asOf,
    evidence: "MO_TA", rows, skipped, tuyenBo: Q.CONG0_TUYEN_BO,
    // Q-13: tỷ lệ chuyển pha bị cấm (BẤT THƯỜNG) trên số nến W1; > 5% trên tập phát triển thì sửa ma trận ở phiên bản quy tắc mới.
    // tyLe giữ nghĩa cũ (nến bất thường / nến W1); các trường còn lại là phân rã để đọc Q-13 (chỉ mô tả, không đổi quy tắc).
    batThuong: { ...ratios({ so: anomalies.so, nenW1: anomalies.nenW1, dot: anomalies.dot ?? 0, chuyen: anomalies.chuyen ?? 0 }),
      oCam: anomalies.oCam ?? {}, truocMocKhoa: anomalies.truocMocKhoa ? ratios(anomalies.truocMocKhoa) : null, mocKhoa: CONG0_LOCK_START },
  };
}

export function createCong0Service({ service, corporateActions, now = Date.now, disk = createStructureDisk(), seriesSource = null }) {
  const store = service.store;
  let memo = null; // { value, at }

  async function readSummary() {
    if (memo && now() - memo.at < 10 * 60_000) return memo.value;
    let value = await disk.readJson(SUMMARY_FILE);
    if (!value) { try { value = (await store.getKv(CONG0_SUMMARY_KV))?.value ?? null; if (value) await disk.writeJson(SUMMARY_FILE, value); } catch { value = null; } }
    memo = { value, at: now() };
    return value;
  }

  /** Một mã: bản ghi phiên cuối theo lược đồ mục 13 (+ dòng tóm tắt để thẻ chi tiết dùng cùng nghĩa với bảng phần 1). */
  async function analyze(symbolRaw) {
    const symbol = canonicalSymbol(symbolRaw);
    if (!isValidSymbol(symbol)) throw new ValidationError("Mã chứng khoán không hợp lệ.");
    const universe = (await store.getKv("scanner:universe"))?.value?.tickers ?? [];
    const exchange = universe.find((u) => u.ticker === symbol)?.exchange;
    const loadSeries = await (seriesSource ?? createScreenerSeries({ store, corporateActions })).prepare([symbol]);
    const bars = toCong0Bars((await loadSeries(symbol))?.bars ?? [], { symbol, exchange, moved: await loadMovedSymbols(store) });
    if (bars.length < MIN_BARS) { const e = new Error(`${symbol} chưa đủ lịch sử nến ngày cho Cổng 0 (${bars.length}/${MIN_BARS} phiên).`); e.statusCode = 404; throw e; }
    const a = Q.analyzeCong0(bars, { ma: symbol, exchange: EXCHANGES.has(exchange) ? exchange : undefined });
    return { record: a.latest(), summary: a.summary(), evidence: "MO_TA", ruleVersion: Q.CONG0_RULE_VERSION };
  }

  /** Kết nối phần 2: bộ lọc đang bắt mã + "Chờ mô hình" (có sự kiện mua Phù hợp gần đây nhưng không bộ lọc nào bắt). Chỉ mô tả, sửa doc tại chỗ. */
  async function attachPart2(doc) {
    const docs = {};
    for (const id of Object.keys(PART2_PICK)) { try { docs[id] = (await store.getKv(`strategies:${id}`))?.value ?? null; } catch { docs[id] = null; } }
    const p2 = part2Hits(docs, doc.asOf);
    const complete = p2.used.length === Object.keys(PART2_PICK).length;
    for (const r of doc.rows) {
      const boLoc = r.asOf === doc.asOf ? p2.hits.get(r.ma) ?? [] : [];
      r.ketNoi = { boLoc, choMoHinh: complete && r.asOf === doc.asOf ? Q.waitingForPattern(Q.part1FromSummary(r), boLoc.length > 0) : null };
    }
    doc.part2 = { used: p2.used, stale: p2.stale, complete };
    return doc;
  }

  /** Ghép Kết nối phần 2 rồi ghi bản tóm tắt (đĩa + KV dự phòng). Job gộp scanPhaseStack của cycle3d cũng gọi hàm này để Cổng 0 chỉ tính một lần mỗi mã
   *  và hai đường ghi ra cùng một kiểu tài liệu. */
  async function publish(doc) {
    await attachPart2(doc);
    const onDisk = await disk.writeJson(SUMMARY_FILE, doc);
    let kv = true;
    try { await store.setKv(CONG0_SUMMARY_KV, doc); } catch { kv = false; }
    memo = { value: doc, at: now() };
    return { disk: onDisk, kv };
  }

  return {
    summary: readSummary,
    analyze,
    publish,
    jobs: {
      /** 15:50 — Cổng 0 v0.4 cho toàn universe, dùng chung bộ nhớ đệm chuỗi của job bộ lọc (không đọc thêm Supabase). */
      async scanCong0() {
        const t0 = now();
        const universe = (await store.getKv("scanner:universe"))?.value?.tickers ?? [];
        if (!universe.length) throw new Error("Chưa có universe.");
        const loadSeries = await (seriesSource ?? createScreenerSeries({ store, corporateActions })).prepare(universe.map((u) => u.ticker));
        const moved = await loadMovedSymbols(store);
        const rows = [], skipped = [], anomalies = newAnomalyAcc();
        let cfgHash = null;
        for (const u of universe) {
          try {
            const r = await loadSeries(u.ticker);
            const bars = toCong0Bars(r?.bars ?? [], { symbol: u.ticker, exchange: u.exchange, moved });
            if (bars.length < MIN_BARS) { skipped.push(u.ticker); continue; }
            const a = Q.analyzeCong0(bars, { ma: u.ticker, exchange: EXCHANGES.has(u.exchange) ? u.exchange : undefined });
            cfgHash = a.cfgHash;
            const row = a.summary();
            if (row) rows.push(row); else skipped.push(u.ticker);
            addAnomalies(anomalies, a);
          } catch { skipped.push(u.ticker); }
          await new Promise((res) => setImmediate(res)); // nhường vòng lặp sự kiện: API vẫn phản hồi trong lúc quét
        }
        const doc = cong0DocFrom({ rows, skipped, anomalies, cfgHash, now: now() });
        const { disk: onDisk, kv } = await publish(doc);
        return { symbols: rows.length, skipped: skipped.length, asOf: doc.asOf, disk: onDisk, kv, batThuong: doc.batThuong.tyLe, ms: now() - t0 };
      },
    },
  };
}

export const CONG0_SCHEDULE = [{ name: "scanCong0", at: "15:50", tradingDayOnly: true }];

/** Tuyến GET /cong0-summary: 404 kèm thông báo khi chưa có bảng (job chưa chạy), không trả bảng rỗng. */
export function cong0SummaryHandler(getSummary) {
  return async (req, res) => {
    const doc = await getSummary();
    if (!doc) { res.status(404).json({ error: "Chưa có bản tóm tắt Cổng 0 — Gateway đang dựng (job scanCong0 15:50, hoặc lượt bù khi khởi động / 06:30 / 18:30)." }); return; }
    res.set("Cache-Control", "public, max-age=300");
    res.json(doc);
  };
}

/** Tuyến GET /cong0/:symbol: kiểm mã trước, đệm theo mẫu structure3 (60 giây trong phiên, 10 phút ngoài giờ). */
export function cong0SymbolHandler({ analyze, cacheWrap, live }) {
  return async (req, res) => {
    const symbol = String(req.params.symbol || "").toUpperCase();
    if (!/^[A-Z0-9]{3,10}$/.test(symbol)) { res.status(400).json({ error: "Mã không hợp lệ." }); return; }
    const isLive = live();
    const data = await cacheWrap(`cong0:${symbol}`, isLive ? 60_000 : 10 * 60_000, () => analyze(symbol));
    res.set("Cache-Control", isLive ? "private, max-age=30" : "private, max-age=300");
    res.json(data);
  };
}

/**
 * H-JOIN (Cổng 1): lịch sử tín hiệu phía MUA của các bộ lọc phần 2 từ sổ market_signal_ledger (signalTracking.js).
 * Trả dòng thô {symbol, signal_date, signal, direction}; quant-core part2FromLedger ánh xạ sang bộ lọc. Chỉ ĐỌC — không job nào gọi hàm này
 * cho tới khi chạy Cổng 1 chính thức (chờ chủ dự án chốt bảng 8.1 và tham số còn mở).
 */
export async function loadPart2History(store, { from = "2000-01-01", to = "9999-12-31" } = {}) {
  const rows = await store.selectRows(LEDGER_TABLE, { gte: { signal_date: from }, lte: { signal_date: to } });
  return (rows ?? [])
    .filter((r) => typeof r?.signal === "string" && r.signal.startsWith("SCR_"))
    .map((r) => ({ symbol: r.symbol, signal_date: String(r.signal_date).slice(0, 10), signal: r.signal, direction: r.direction ?? null }));
}
