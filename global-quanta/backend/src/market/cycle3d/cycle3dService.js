// Cycle3D v1.3 — lớp pha thống nhất trên Gateway (tài liệu tích hợp mục 10–11). Chỉ chạy khi FEATURE_CYCLE3D bật (featureFlags.js).
//   GET /api/market/cycle3d-summary   Bản tóm tắt toàn universe: năm trường phái khung W, nhãn đồng thuận, cờ, buyCap, mức bằng chứng.
//   Job gộp scanPhaseStack 15:50 THAY scanCong0: nạp nến MỘT lần mỗi mã, tính Cổng 0 MỘT lần, đưa bản Cổng 0 đó vào cycle3d,
//   rồi ghi cả hai bản tóm tắt (Cổng 0 chỉ khi FEATURE_CONG0 cũng bật). Mỗi mã xử lý xong là bỏ nến và bản phân tích (RAM phẳng).
// Mọi nhãn MÔ TẢ cho tới khi các giả thuyết C3D/H-ENS-* ĐẠT trên tập khóa (validation/registry). Không job nào ở đây chặn hay hạ bậc
// mã của bộ lọc khác; buyCap chỉ là thông tin đi kèm, không bao giờ nâng mức phù hợp của Cổng 0.
import * as Q from "../vendor/quantCore.mjs";
import { createScreenerSeries, MEMO_DAYS } from "../strategies/screenerSeries.js";
import { addDays } from "../util.js";
import { createStructureDisk } from "../structure/structureDisk.js";
import { toCong0Bars, loadMovedSymbols, cong0DocFrom, addAnomalies, newAnomalyAcc, EXCHANGES, MIN_BARS } from "../cong0/cong0Service.js";

export const CYCLE3D_SUMMARY_KV = "cycle3d:summary";
const SUMMARY_FILE = "cycle3d-summary";
const LECH_WEEKS = 52;
const HISTORY_YIELD_W = 8;
/** Lớp cấu trúc (FEATURE_CYCLE3D_PHA): số phiên VN-Index nạp để tính RS Mansfield (52 tuần trung bình + 104 tuần hiển thị). */
const INDEX_LIMIT = 1500;
// Chi tiết một mã: 1096 ngày như main. FEATURE_CYCLE3D_PHA bật thì nạp 5 năm (MEMO_DAYS) cho lớp cấu trúc: thứ hạng giá so MA150 cần 756 phiên
// và số tuần trong giai đoạn không bị cắt ở đầu cửa sổ; phần tính của main (quỹ đạo, phiếu, lịch sử tuần) vẫn chỉ dùng 1096 ngày cuối.
const DETAIL_DAYS = 1096, STRUCTURE_DAYS = MEMO_DAYS;

const weekKey = (date) => { const t = new Date(`${date.slice(0, 10)}T00:00:00Z`); return new Date(t.getTime() - ((t.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); };

/** Lịch sử cờ LECH_NGUOC theo tuần đã đóng: thêm một ô khi sang tuần mới, ghi đè ô cuối nếu cùng tuần. Giữ 52 ô. */
/** Lịch sử của các tuần TRƯỚC tuần đang đánh giá. Job chạy mỗi ngày giao dịch, nên ô cuối có thể là của chính tuần đang đánh giá (lần chạy hôm qua);
 *  bỏ ô đó để cờ của tuần này không bị đếm hai lần khi analyzeCycle3d nối thêm cờ hiện tại. */
export function priorLech(entries, curWeekDate) {
  const h = Array.isArray(entries) ? entries : [];
  const key = curWeekDate ? weekKey(curWeekDate) : null;
  return h.filter((x) => !key || x.w < key).map((x) => !!x.l);
}

export function pushLech(prev, wDate, lech) {
  const h = Array.isArray(prev) ? prev.slice() : [];
  if (!wDate) return h;
  if (h.length && h[h.length - 1].w === wDate) h[h.length - 1] = { w: wDate, l: !!lech }; else h.push({ w: wDate, l: !!lech });
  return h.slice(-LECH_WEEKS);
}

export function createCycle3dService({ service, corporateActions, cong0 = null, features = { cong0: false, cycle3d: true }, now = Date.now,
  disk = createStructureDisk(), seriesSource = null, schools = undefined, warnMs = 60_000, warnHeapMb = 350, phaSymbols = undefined, log = console }) {
  const store = service.store;
  let memo = null;

  async function readSummary() {
    if (memo && now() - memo.at < 10 * 60_000) return memo.value;
    let value = await disk.readJson(SUMMARY_FILE);
    if (!value) { try { value = (await store.getKv(CYCLE3D_SUMMARY_KV))?.value ?? null; if (value) await disk.writeJson(SUMMARY_FILE, value); } catch { value = null; } }
    memo = { value, at: now() };
    return value;
  }

  // Lớp cấu trúc cần VN-Index để tính RS. Nạp một lần mỗi 10 phút; lỗi thì RS bị bỏ (điều kiện RS không tính vào tử và mẫu).
  let indexMemo = null;
  async function indexBars() {
    if (indexMemo && now() - indexMemo.at < 10 * 60_000) return indexMemo.value;
    let value = null;
    try {
      const r = await service.getOhlcv?.({ symbol: "VNINDEX", limit: INDEX_LIMIT });
      const bars = (r?.bars ?? []).filter((b) => !b.partial && b.close > 0);
      value = bars.length ? toCong0Bars(bars) : null;
    } catch (e) { log.warn?.(`[cycle3d] VN-Index cho lớp cấu trúc: ${e?.message ?? e}`); value = null; }
    indexMemo = { value, at: now() };
    return value;
  }

  // Chi tiết một mã cho bảng 3D (GET /api/market/cycle3d/:symbol): tính theo yêu cầu, nhớ 30 mã gần nhất trong 10 phút.
  const detailMemo = new Map();
  // Yêu cầu cùng mã đến khi bản đầu còn đang tính (nhiều người mở tab cùng lúc) dùng chung một lần tính, không tính lại song song.
  const detailInflight = new Map();
  async function detail(symbol) {
    const ma = String(symbol ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9]{2,10}$/.test(ma)) return null;
    const hit = detailMemo.get(ma);
    if (hit && now() - hit.at < 10 * 60_000) return hit.value;
    const running = detailInflight.get(ma);
    if (running) return running;
    const p = computeDetail(ma).finally(() => detailInflight.delete(ma));
    detailInflight.set(ma, p);
    return p;
  }
  async function computeDetail(ma) {
    // Lớp cấu trúc chỉ cho mã trong FEATURE_CYCLE3D_PHA_SYMBOLS khi danh sách được đặt (bật dần); mã khác y như công tắc tắt.
    const pha = !!features.cycle3dPha && (!phaSymbols || phaSymbols.has(ma));
    const long = pha;
    const load = await (seriesSource ?? createScreenerSeries(long ? { store, corporateActions, historyDays: STRUCTURE_DAYS } : { store, corporateActions })).prepare([ma]);
    const r = await load(ma);
    const exU = ((await store.getKv("scanner:universe"))?.value?.tickers ?? []).find((u) => u.ticker === ma)?.exchange;
    const all = toCong0Bars(r?.bars ?? [], { symbol: ma, exchange: exU, moved: await loadMovedSymbols(store) });
    let bars = all;
    if (long && all.length) {
      // Cắt về đúng cửa sổ 1096 ngày của main (tính từ ngày dữ liệu cuối của thị trường, như createScreenerSeries): chuỗi điều chỉnh cắt từ bản dài
      // trùng bản ngắn trên phần chồng lấn, nên quỹ đạo, phiếu và lịch sử tuần y như khi công tắc tắt.
      let to = null;
      try { to = (await store.getMarketDailyDates?.())?.at?.(-1) ?? null; } catch { to = null; }
      const from = addDays(to ?? all[all.length - 1].date, -DETAIL_DAYS);
      bars = all.filter((b) => b.date >= from);
    }
    if (bars.length < MIN_BARS) return null;
    const prev = await readSummary();
    const trajectory = Q.trajectory3d(bars, { weeks: 104 });
    const hist = priorLech(prev?.lechHistory?.[ma], trajectory.lastClosed);
    const ex = ((await store.getKv("scanner:universe"))?.value?.tickers ?? []).find((u) => u.ticker === ma)?.exchange;
    const exchange = EXCHANGES.has(ex) ? ex : undefined;
    // Cổng 0 tính MỘT lần rồi dùng chung cho bản ghi hiện tại và lịch sử tuần (nhân quả: lịch sử đọc đúng phiên của từng tuần).
    let c0 = null;
    try { c0 = Q.analyzeCong0(bars, { ma, exchange }); } catch { c0 = null; }
    const rec = Q.analyzeCycle3d({ symbol: ma, daily: bars, lechHistory: hist, schools, exchange, cong0: c0 });
    // Lịch sử trạng thái 104 tuần để tô màu bảng 3D theo đồng thuận / từng trường phái (~0,35 s mỗi mã, nhớ cùng chi tiết). Lỗi thì gửi mảng rỗng:
    // giao diện quay về tô màu theo vị trí giá, phần còn lại vẫn chạy.
    // Tính từng tuần và nhường vòng lặp sự kiện sau mỗi HISTORY_YIELD_W tuần: trên Railway cả 104 tuần mất hơn 1 s CPU,
    // nếu tính một mạch thì API và luồng giá trực tiếp phải chờ.
    let history = [];
    try {
      let k = 0;
      for (const w of Q.cycle3dHistoryIter(bars, { symbol: ma, weeks: 104, cong0: c0, exchange, schools })) {
        history.push(w);
        if (++k % HISTORY_YIELD_W === 0) await new Promise((res) => setImmediate(res));
      }
    } catch (e) { log.warn?.(`[cycle3d] lịch sử tuần ${ma}: ${e?.message ?? e}`); history = []; }
    // Lớp cấu trúc (lõi v1.2: 11 pha con, vùng củng cố, kịch bản, trục Y cấu trúc / Z động lượng). Chỉ khi FEATURE_CYCLE3D_PHA bật;
    // tắt thì không có trường `structure` và chi tiết y như main. Lỗi thì bỏ trường, phần còn lại vẫn gửi.
    let structure;
    if (pha) {
      try {
        structure = Q.cycle3dStructureView({ symbol: ma, daily: all, index: (await indexBars()) ?? undefined, exchange, weeks: 104, lastClosed: trajectory.lastClosed }) ?? undefined;
      } catch (e) { log.warn?.(`[cycle3d] lớp cấu trúc ${ma}: ${e?.message ?? e}`); structure = undefined; }
    }
    // Chỉ gửi phần giao diện cần: không gửi nến ngày, không gửi hash đầu vào. Quỹ đạo có OHLC tuần để vẽ nến đồng bộ.
    const value = { symbol: rec.symbol, asOf: rec.asOf, ruleVersion: rec.ruleVersion, cfgHash: rec.cfgHash, views: rec.views, ensemble: rec.ensemble, statuses: rec.statuses,
      row: Q.cycle3dSummaryRow(rec), trajectory, history, ...(structure ? { structure } : {}) };
    detailMemo.set(ma, { value, at: now() });
    if (detailMemo.size > 30) detailMemo.delete(detailMemo.keys().next().value);
    return value;
  }

  return {
    summary: readSummary,
    detail,
    jobs: {
      /** 15:50 — Cổng 0 + cycle3d trong một vòng quét. Thời gian từng trường phái được cộng dồn để theo dõi chi phí. */
      async scanPhaseStack() {
        const t0 = now();
        const universe = (await store.getKv("scanner:universe"))?.value?.tickers ?? [];
        if (!universe.length) throw new Error("Chưa có universe.");
        const prev = await readSummary();
        const prevLech = prev?.lechHistory ?? {};
        const loadSeries = await (seriesSource ?? createScreenerSeries({ store, corporateActions })).prepare(universe.map((u) => u.ticker));
        const moved = await loadMovedSymbols(store);
        const rows = [], c0rows = [], c0skipped = [], skipped = [], errors = [], anomalies = newAnomalyAcc(), lechHistory = {};
        const ms = { cong0: 0, weinstein: 0, wyckoff: 0, timeCycle: 0, elliott: 0 };
        let c0Hash = null, heapPeak = 0;
        for (const u of universe) {
          let c0Done = false;
          try {
            const r = await loadSeries(u.ticker);
            const bars = toCong0Bars(r?.bars ?? [], { symbol: u.ticker, exchange: u.exchange, moved });
            if (bars.length < MIN_BARS) { skipped.push(u.ticker); c0skipped.push(u.ticker); continue; }
            const tc = now();
            const exchange = EXCHANGES.has(u.exchange) ? u.exchange : undefined;
            let a = null;
            // Cùng thứ tự và cùng điều kiện bỏ qua với scanCong0, để bản Cổng 0 hai đường ghi ra trùng nhau.
            try {
              a = Q.analyzeCong0(bars, { ma: u.ticker, exchange });
              c0Hash = a.cfgHash;
              const row = a.summary();
              if (row) c0rows.push(row); else c0skipped.push(u.ticker);
              addAnomalies(anomalies, a);
            } catch { c0skipped.push(u.ticker); }
            c0Done = true;
            ms.cong0 += now() - tc;
            const hist = priorLech(prevLech[u.ticker], Q.trajectory3d(bars, { weeks: 1 }).lastClosed);
            const rec = Q.analyzeCycle3d({ symbol: u.ticker, daily: bars, cong0: a, exchange, lechHistory: hist, schools });
            for (const [k, v] of Object.entries(rec.timingsMs ?? {})) if (k !== "cong0") ms[k] = (ms[k] ?? 0) + v;
            const wDate = rec.views.W.find((v) => v.school === "cong0")?.barDate ?? rec.views.W.find((v) => v.barDate)?.barDate ?? null;
            lechHistory[u.ticker] = pushLech(prevLech[u.ticker], wDate ? weekKey(wDate) : null, rec.ensemble.flags.includes("LECH_NGUOC"));
            rows.push(Q.cycle3dSummaryRow(rec));
          } catch (e) { skipped.push(u.ticker); if (!c0Done) c0skipped.push(u.ticker); if (errors.length < 5) errors.push(`${u.ticker}: ${String(e?.message ?? e).slice(0, 120)}`); }
          const h = process.memoryUsage().heapUsed; if (h > heapPeak) heapPeak = h;
          await new Promise((res) => setImmediate(res)); // nhường vòng lặp sự kiện: API vẫn phản hồi trong lúc quét
        }
        const asOf = rows.reduce((m, r) => (r.asOf > m ? r.asOf : m), "");
        const tong = now() - t0, heapPeakMb = Math.round(heapPeak / 1048576);
        const canhBao = [];
        if (tong > warnMs) canhBao.push(`VONG_QUET_LAU:${tong}ms>${warnMs}ms`);
        if (heapPeakMb > warnHeapMb) canhBao.push(`HEAP_CAO:${heapPeakMb}MB>${warnHeapMb}MB`);
        if (canhBao.length) log.warn?.(`[cycle3d] ${canhBao.join(" · ")} (từng trường phái: ${JSON.stringify(ms)})`);
        const counts = rows.reduce((m, r) => ((m[r.nhan] = (m[r.nhan] ?? 0) + 1), m), {});
        const doc = {
          engine: "cycle3d", ruleVersion: Q.CYCLE3D_RULE_VERSION, cfgHash: Q.cycle3dConfigHash(), generatedAt: new Date(now()).toISOString(), asOf,
          evidence: "MO_TA", statuses: Q.cycle3dStatuses(), schools: schools ?? null, rows, skipped, counts, lechHistory, canhBao,
          tuyenBo: "Nhãn đồng thuận chỉ mô tả trạng thái của năm trường phái; chưa kiểm định trên tập khóa, không phải khuyến nghị mua bán.",
          chiPhi: { ms: { ...ms, tong }, heapPeakMb },
        };
        const onDisk = await disk.writeJson(SUMMARY_FILE, doc);
        let kv = true;
        try { const { lechHistory: _drop, ...small } = doc; await store.setKv(CYCLE3D_SUMMARY_KV, small); } catch { kv = false; }
        memo = { value: doc, at: now() };
        let cong0Out = null;
        if (features.cong0 && cong0?.publish) cong0Out = await cong0.publish(cong0DocFrom({ rows: c0rows, skipped: c0skipped, anomalies, cfgHash: c0Hash, now: now() }));
        if (errors.length) log.warn?.(`[cycle3d] ${errors.length} lỗi đầu: ${errors.join(" | ")}`);
        return { symbols: rows.length, skipped: skipped.length, asOf, disk: onDisk, kv, cong0: cong0Out, counts, ms: doc.chiPhi.ms, heapPeakMb, canhBao };
      },
    },
  };
}

export const CYCLE3D_SCHEDULE = [{ name: "scanPhaseStack", at: "15:50", tradingDayOnly: true }];
