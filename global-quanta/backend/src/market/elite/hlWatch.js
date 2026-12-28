// PZ-v2 — dịch vụ BẢNG THEO DÕI CHỜ NỀN của Elite HL. Mỗi phiên (trong lượt dựng quyết định cuối ngày):
//   1. đọc ảnh chụp trạng thái vị trí giá của phiên trước (KV elite:hl:watch:<ngày>),
//   2. chạy máy trạng thái pzStep cho mọi mã đạt tầng 1 của HL + mã đang giữ + mã còn trong bảng theo dõi,
//   3. KHOÁ ảnh chụp phiên này (không sửa về sau) và nối nhật ký chuyển trạng thái (elite:hl:watch:log, 400 phiên).
// Giai đoạn hiện tại CHỈ HIỂN THỊ: PZ_GATE = false -> danh mục chính thức, lệnh mua và sổ theo dõi tiến không đổi một dòng.
import { hlTradable } from "./eliteHl.js";
import { detectBox, PZ_RULES, PZ_STATES, PZ_STATE_VI, PZ_VERSION, PZ_WATCH, pzPublic, pzStep } from "./pricePosition.js";

/** Cổng chặn mua ngoài Vùng mua. CHỈ bật sau khi qua kiểm định PZ-r1 (đặc tả mục "Kiểm định trước khi bật cổng"). */
export const PZ_GATE = false;
export const PZ_KV = { snapshot: (d) => `elite:hl:watch:${d}`, index: "elite:hl:watch:index", log: "elite:hl:watch:log" };
const KEEP_SESSIONS = 400, MAX_TICKERS = 150, EXIT_SHOW_SESSIONS = 5, WARMUP_SESSIONS = 40, LOG_API_ENTRIES = 200;
const EXIT_TO_VI = { BUY_ZONE: "Về vùng mua", IN_BASE: "Về trong nền", FAILED: "Hỏng nền" };
const r4 = (x) => (typeof x === "number" && Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);

/** Nền cùng phiên từ tài liệu chiến lược: SEPA trước, Base Breakout v2 sau. Tài liệu khác ngày của bảng -> bỏ (không trộn hai phiên). */
export function basesFromStrategies({ sepa, baseBreakout }, date) {
  const out = new Map(), dates = { sepa: sepa?.dataAsOf ?? null, baseBreakout: baseBreakout?.dataAsOf ?? null };
  if (baseBreakout?.dataAsOf === date) for (const r of baseBreakout.results ?? []) {
    const m = r.metrics ?? {};
    if (m.basePivot > 0 && m.baseLow > 0) out.set(r.ticker, { source: "BASE_BREAKOUT", pivot: m.basePivot, stop: m.baseLow, status: r.status === "EXTENDED" ? "EXTENDED" : null });
  }
  if (sepa?.dataAsOf === date) for (const r of sepa.results ?? []) {
    const m = r.metrics ?? {};
    if (m.pivot > 0 && m.stop > 0) out.set(r.ticker, { source: "SEPA", pivot: m.pivot, stop: m.stop, status: r.status ?? null });
  }
  return { bases: out, dates, sameSession: { sepa: dates.sepa === date, baseBreakout: dates.baseBreakout === date } };
}

/**
 * @param deps.store          getKv / setKv
 * @param deps.ohlcBars       (tickers, to) -> Map(mã -> [{ date, open, high, low, close, volume }]) giá ĐIỀU CHỈNH, tăng dần
 * @param deps.strategyDocs   () -> { sepa, baseBreakout } (tài liệu chiến lược mới nhất)
 * @param deps.vnIndex        () -> [[ngày, đóng cửa]]
 */
export function createHlWatch({ store, ohlcBars, strategyDocs = async () => ({}), vnIndex = null, now = Date.now, log = console, cfg = PZ_RULES, exchanges = null }) {
  const kv = async (k) => { try { return (await store.getKv(k))?.value ?? null; } catch { return null; } };

  async function previous(date) {
    const dates = (await kv(PZ_KV.index))?.dates ?? [];
    const d = dates.filter((x) => x < date).at(-1);
    return d ? { date: d, snap: await kv(PZ_KV.snapshot(d)) } : null;
  }

  /**
   * @param date      phiên của bảng tín hiệu
   * @param tier1     Set mã đạt tầng 1 của HL phiên này
   * @param held      Set mã đang giữ VÀO phiên này (danh mục đã khoá của phiên trước)
   * @param exchangeOf (mã) -> "HOSE" | "HNX" | "UPCOM"
   */
  async function run({ date, tier1, held, exchangeOf = () => "HOSE", force = false }) {
    const existing = await kv(PZ_KV.snapshot(date));
    if (existing && !force) return existing;
    const prevSnap = await previous(date);
    const prevRecs = prevSnap?.snap?.records ?? {};
    // Theo dõi: tầng 1 + đang giữ + mã còn ở bảng theo dõi phiên trước (để đếm phiên rớt tầng 1 / hết hạn).
    const trackedAll = [...new Set([...held, ...tier1, ...Object.entries(prevRecs).filter(([, r]) => PZ_WATCH.has(r.state) || PZ_WATCH.has(r.resume?.state)).map(([t]) => t)])];
    const tracked = trackedAll.slice(0, MAX_TICKERS);
    let bars = new Map();
    try { bars = (await ohlcBars(tracked, date)) ?? new Map(); } catch (e) { log.warn?.(`[elite] PZ: không tải được giá OHLC (${e.message})`); }
    let docs = {};
    try { docs = (await strategyDocs()) ?? {}; } catch (e) { log.warn?.(`[elite] PZ: không đọc được tài liệu chiến lược (${e.message})`); }
    const { bases, dates: baseDates, sameSession } = basesFromStrategies(docs, date);
    let rsIdx = null;
    if (vnIndex) { try { rsIdx = new Map((await vnIndex()).filter((r) => r[1] > 0)); } catch { rsIdx = null; } }

    const records = {};
    for (const t of tracked) {
      // Nến lỗi (giá ≤ 0) bị loại TRƯỚC khi tính — sự cố 13/11/2026: nến VN-Index có khối lượng nhưng giá = 0.
      const b = (bars.get(t) ?? []).filter((x) => x.date <= date && x.close > 0 && x.high > 0 && x.low > 0);
      const base = bases.get(t) ?? (b.length ? detectBox(b, cfg) : null);
      const rs = rsIdx ? b.filter((x) => rsIdx.has(x.date)).map((x) => [x.date, x.close / rsIdx.get(x.date)]) : null;
      // Lần chạy đầu (chưa có ảnh chụp phiên trước): phát lại WARMUP_SESSIONS phiên trước đó (nền = hộp giá của từng phiên, tầng 1 coi như đạt,
      // trạng thái giữ = hiện tại) để máy trạng thái có lịch sử — nếu không, mã đang giữ đã tăng nóng nhiều tuần vẫn hiện "phiên nóng 1/2".
      let prev = prevRecs[t] ?? null;
      if (!prevSnap && b.length > cfg.minBars + 1) {
        for (let k = Math.max(cfg.minBars, b.length - 1 - WARMUP_SESSIONS); k < b.length - 1; k++) {
          const bb = b.slice(0, k + 1), d0 = bb.at(-1).date;
          try { prev = pzStep({ bars: bb, base: detectBox(bb, cfg), prev, ctx: { date: d0, held: held.has(t), tier1: true, exchange: exchangeOf(t), rs: rs ? rs.filter((x) => x[0] <= d0) : null }, cfg }); } catch { /* bỏ phiên lỗi */ }
        }
      }
      try {
        records[t] = pzStep({ bars: b, base, prev, ctx: { date, held: held.has(t), tier1: tier1.has(t), exchange: exchangeOf(t), rs }, cfg });
      } catch (e) { log.warn?.(`[elite] PZ ${t}: ${e.message}`); }
    }
    const transitions = Object.entries(records).filter(([, r]) => r.from !== r.state && r.state !== "UNKNOWN")
      .map(([ticker, r]) => ({ ticker, date, from: r.from ?? null, to: r.state, reasonVi: r.reasonVi ?? null, held: r.held,
        measures: { x1: r.measures?.x1 ?? null, risk: r.measures?.risk ?? null, x2: r.measures?.x2 ?? null, x3: r.measures?.x3 ?? null, depth: r.measures?.depth ?? null } }));
    const snap = { version: PZ_VERSION, date, builtAt: new Date(now()).toISOString(), prevDate: prevSnap?.date ?? null, warmupSessions: prevSnap ? 0 : WARMUP_SESSIONS, baseDates, sameSession, gate: PZ_GATE,
      coverage: { tracked: tracked.length, trackedRaw: trackedAll.length, priced: Object.values(records).filter((r) => r.state !== "UNKNOWN").length, withBase: Object.values(records).filter((r) => r.base).length,
        bySource: Object.values(records).reduce((a, r) => { const k = r.base?.source ?? "NONE"; a[k] = (a[k] ?? 0) + 1; return a; }, {}) },
      records };
    try {
      await store.setKv(PZ_KV.snapshot(date), snap);
      const idx = (await kv(PZ_KV.index))?.dates ?? [];
      const dates = [...new Set([...idx, date])].sort().slice(-KEEP_SESSIONS);
      await store.setKv(PZ_KV.index, { dates });
      const lg = (await kv(PZ_KV.log))?.entries ?? [];
      const keepFrom = dates[0];
      await store.setKv(PZ_KV.log, { entries: [...lg.filter((e) => e.date !== date && e.date >= keepFrom), ...transitions] });
    } catch (e) { log.warn?.(`[elite] PZ: ghi kho lỗi (${e.message})`); }
    return snap;
  }

  /** Mã vừa rời bảng theo dõi trong `n` phiên gần nhất (về vùng mua / về trong nền / hỏng nền / hết hạn).
   *  HL-C1 (06/12/2026): thêm đích IN_BASE — trước đây lượt Chờ nền -> Trong nền (25 lượt 13/11–04/12) bị bỏ khỏi danh sách. */
  async function recentExits(date, n = EXIT_SHOW_SESSIONS) {
    const dates = ((await kv(PZ_KV.index))?.dates ?? []).filter((d) => d <= date).slice(-n);
    const from = dates[0] ?? date;
    const lg = (await kv(PZ_KV.log))?.entries ?? [];
    return lg.filter((e) => e.date >= from && e.date <= date && PZ_WATCH.has(e.from) && EXIT_TO_VI[e.to])
      .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12)
      .map((e) => ({ ticker: e.ticker, date: e.date, to: e.to, kindVi: e.to === "FAILED" && /Hết hạn/.test(e.reasonVi ?? "") ? "Hết hạn" : EXIT_TO_VI[e.to], reasonVi: e.reasonVi, held: e.held }));
  }

  async function log_(date) { const lg = (await kv(PZ_KV.log))?.entries ?? []; return date ? lg.filter((e) => e.date === date) : lg.slice(-LOG_API_ENTRIES); }
  async function snapshot(date) { if (date) return kv(PZ_KV.snapshot(date)); const d = ((await kv(PZ_KV.index))?.dates ?? []).at(-1); return d ? kv(PZ_KV.snapshot(d)) : null; }
  /**
   * T-294 (FEATURE_TA_TIME_ZONE): vị trí giá của MỘT mã cho chart Kỹ thuật, luôn ở phiên của ảnh chụp mới nhất.
   *   scope "ELITE": mã có trong ảnh chụp đã khoá -> trả nguyên bản ghi, trùng với tab Quyết định.
   *   scope "SOLO":  mã ngoài danh sách theo dõi -> pzStep một phiên, không lịch sử trạng thái, nền phải cùng phiên. Đo trên 37 mã của ảnh chụp 25/12/2026:
   *                  cách này trùng "Vùng mua" 10/10, không báo thừa; phát lại 40 phiên thì báo thừa 2 mã nên không dùng.
   * Chỉ đọc: không ghi ảnh chụp, nhật ký hay danh mục.
   */
  const solo = new Map(); let shared = null;
  async function one(ticker) {
    const snap = await snapshot();
    if (!snap?.records) return null;
    const head = { ticker, date: snap.date, version: snap.version ?? PZ_VERSION };
    if (snap.records[ticker]) return { ...head, scope: "ELITE", ...pzPublic(snap.records[ticker]) };
    const key = `${snap.date}|${ticker}`, hit = solo.get(key);
    if (hit && now() - hit.at < 10 * 60_000) return hit.doc;
    if (!shared || shared.date !== snap.date || now() - shared.at > 10 * 60_000) {
      const [docs, ex] = await Promise.all([strategyDocs().catch(() => ({})), exchanges ? exchanges().catch(() => null) : null]);
      shared = { date: snap.date, at: now(), bases: basesFromStrategies(docs ?? {}, snap.date).bases, ex };
    }
    const all = (await ohlcBars([ticker], snap.date))?.get(ticker) ?? [], b = all.filter((x) => x.date <= snap.date && x.close > 0 && x.high > 0 && x.low > 0);
    const rec = pzStep({ bars: b, base: shared.bases.get(ticker) ?? (b.length ? detectBox(b, cfg) : null), prev: null, ctx: { date: snap.date, held: false, tier1: false, exchange: shared.ex?.get(ticker) ?? "HOSE", rs: null }, cfg });
    const doc = { ...head, scope: "SOLO", ...pzPublic(rec), since: null, sessions: null, lane: null };
    if (solo.size > 400) solo.clear();
    solo.set(key, { at: now(), doc });
    return doc;
  }
  return { run, recentExits, log: log_, snapshot, one };
}

/**
 * Gắn vị trí giá vào kết quả buildHlPortfolio (HÀM THUẦN — không đổi danh mục, tỷ trọng, lệnh mua hay hàng chờ; chỉ THÊM trường).
 * Ngăn của mã trong danh mục được tính lại sau khi biết lệnh mua phiên này: mã vừa mua mà đang nóng -> Chạy lãi + cờ "mua ngoài vùng mua".
 */
export function annotatePz({ portfolio, hl }, snap, hlRows, { exits = [], gate = PZ_GATE, tradable = null, sectorOf = () => null, scoreOf = null } = {}) {
  if (!snap?.records) return { portfolio, hl };
  const recs = snap.records, byHl = new Map(hlRows.map((x) => [x.ticker, x]));
  const inPf = new Set(portfolio.map((x) => x.ticker));
  const pub = (t, inPortfolio, isNew) => {
    const r = recs[t]; if (!r) return null;
    const p = pzPublic(r);
    p.lane = inPortfolio ? (PZ_WATCH.has(r.state) || r.state === "FAILED" ? "RUNNER" : "CORE") : PZ_WATCH.has(r.state) ? "WAIT" : null;
    // Cờ chỉ cho lệnh mua khi mã đang NÓNG (cổng chưa bật). Mua mã Trong nền / Chưa có nền là mua trước điểm mua, không phải đuổi giá.
    if (inPortfolio && isNew && PZ_WATCH.has(r.state)) p.boughtOutsideZone = true;
    return p;
  };
  const portfolio2 = portfolio.map((x) => {
    const pz = pub(x.ticker, true, x.hl?.status === "NEW") ?? { state: "UNKNOWN", lane: "CORE", missingVi: ["Chưa tính được vị trí giá"], hotReasons: [] };
    return { ...x, hl: { ...x.hl, pz } };
  });
  const queue = (hl.queue ?? []).map((q) => { const p = pub(q.ticker, false, false); return p ? { ...q, pz: p } : q; });
  const queueIlliquid = (hl.queueIlliquid ?? []).map((q) => { const p = pub(q.ticker, false, false); return p ? { ...q, pz: p } : q; });
  const order = { REBASING: 0, COOLING: 1, EXTENDED: 2, FAILED: 3 };
  // HL-C1 (06/12/2026, docs/hl-state-cycle/01 B1): trường cho sơ đồ chu trình — mã có trong bảng không, đạt tầng 1 không, góc RRG ngành,
  // thanh khoản theo đúng ngưỡng hlTradable, số phiên rớt tầng 1 liên tiếp, ngày bắt đầu đợt theo dõi. CHỈ THÊM trường (không lọc ở đây).
  const cycleOf = (t, h) => {
    const sc = scoreOf ? scoreOf(t) : undefined, r = recs[t];
    return { inPanel: Boolean(h), pass1: h ? Boolean(h.pass1) : null, rrg: h?.rrg ?? null,
      ...(scoreOf ? { advBn: r4(sc?.advBn), tradableWhy: hlTradable(sc) } : {}),
      offT1: r?.counters?.offT1 ?? 0, episodeSince: r?.watchSince ?? null };
  };
  const watch = [
    ...portfolio2.filter((x) => x.hl.pz.lane === "RUNNER").map((x) => ({ ticker: x.ticker, hlRank: x.hl.rank, cls: x.hl.cls, sectorKey: x.sectorKey, held: true, weight: x.weight, sinceRet: x.hl.sinceRet ?? null, pz: x.hl.pz })),
    ...Object.keys(recs).filter((t) => !inPf.has(t) && PZ_WATCH.has(recs[t].state)).map((t) => {
      const h = byHl.get(t);
      return { ticker: t, hlRank: h?.rank ?? null, cls: h?.cls ?? null, sectorKey: sectorOf(t), held: false, weight: null, sinceRet: null, pz: pub(t, false, false), ...cycleOf(t, h) };
    }),
  ].sort((a, b) => Number(b.held) - Number(a.held) || (order[a.pz.state] ?? 9) - (order[b.pz.state] ?? 9) || (a.hlRank ?? 9999) - (b.hlRank ?? 9999));
  const counts = Object.fromEntries(PZ_STATES.map((s) => [s, 0]));
  for (const r of Object.values(recs)) counts[r.state] = (counts[r.state] ?? 0) + 1;
  const sum = (lane) => r4(portfolio2.filter((x) => x.hl.pz.lane === lane).reduce((a, x) => a + (x.weight ?? 0), 0));
  const selectedTradable = new Set(hlRows.filter((x) => (x.cls === "STRONG" || x.cls === "CONFLUENCE") && (!tradable || tradable.has(x.ticker))).map((x) => x.ticker));
  const toWatch = Object.entries(recs).filter(([, r]) => r.from && !PZ_WATCH.has(r.from) && r.from !== "UNKNOWN" && PZ_WATCH.has(r.state)).map(([t]) => t);
  const backToZone = Object.entries(recs).filter(([, r]) => PZ_WATCH.has(r.from) && r.state === "BUY_ZONE").map(([t]) => t);
  return {
    portfolio: portfolio2,
    hl: {
      ...hl, queue, ...(hl.queueIlliquid ? { queueIlliquid } : {}), watch, watchExits: exits,
      funnel: { ...hl.funnel, inZone: [...selectedTradable].filter((t) => recs[t]?.state === "BUY_ZONE").length },
      changes: { ...hl.changes, toWatch, backToZone },
      pz: {
        version: snap.version, gate, rules: PZ_RULES, stateVi: PZ_STATE_VI, counts, date: snap.date, baseDates: snap.baseDates, sameSession: snap.sameSession, coverage: snap.coverage,
        coreWeight: sum("CORE"), runnerWeight: sum("RUNNER"),
        coreNames: portfolio2.filter((x) => x.hl.pz.lane === "CORE").length, runnerNames: portfolio2.filter((x) => x.hl.pz.lane === "RUNNER").length,
        // HL-C1 B3/B4: mã vừa mất vị trí giá phiên này (thiếu nến / lệch phiên — không phải chuyển trạng thái thật) và các giới hạn của lớp PZ.
        gaps: Object.entries(recs).filter(([, r]) => r.state === "UNKNOWN" && r.from && r.from !== "UNKNOWN").map(([t]) => t).sort(),
        limits: { maxTickers: MAX_TICKERS, trackedRaw: snap.coverage?.trackedRaw ?? null, logApiEntries: LOG_API_ENTRIES, keepSessions: KEEP_SESSIONS, exitShowSessions: EXIT_SHOW_SESSIONS },
        modeVi: gate ? "Cổng vị trí giá: đang bật — chỉ mua mới mã ở Vùng mua." : "Vị trí giá: chỉ hiển thị, chưa ảnh hưởng lệnh mua (chờ kiểm định PZ-r1).",
      },
    },
  };
}
