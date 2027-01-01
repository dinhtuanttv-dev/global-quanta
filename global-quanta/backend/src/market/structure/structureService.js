// Cấu trúc thị trường đa khung (T4) — dịch vụ Gateway.
//   GET /api/market/structure3/:symbol   MTF v3 — Ngày · Tuần · Tháng (EMA21/50/100 · MA200, Dow, Minervini, Elliott, nền giá, quyết định
//                                        mô tả, kết quả kiểm định đặt trước MTF-v3). Thay endpoint v2 /structure/:symbol (đã gỡ cùng khung 1 giờ).
//   GET /api/market/structure-summary    Bản tóm tắt toàn universe (job scanStructure 15:47) để làm giàu bảng bộ lọc.
// Dữ liệu: SSI là nguồn chính — nến ngày = /ta-series (cùng chuỗi với biểu đồ, ghim đúng nến), nến 1 giờ = nến phút SSI IntradayOhlc
// gộp theo tiết, điều chỉnh như /ta-intraday. Kho nến 1 giờ + bản tóm tắt nằm trên Railway Volume; KV Supabase chỉ nhận
// MỘT bản tóm tắt nhỏ / ngày (dự phòng khởi động lạnh) -> không tăng băng thông Supabase/Neon đáng kể.
import * as Q from "../vendor/quantCore.mjs";
import { canonicalSymbol, isIndexSymbol, isValidSymbol } from "../normalizer.js";
import { ValidationError } from "../errors.js";
import { vnDate } from "../calendar.js";
import { createScreenerSeries } from "../strategies/screenerSeries.js";
import { createStructureDisk } from "./structureDisk.js";
import { STRUCTURE_VALIDATION } from "./validation.js";
import { STRUCTURE_VALIDATION_V3 as V3 } from "./validation3.js";
import { createStructureLedger } from "./ledger.js";
import { createMomentumLedger } from "./momentumLedger.js";
import { STEP_LEDGER_CATCH_UP, createStepLedger } from "./stepLedger.js";

export const STRUCTURE_SUMMARY_KV = "structure:summary";
const SUMMARY_FILE = "summary";
const BUY = new Set(["M1", "M2", "M3", "G3"]);
const BAND = { HOSE: 0.07, HSX: 0.07, HNX: 0.1, UPCOM: 0.15 };

const r2 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);
const px = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);

/** MTF v3 — tóm tắt một mã cho bảng bộ lọc: giai đoạn S1–S4, Dow ngày / tuần, xếp lớp EMA, thiết lập mô tả, nền giá. */
export function summary3(bars) {
  const a = Q.analyzeMtf3(bars), t = bars.length - 1, wi = a.ribbon.wIdx[t] ?? -1;
  const d = Q.decision3At(a, t), b = Q.base3At(a.D, t);
  return {
    st: a.D.stage.stage[t], age: a.D.stage.stageAge[t], tpl: a.D.stage.templateScore[t], dow: a.D.dow.state[t],
    ws: wi >= 0 ? a.W.stage.stage[wi] : null, wdow: wi >= 0 ? a.W.dow.state[wi] : null, ord: Number.isFinite(a.D.r.order[t]) ? a.D.r.order[t] : null,
    dec: d.state, setup: d.active, rr: d.plan ? d.plan.rr1 : null,
    base: b ? { p: b.pattern, ok: b.valid, fp: b.footprint, bk: b.breakout ? bars[b.breakout.index].date : null } : null,
  };
}

/** Bản tóm tắt một mã cho bảng bộ lọc (khung D + tuần đã đóng, + khung 1 giờ nếu kho có). */
export function summaryRow(ticker, m) {
  const d = m.tfs.D, t = d.bars.length - 1;
  const lastPat = d.patterns.map((p) => ({ p, s: Q.patternStatusAt(p, t) })).filter(({ s }) => s === "forming" || s === "confirmed").pop();
  const lastSig = d.signals[d.signals.length - 1];
  const sup = d.zones.filter((z) => z.role === "support").sort((a, b) => b.mid - a.mid)[0];
  const res = d.zones.filter((z) => z.role === "resistance").sort((a, b) => a.mid - b.mid)[0];
  return {
    t: ticker, asOf: d.bars[t].date, st: d.stage[t], prev: t > 0 ? d.stage[t - 1] : null, age: d.stageAge[t], ws: m.context.week, dow: d.dow[t],
    v: m.align.verdict, rule: m.align.rule, sc: m.checklist.buyScore, ss: m.checklist.sellScore,
    chg: t > 0 && d.stage[t] !== d.stage[t - 1],
    // v2: cờ quá đà khung ngày, R:R "nếu mua ở giá hiện tại" (khung ngày, cách của tài liệu)
    ext: d.ext[t] ?? 0, rr: d.rrNow ? { v: r2(d.rrNow.rr), ok: d.rrNow.ok } : null,
    pat: lastPat ? { type: lastPat.p.type, status: lastPat.s, ctx: lastPat.p.context, date: d.bars[lastPat.p.breakIndex ?? lastPat.p.confirmedIndex].date } : null,
    sig: lastSig && t - lastSig.index <= 5 ? { code: lastSig.code, date: d.bars[lastSig.index].date } : null,
    sup: sup ? px(sup.mid) : null, res: res ? px(res.mid) : null,
    trigL: px(m.scenarios[0]?.trigger), trigS: px(m.scenarios[1]?.trigger),
  };
}

export function createStructureService({ service, taSeries, corporateActions, now = Date.now, disk = createStructureDisk(), seriesSource = null, baseSteps = false, elliottAlive = false }) {
  const store = service.store;
  let summaryMemo = null; // { value, at }
  const ledger = createStructureLedger({ store: disk, now });
  const momentum = createMomentumLedger({ disk, now });
  const stepLedger = baseSteps ? createStepLedger({ disk, now }) : null; // T-258: cờ tắt thì không đụng gì

  async function dailyBars(symbol) {
    const r = await taSeries.get({ symbol, range: "5y", limit: 1300 });
    return { bars: (r.bars ?? []).filter((b) => b.close > 0), priceBasis: r.priceBasis, actions: (r.corporateActions ?? []).map((a) => ({ date: a.date, factor: a.factor })), warnings: r.warnings ?? [] };
  }

  /**
   * Nhãn bằng chứng (MTF v2, MTF-v2-prereg.md): V1 điểm vào L khung 1 giờ (kết luận đa khung) · V2 cổng R:R · V3 L khung ngày ·
   * V4 giai đoạn B tái tích lũy · V5 S khung ngày. verdictValidated = false -> giao diện dùng lời mô tả thay chữ MUA / BÁN.
   * Kèm thống kê lịch sử (mô tả) để giao diện cho thấy lợi suất thực của từng giai đoạn / cờ quá đà / vị trí mẫu.
   */
  function evidence(V) {
    const v = V.verdicts ?? {};
    const lab = (k) => (v[k] === "PASS" ? "ĐÃ KIỂM ĐỊNH" : V.status === "PENDING" ? "ĐANG KIỂM ĐỊNH" : "THỰC NGHIỆM");
    const cr = V.coneReport ? Object.entries(V.coneReport).map(([h, c]) => `${h} phiên ${Math.round((c.model?.coverage ?? 0) * 100)}%`).join(", ") : null;
    return {
      prereg: V.prereg, status: V.status, engine: V.engine ?? null, ranAt: V.ranAt ?? null, period: V.period ?? null, verdicts: v, summary: V.summary ?? null,
      verdictValidated: !!V.verdictValidated,
      coneNote: V.cone ? null : cr ? `Nón dự báo KHÔNG đạt kiểm định độ phủ 77–83% ngoài mẫu (${cr}) — không hiển thị.` : null,
      labels: {
        alignment: lab("V1"), rrGate: lab("V2"), entryDaily: lab("V3"), stageB: lab("V4"), sellSignal: lab("V5"),
        checklist: "THỰC NGHIỆM", patterns: "THỰC NGHIỆM", stageUp: "THỰC NGHIỆM", stageDown: "THỰC NGHIỆM",
      },
      history: V.stats ? { tests: V.stats, stageTable: V.stageTable ?? null, ext: V.ext ?? null, patternContext: V.patternContext ?? null, v1ByDayStage: V.v1ByDayStage ?? null } : null,
      previous: V.previous ? { prereg: V.previous.prereg, engine: V.previous.engine, ranAt: V.previous.ranAt, verdicts: V.previous.verdicts } : null,
    };
  }

  async function readSummary() {
    if (summaryMemo && now() - summaryMemo.at < 10 * 60_000) return summaryMemo.value;
    let value = await disk.readJson(SUMMARY_FILE);
    if (!value) { try { value = (await store.getKv(STRUCTURE_SUMMARY_KV))?.value ?? null; if (value) await disk.writeJson(SUMMARY_FILE, value); } catch { value = null; } }
    summaryMemo = { value, at: now() };
    return value;
  }

  /**
   * MTF v3 (MTF-v3-prereg.md) — Ngày · Tuần · Tháng, KHÔNG khung 1 giờ. Tuần / tháng gộp từ cùng chuỗi nến ngày của biểu đồ;
   * khung lớn chỉ dùng kỳ đã đóng. S1: dải EMA21 · EMA50 · EMA100 · MA200 từng khung + đồng thuận ba khung. S2: sóng xác nhận bằng
   * đóng cửa, Dow (đáy bảo vệ / đỉnh hồi, CHoCH / BOS), giai đoạn Minervini S1–S4, "chân dưới đổi theo chân trên". S3: hợp lưu
   * Elliott Pro (đếm ngày + tuần) × dải EMA (sóng 2 / 4 kết thúc trong dải, sóng 3 lồng sóng 3, mức vô hiệu so với đáy bảo vệ).
   * S4: nền giá Ngày / Tuần (VCP, nhịp co, KL cạn, pivot, phá vỡ, rũ bỏ, mô hình) + mức hỗ trợ / kháng cự ba khung.
   * S5: lớp quyết định MÔ TẢ — 4 thiết lập, 4 cổng cấm vào, kế hoạch cắt lỗ / mục tiêu / R:R ≥ 2, vào muộn.
   */
  async function analyze3(symbolRaw) {
    const symbol = canonicalSymbol(symbolRaw);
    if (!isValidSymbol(symbol)) throw new ValidationError("Mã chứng khoán không hợp lệ.");
    const daily = await dailyBars(symbol);
    if (daily.bars.length < 60) { const e = new Error(`${symbol} chưa đủ lịch sử nến ngày (${daily.bars.length} phiên).`); e.statusCode = 404; throw e; }
    const dBars = daily.bars.map((b) => ({ date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? 0 }));
    const doc = Q.buildStructure3(dBars, { window: 260, elliottAlive });
    return {
      ...doc, symbol, priceBasis: daily.priceBasis ?? null,
      evidence: {
        label: V3.verdictValidated ? "MỘT PHẦN ĐÃ KIỂM ĐỊNH" : "MÔ TẢ", note: V3.summary, prereg: V3.prereg, ranAt: V3.ranAt, verdicts: V3.verdicts,
        H: Object.fromEntries(Object.entries(V3.H).map(([k, v]) => [k, { verdict: v.verdict, q: v.q, IS: v.IS, OOS: v.OOS }])),
        stageTable: V3.stageTable, universe: V3.universe,
      },
    };
  }

  return {
    analyze3,
    summary: readSummary,
    ledgerStats: () => ledger.stats(),
    momentumStats: () => momentum.stats(),
    ledgerDates: () => ledger.dates(),
    momentumDates: () => momentum.dates(),
    /** Sổ sự kiện thang 4 bước; null khi cờ tắt hoặc chưa có. */
    stepLedger: async () => (stepLedger ? stepLedger.read() : null),
    cacheStats: () => disk.stats(),
    jobs: {
      /** 15:47 — v2 khung D (sổ M1) + MTF v3 Ngày · Tuần · Tháng cho toàn universe, dùng chung bộ nhớ đệm chuỗi của job bộ lọc 15:45 (không đọc thêm Supabase). */
      async scanStructure() {
        const t0 = now();
        const universe = (await store.getKv("scanner:universe"))?.value?.tickers ?? [];
        if (!universe.length) throw new Error("Chưa có universe.");
        const loadSeries = await (seriesSource ?? createScreenerSeries({ store, corporateActions })).prepare(universe.map((u) => u.ticker));
        const rows = [], skipped = [], entries = [], series = new Map(), elig = new Map(), stepFound = [];
        for (const { ticker, exchange } of universe) {
          try {
            const r = await loadSeries(ticker);
            const bars = (r?.bars ?? []).filter((b) => !b.partial && b.close > 0).map((b) => ({ date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? 0 }));
            if (bars.length < 260) { skipped.push(ticker); continue; }
            // v2 (khung ngày) giữ cho sổ M1 "đà tăng tiếp diễn" (định nghĩa đã đặt trước) + v3 (Ngày · Tuần · Tháng) cho bảng bộ lọc.
            const row = { ...summaryRow(ticker, Q.analyzeStructureMtf({ d: bars })), s3: summary3(bars) };
            // T-258: trạng thái thang 4 bước cho danh sách trong bảng Nền giá; hỏng riêng phần này thì các cột khác vẫn có.
            if (stepLedger && !isIndexSymbol(ticker)) {
              try {
                const ex = String(exchange ?? "").trim().toUpperCase() || null, st = Q.buildSteps(bars, { limit: BAND[ex] ?? null }), b4 = Q.stepRow(st);
                row.b4 = b4 ? { ...b4, s: px(b4.s), c: px(b4.c), x: px(b4.x), e: ex } : null;
                for (let i = Math.max(0, st.dates.length - STEP_LEDGER_CATCH_UP); i < st.dates.length; i++) for (const e of Q.stepEvents(st, i)) stepFound.push({ t: ticker, ...e, c: px(e.c), s: px(e.s) });
              } catch { row.b4 = null; }
            }
            rows.push(row);
            series.set(ticker, { open: bars.map((b) => b.open), close: bars.map((b) => b.close), idx: new Map(bars.map((b, i) => [b.date, i])) });
            // Đủ điều kiện cho sổ "đà tăng tiếp diễn" (MTF-momentum-prereg): giá ≥ 5.000đ, GTGD TB20 ≥ 5 tỷ (không phải chỉ số).
            const last20 = bars.slice(-20), val20 = last20.reduce((a, b) => a + b.close * (b.volume ?? 0), 0) / Math.max(1, last20.length);
            elig.set(ticker, !isIndexSymbol(ticker) && bars.at(-1).close >= 5000 && val20 >= 5e9);
            entries.push({ t: ticker, d: row.asOf, st: row.st, v: row.v, cone: null });
          } catch { skipped.push(ticker); }
          await new Promise((r) => setImmediate(r)); // nhường vòng lặp sự kiện: API vẫn phản hồi trong lúc quét
        }
        const asOf = rows.reduce((m, r) => (r.asOf > m ? r.asOf : m), "");
        let ledgerStats = null;
        try {
          if (asOf) await ledger.record(asOf, entries.filter((e) => e.d === asOf).map(({ d, ...e }) => e));
          ledgerStats = await ledger.score((t) => series.get(t) ?? null, asOf || vnDate(new Date(now())));
        } catch (e) { ledgerStats = { error: e.message }; }
        const transitions = rows.filter((r) => r.chg && r.asOf === asOf).map((r) => ({ t: r.t, from: r.prev, to: r.st, v: r.v }));
        let momentumStats = null;
        try {
          momentumStats = await momentum.update(asOf || null, rows.filter((r) => r.asOf === asOf).map((r) => ({ t: r.t, st: r.st, ext: r.ext, elig: !!elig.get(r.t) })), (t) => series.get(t) ?? null);
        } catch (e) { momentumStats = { error: e.message }; }
        let steps = null;
        if (stepLedger) { try { steps = await stepLedger.record(asOf || null, stepFound, Q.STEPS_VERSION); } catch (e) { steps = { error: e.message }; } }
        const ev = evidence(STRUCTURE_VALIDATION);
        const doc = { engine: Q.MTF_STRUCTURE_VERSION, generatedAt: new Date(now()).toISOString(), asOf, evidence: ev.labels, verdictValidated: ev.verdictValidated, rows, skipped, transitions, ledger: ledgerStats, momentum: momentumStats };
        const onDisk = await disk.writeJson(SUMMARY_FILE, doc);
        let kv = true;
        try { await store.setKv(STRUCTURE_SUMMARY_KV, doc); } catch { kv = false; }
        summaryMemo = { value: doc, at: now() };
        return { momentum: momentumStats?.error ?? { recorded: momentumStats?.recordedDays, scored: momentumStats?.scoredDays, on: momentumStats?.lastGroup }, symbols: rows.length, skipped: skipped.length, asOf, disk: onDisk, kv, transitions: transitions.length, ...(steps ? { steps } : {}), ledger: ledgerStats?.coverage ?? ledgerStats, ms: now() - t0 };
      },
      /** 15:40 — làm ấm kho nến 1 giờ cho rổ VN100 + VN30 (phiên đã đóng; lần đầu ~120 phiên / mã, sau đó 1 phiên / ngày). */
    },
  };
}

export const STRUCTURE_SCHEDULE = [{ name: "scanStructure", at: "15:47", tradingDayOnly: true }];
export { BUY as STRUCTURE_BUY_CODES };
