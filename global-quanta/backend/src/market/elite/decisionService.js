// Elite 10 E3 (2026-10-17) — dịch vụ quyết định: Điểm Elite + danh mục Elite 10 mỗi phiên (E3-prereg.md) và SỔ THEO DÕI TIẾN.
// Danh mục được khoá lúc dựng (sau bảng E1 + bằng chứng E2 của phiên d) và không sửa; kết quả chấm khi đủ d+1+h phiên.
// Một lần đọc giá mỗi ngày (khoảng 95 phiên × vũ trụ, chỉ cột symbol/ngày/close_adj/value) phục vụ cả dựng lẫn chấm sổ.
import { currentExchangeMap } from "../exchangeOf.js";
import { PORTFOLIO, RRG_RULE, buildCandidates, buildDecision, COST_ROUND_TRIP, E3_V5, E3_VERSION, ELIGIBILITY, evaluateEntry, LEDGER_HORIZONS, summarizeLedger } from "./decisionCore.js";
import { hlHistoryFromDocs } from "./hlHistory.js";
import { realisticEntry, summarizeRealistic, VN_EXEC } from "./executionVN.js";
import { noteStoreError } from "./storeHealth.js";
import { hlTradable, HL_K0, HL_TIER1, isoWeek } from "./eliteHl.js";
import { buildHlPortfolioV11, HL_V11_VERSION } from "./eliteHlUpgrade.js";
import { buildHlPortfolioV12, HL_V12_VERSION, weakMarketWarning } from "./eliteHlV12.js";
import { REGIME_VI } from "./leadership.js";
import { hlScores } from "./confluence.js";
import { annotatePz, PZ_GATE } from "./hlWatch.js";
import { liquiditySeries, liquidityStats, lqPublicRules } from "./liquidity.js";
import { PX_R1, PX_RULES, PX_VERSION } from "./dilution.js";
import { isPhantomSessionRow } from "../calendar.js";

export const DECISION_KV = { index: "elite:decision:index", decision: (d) => `elite:decision:${d}`, ledger: "elite:ledger", flowLedger: "elite:ledger:flow" };
// E4-HL: sổ chính thức chấm cả danh mục chưa đủ 10 mã (phần còn lại là tiền mặt) — chỉ cần ≥ 1 vị thế có giá.
const HL_MIN_WEIGHT = 0.04;
/** Cơ sở chấm của sổ Elite HL — nói rõ để số "vượt rổ đều" không bị hiểu là lãi / lỗ của danh mục thật. */
export const HL_LEDGER_BASIS_VI = "Sổ chấm RỔ MÃ ĐANG GIỮ quy về 100% cổ phiếu (không tính phần tiền mặt), kỳ hạn cố định 5 và 10 phiên, so với bình quân đều các mã giao dịch được. Đây chưa phải lãi / lỗ của danh mục thật (có tiền mặt, giữ tới khi chạm ngưỡng ra).";
/**
 * Tổng kết sổ Elite HL. Hai tiêu chí E3-prereg (IC của Điểm Elite ≥ 60 phiên, lợi suất vượt 10 phiên) viết cho danh mục xếp theo Z:
 * bản ghi HL không có Z nên tiêu chí IC không bao giờ tính được. Vì vậy sổ HL luôn là THĂM DÒ / mô tả và nhãn phải nói đúng điều đó
 * thay vì hứa "đủ 60 phiên sẽ đạt". Không đổi cách chấm, chỉ đổi nhãn.
 */
export function hlLedgerSummary(entries) {
  const s = summarizeLedger(entries);
  return {
    ...s, kind: "ELITE_HL", label: "EXPERIMENTAL", basisVi: HL_LEDGER_BASIS_VI,
    labelVi: `THĂM DÒ — sổ mô tả của Elite HL (${entries.length} phiên). Chưa có tiêu chí đăng ký trước cho danh mục này; tiêu chí IC của Điểm Elite không áp dụng.`,
  };
}
const CAL_SYMBOLS = ["VNM", "FPT", "HPG", "VCB", "MWG"];
const PRICE_DAYS = 140;
const isoMinusDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

/**
 * @param {{ store: any, panel: { panel: (d?: string|null) => Promise<any> }, evidence: { evidence: () => Promise<any> },
 *   vnIndex: () => Promise<[string, number][]>, now?: () => number, log?: any }} deps
 */
/** "Ứng viên tiếp theo" (C1) phát lại thuật toán E3 — với tài liệu E4-HL phải dùng danh mục dòng tiền, không phải danh mục HL. */
/**
 * Khoá lưu trữ sổ cũ = từ đầu của phiên bản (như trước: "E3-v1", "E4-HL" cho E4-HL v1). E4-HL v1.1 trở đi thêm số phiên bản
 * ("E4-HL-v1.1") để lần đổi v1.1 -> v1.2 không ghi đè bản lưu v1 ở khoá "E4-HL".
 */
export const archiveKeyOf = (version) => {
  const [a = "", b = ""] = String(version ?? "").split(" ");
  return a === "E4-HL" && b && b !== "v1" ? `${a}-${b}` : a;
};
const flowView = (doc) => (doc?.flowPortfolio ? { ...doc, portfolio: doc.flowPortfolio } : doc);

export function createDecisionService({ store, panel, evidence, vnIndex, sessionDates = null, now = Date.now, log = console, userFilters = null, buyZone = null, leadership = null, adjustedCloses = null, priceWatch = null, dilution = null, hlContext = null, hlV12 = () => false }) {
  // E4-HL v1.2 (22/12/2026, FEATURE_HL_V12): tắt = v1.1 y như cũ.
  const v12On = () => { try { return hlV12() === true; } catch { return false; } };
  let memo = null;
  let building = null;
  const kv = async (key) => { try { return (await store.getKv(key))?.value ?? null; } catch (e) { noteStoreError(e); return null; } };

  // 26/11/2026: bỏ "nến ma" ngày nghỉ (khối lượng/giá trị 0 ở ngày lịch không có phiên) trước mọi số đo σ20, GTGD, lợi suất.
  async function loadPrices(symbols, to, days = PRICE_DAYS) {
    const m = await loadPricesRaw(symbols, to, days);
    for (const [t, rows] of m) m.set(t, rows.filter((r) => !isPhantomSessionRow(r)));
    return m;
  }
  async function loadPricesRaw(symbols, to, days = PRICE_DAYS) {
    // 13/11/2026: σ20, GTGD và lợi suất chấm sổ phải tính trên giá ĐIỀU CHỈNH CỘNG DỒN — close_adj của market_daily còn nguyên bước
    // nhảy ở ngày giao dịch không hưởng quyền (một vị thế chia cổ phiếu 20% sẽ bị chấm −17%). Nguồn lỗi -> lùi về close_adj.
    if (adjustedCloses) {
      try {
        const m = await adjustedCloses(symbols, to, days);
        if (m && m.size >= Math.min(50, symbols.length)) {
          const from = isoMinusDays(to, days);
          const out = new Map([...m].map(([t, rows]) => [t, rows.filter((r) => r[0] >= from && r[0] <= to && r[1] > 0).map((r) => ({ date: r[0], closeAdj: r[1], value: r[2] ?? null }))]).filter(([, list]) => list.length));
          // Mã không dựng được chuỗi cộng dồn: giữ close_adj cho RIÊNG mã đó (không để vị thế đang giữ bị coi là mất giá).
          const lack = symbols.filter((t) => !out.has(t));
          if (lack.length) {
            for (const r of await store.getMarketDailyRange({ from, to, symbols: lack, columns: "symbol,trading_date,close_adj,value" })) {
              if (!(r.closeAdj > 0)) continue;
              if (!out.has(r.symbol)) out.set(r.symbol, []);
              out.get(r.symbol).push({ date: r.date, closeAdj: r.closeAdj, value: r.value ?? null });
            }
            for (const t of lack) out.get(t)?.sort((a, b) => a.date.localeCompare(b.date));
          }
          return out;
        }
      } catch (e) { log.warn?.(`[elite] giá điều chỉnh cộng dồn lỗi (${e.message}) — dùng close_adj`); }
    }
    const rows = await store.getMarketDailyRange({ from: isoMinusDays(to, days), to, symbols, columns: "symbol,trading_date,close_adj,value" });
    const prices = new Map();
    for (const r of rows) {
      if (!(r.closeAdj > 0)) continue;
      if (!prices.has(r.symbol)) prices.set(r.symbol, []);
      prices.get(r.symbol).push({ date: r.date, closeAdj: r.closeAdj, value: r.value ?? null });
    }
    for (const list of prices.values()) list.sort((a, b) => a.date.localeCompare(b.date));
    return prices;
  }

  // ---------------------------------------------------------------- PZ-v2: vị trí giá + bảng Theo dõi chờ nền (chỉ hiển thị)
  const lastBefore = (L, date) => [...L.entries].filter((e) => e.date < date).sort((x, y) => x.date.localeCompare(y.date)).pop();
  /** Chạy máy trạng thái vị trí giá cho phiên của bảng. Lỗi -> null (danh mục chính thức không phụ thuộc lớp này). */
  async function pricePosition(p, prevHoldings, force = false) {
    if (!priceWatch) return null;
    try {
      const rows = hlScores(p.rows);
      const uni = await kv("scanner:universe");
      const exch = await currentExchangeMap(store, uni?.tickers);
      const snap = await priceWatch.run({ date: p.date, tier1: new Set(rows.filter((x) => x.pass1).map((x) => x.ticker)), held: new Set(prevHoldings.map((h) => h.ticker)), exchangeOf: (t) => exch.get(t) ?? "HOSE", force });
      return { snap, rows, exits: await priceWatch.recentExits(p.date).catch(() => []) };
    } catch (e) { log.warn?.(`[elite] vị trí giá (PZ) phiên ${p.date}: ${e.message}`); return null; }
  }
  const applyPz = (doc, pz) => {
    if (!pz?.snap || !doc?.hl) return doc;
    const tradable = new Set((doc.scores ?? []).filter((x) => !hlTradable(x)).map((x) => x.ticker));
    const sec = new Map((doc.scores ?? []).map((x) => [x.ticker, x.sectorKey ?? null]));
    const scBy = new Map((doc.scores ?? []).map((x) => [x.ticker, x]));
    const a = annotatePz({ portfolio: doc.portfolio, hl: doc.hl }, pz.snap, pz.rows, { exits: pz.exits, gate: PZ_GATE, tradable, sectorOf: (t) => sec.get(t) ?? null, scoreOf: (t) => scBy.get(t) ?? null });
    return { ...doc, portfolio: a.portfolio, hl: a.hl };
  };
  /** Tài liệu đã khoá trước khi có PZ: CHỈ THÊM trường hiển thị (danh mục, tỷ trọng, lệnh và sổ không đổi), một lần. */
  async function ensurePz(doc, p, ledger) {
    if (!priceWatch || !doc?.hl || doc.hl.pz || doc.date !== p.date) return doc;
    const pz = await pricePosition(p, lastBefore(ledger, p.date)?.holdings ?? []);
    if (!pz) return doc;
    const next = { ...applyPz(doc, pz), pzAddedAt: new Date(now()).toISOString() };
    try { await store.setKv(DECISION_KV.decision(p.date), next); } catch (e) { log.warn?.(`[elite] lưu vị trí giá: ${e.message}`); }
    return next;
  }

  /** Dựng quyết định cho phiên mới nhất của bảng E1 (đã có thì giữ nguyên — danh mục đã khoá) và chấm sổ theo dõi. */
  async function build({ force = false } = {}) {
    if (building) return building;
    building = (async () => {
      const p = await panel.panel();
      if (!p) throw new Error("Chưa có bảng tín hiệu E1.");
      const index = (await kv(DECISION_KV.index))?.dates ?? [];
      // LS-r1: E3-v5 (có điểm dẫn dắt) chỉ khi cổng H4 ĐẠT — bằng chứng E2 mang cờ gateLive.
      const ev0 = await evidence.evidence();
      const FLOW_VER = ev0?.signals?.some((x) => x.id === "ls_v1" && x.gateLive) ? E3_V5 : E3_VERSION;
      // E4-HL (12/11/2026): danh mục chính thức = Elite HL; danh mục E3 "dòng tiền" dựng song song (flowPortfolio) với sổ riêng tiếp nối sổ cũ.
      // E4-HL v1.1 (21/11/2026): lớp nâng cấp U0–U4 bọc ngoài buildHlPortfolio (eliteHlUpgrade.js) — hàm gốc không đổi.
      const VER = v12On() ? HL_V12_VERSION : HL_V11_VERSION;
      let ledger = (await kv(DECISION_KV.ledger)) ?? { version: VER, entries: [] };
      let flow = await kv(DECISION_KV.flowLedger);
      if (!flow) flow = ledger.version !== VER ? JSON.parse(JSON.stringify(ledger)) : { version: FLOW_VER, entries: [] };
      // Đổi phiên bản E3 (sửa đổi đăng ký trước): lưu trữ sổ cũ nguyên vẹn, sổ mới bắt đầu lại; quyết định phiên hiện tại dựng lại.
      let versionChanged = false, carry = null;
      if (ledger.version !== VER) {
        carry = ledger; // E4-HL v1.1: mã đang giữ chuyển nguyên (ngày khoá, giá tham chiếu) từ sổ cũ sang sổ mới, không dựng lại từ đầu.
        await store.setKv(`elite:ledger:archive:${archiveKeyOf(ledger.version)}`, { ...ledger, archivedAt: new Date(now()).toISOString() });
        ledger = { version: VER, entries: [], previous: ledger.version };
        versionChanged = true;
      }
      const exists = index.includes(p.date) && !force && !versionChanged;
      const pendingEntries = [...ledger.entries, ...flow.entries].filter((e) => e.universe && LEDGER_HORIZONS.some((h) => !e.results?.[h]));
      if (exists && !pendingEntries.length) {
        const raw = await kv(DECISION_KV.decision(p.date));
        if (raw?.hl && !raw.hl.pz && priceWatch) {
          const withPz = await ensurePz(raw, p, ledger);
          if (withPz !== raw) memo = { ...withPz, candidates: buildCandidates(flowView(withPz)), ledgerSummary: ledger.summary ?? null, flowLedgerSummary: flow.summary ?? null };
        }
        memo ??= raw; return memo;
      }

      const ev = ev0;
      if (!ev) throw new Error("Chưa có kết quả engine bằng chứng E2.");
      const symbols = [...new Set([...p.rows.map((r) => r.ticker), ...CAL_SYMBOLS, ...pendingEntries.flatMap((e) => e.universe)])];
      const prices = await loadPrices(symbols, p.date);
      const cal = [...new Set(CAL_SYMBOLS.flatMap((s) => (prices.get(s) ?? []).map((r) => r.date)))].sort();

      let doc = exists ? await ensurePz(await kv(DECISION_KV.decision(p.date)), p, ledger) : null;
      if (!doc) {
        // E3-v3: vùng đệm giữ mã — danh mục đã khoá của phiên liền trước trong sổ cùng phiên bản.
        const flowPrev = lastBefore(flow, p.date), hlPrev = lastBefore(ledger, p.date) ?? (carry ? lastBefore(carry, p.date) : null);
        // PZ-v2: vị trí giá tính TRƯỚC khi dựng danh mục (cổng cần nó); khi PZ_GATE = false danh mục giống hệt khi không có PZ.
        const pz = await pricePosition(p, hlPrev?.holdings ?? [], force);
        const zoneBy = PZ_GATE && pz?.snap ? new Map(Object.entries(pz.snap.records).map(([t, r]) => [t, r.state])) : null;
        const base = buildDecision({ panel: p, evidence: ev, prices, cal, prevHoldings: flowPrev?.holdings ?? [], version: FLOW_VER });
        // Phiên cân bằng = phiên đầu tiên của tuần ISO mà danh mục được phép nhận mã mới (phiên đầu tuần bị chốt dữ liệu -> dời sang phiên kế).
        const wk = isoWeek(p.date), rebalance = !ledger.entries.some((e) => e.date < p.date && e.rebalance && isoWeek(e.date) === wk);
        let hlCtx = {};
        try { hlCtx = (await hlContext?.()) ?? {}; } catch (e) { log.warn?.(`[elite] ngữ cảnh E4-HL v1.1: ${e.message}`); }
        const hlArgs = { panelRows: p.rows, scores: base.scores, prev: hlPrev?.holdings ?? [], rebalance, date: p.date, missingSources: p.missingSources ?? [], zoneBy, gate: PZ_GATE && Boolean(zoneBy) };
        const hlCtxAll = { ...hlCtx, entries: [...(carry?.entries ?? []), ...ledger.entries] };
        let H;
        if (VER === HL_V12_VERSION) {
          // V2 cắt lỗ cần giá phiên vào của mã đang giữ: tải chuỗi dài hơn cho riêng các mã giữ lâu hơn cửa sổ PRICE_DAYS.
          const held = hlArgs.prev.filter((h) => h.since), oldest = held.map((h) => h.since).sort()[0];
          const need = oldest ? Math.ceil((Date.parse(`${p.date}T00:00:00Z`) - Date.parse(`${oldest}T00:00:00Z`)) / 864e5) + 10 : 0;
          const heldPx = need > PRICE_DAYS ? await loadPrices(held.map((h) => h.ticker), p.date, need) : new Map();
          H = buildHlPortfolioV12(hlArgs, { ...hlCtxAll, prices: new Map([...prices, ...heldPx]) });
        } else H = buildHlPortfolioV11(hlArgs, hlCtxAll);
        if (H.hl.dataGuard.frozen) log.warn?.(`[elite] HL chốt dữ liệu phiên ${p.date}: ${H.hl.dataGuard.reasonsVi.join("; ")}`);
        let market = null;
        if (leadership) { try { const lv = await leadership.live(p.date); market = { regime: lv.regime, regimeVi: REGIME_VI[lv.regime] ?? null, bias: lv.bias, breadth: lv.breadth, guard: lv.guard }; } catch (e) { log.warn?.(`[elite] trạng thái thị trường LS: ${e.message}`); } }
        doc = {
          ...base, version: VER, flowVersion: FLOW_VER, flowPortfolio: base.portfolio, flowConstruction: base.construction,
          portfolio: H.portfolio, construction: { method: "hl-g2r", sessions: null, retained: H.hl.changes.kept, previous: hlPrev?.holdings?.length ?? 0, turnover: hlPrev ? H.hl.changes.turnover : null },
          hl: { ...H.hl, market, prevDate: hlPrev?.date ?? null, ...(H.hl.v12 ? { v12: { ...H.hl.v12, weak: weakMarketWarning(market) } } : {}) },
          builtAt: new Date(now()).toISOString(), evidenceVersion: ev.version, panelVersion: p.version,
        };
        doc = applyPz(doc, pz);
        await store.setKv(DECISION_KV.decision(p.date), doc);
        await store.setKv(DECISION_KV.index, { dates: [...new Set([...index, p.date])].sort().slice(-400) });
        {
          // Sổ chính thức (Elite HL): vũ trụ so sánh = mã giao dịch được theo ngưỡng HL; danh mục rỗng (toàn tiền mặt) không cần chấm.
          const uni = doc.scores.filter((x) => !hlTradable(x)).map((x) => x.ticker);
          const entry = {
            date: p.date, lockedAt: doc.builtAt, cash: doc.hl.cash, rebalance: doc.hl.rebalance,
            holdings: doc.portfolio.map((x) => ({ ticker: x.ticker, weight: x.weight, since: x.hl.since, ...(x.hl.ref ? { ref: x.hl.ref } : {}), ...(x.hl.miss ? { miss: x.hl.miss } : {}) })),
            ...(doc.hl.dataGuard.frozen ? { frozen: true } : {}),
            ...(doc.portfolio.length ? { universe: uni } : { universeSize: uni.length, empty: true }), results: {},
          };
          const at = ledger.entries.findIndex((e) => e.date === p.date);
          if (at < 0) ledger.entries.push(entry);
          // Dựng lại cùng phiên (admin force / đổi phiên bản) khi bản ghi CHƯA được chấm: sổ phải khớp tài liệu vừa dựng — nếu không,
          // phiên sau sẽ đọc danh mục cũ (thiếu giá tham chiếu, bộ đếm vắng mặt…). Bản ghi đã có kết quả chấm thì không đụng tới.
          else if (!Object.keys(ledger.entries[at].results ?? {}).length) ledger.entries[at] = { ...entry, lockedAt: ledger.entries[at].lockedAt ?? entry.lockedAt, rebuiltAt: doc.builtAt };
        }
        if (!flow.entries.some((e) => e.date === p.date)) {
          const eligible = doc.scores.filter((x) => x.eligible);
          flow.entries.push({
            date: p.date, lockedAt: doc.builtAt,
            holdings: doc.flowPortfolio.map((x) => ({ ticker: x.ticker, weight: Math.round(x.weight * 1e4) / 1e4 })),
            universe: eligible.map((x) => x.ticker),
            z: Object.fromEntries(eligible.map((x) => [x.ticker, Math.round(x.Z * 1e4) / 1e4])),
            results: {},
          });
        }
      }

      // Chấm sổ theo dõi: mọi bản ghi đủ kỳ hạn mà chưa chấm (giá d+1 và d+1+h đều đã có).
      const px = new Map();
      for (const [t, list] of prices) for (const r of list) px.set(`${t}|${r.date}`, r.closeAdj);
      let vn = new Map();
      try { vn = new Map(await vnIndex()); } catch (e) { log.warn?.(`[elite] vnIndex: ${e.message}`); }
      // R3: chấm thực tế kiểu Việt Nam (mô tả, song song) — sàn niêm yết theo universe Siêu Quét; thiếu -> HOSE.
      const uni = await kv("scanner:universe");
      const exch = await currentExchangeMap(store, uni?.tickers);
      const exchangeOf = (t) => exch.get(t) ?? "HOSE";
      for (const [e, minW] of [...ledger.entries.map((x) => [x, HL_MIN_WEIGHT]), ...flow.entries.map((x) => [x, 0.5])]) {
        for (const h of LEDGER_HORIZONS) {
          if (!e.results?.[h] && e.universe) {
            const r = evaluateEntry(e, h, px, cal, vn, minW);
            if (r) (e.results ??= {})[h] = r;
          }
          const res = e.results?.[h];
          if (res && !res.realistic) {
            const real = {};
            for (const aum of VN_EXEC.aums) { const x = realisticEntry(e, h, aum, { series: prices, cal, exchangeOf, universeNet: res.universeNet }); if (x) real[String(aum)] = x; }
            if (Object.keys(real).length) res.realistic = real;
          }
        }
        if (LEDGER_HORIZONS.every((h) => e.results?.[h]) && e.universe) { // đã chấm đủ -> bỏ Z và danh sách vũ trụ để sổ gọn
          e.universeSize = e.universe.length;
          delete e.z;
          delete e.universe;
        }
      }
      // "Elite 10 · bộ lọc của tôi": sổ theo dõi tiến theo tài khoản (cùng giá / lịch / VN-Index với sổ chính thức).
      if (userFilters) {
        try { await userFilters.updateLedgers({ panel: p, doc, prices, px, cal, vn, buyZone: (await buyZone?.().catch(() => null)) ?? new Set() }); }
        catch (e) { log.warn?.(`[elite] sổ bộ lọc cá nhân: ${e.message}`); }
      }
      ledger.version = VER;
      ledger.summary = { ...hlLedgerSummary(ledger.entries), realistic: summarizeRealistic(ledger.entries) };
      ledger.updatedAt = new Date(now()).toISOString();
      await store.setKv(DECISION_KV.ledger, ledger);
      flow.version = FLOW_VER;
      flow.summary = { ...summarizeLedger(flow.entries), realistic: summarizeRealistic(flow.entries) };
      flow.updatedAt = ledger.updatedAt;
      await store.setKv(DECISION_KV.flowLedger, flow);
      memo = { ...doc, candidates: buildCandidates(flowView(doc)), ledgerSummary: ledger.summary, flowLedgerSummary: flow.summary };
      return memo;
    })().finally(() => { building = null; });
    return building;
  }

  async function decision(date = null) {
    if (!date && memo) return memo;
    const idx = (await kv(DECISION_KV.index))?.dates ?? [];
    const d = date ?? idx[idx.length - 1];
    if (!d) return null;
    const doc = await kv(DECISION_KV.decision(d));
    // C1: ứng viên tính khi trả (phát lại thuật toán trên tài liệu đã lưu) — đúng cả cho phiên đã dựng trước khi có tính năng này.
    if (doc && !date) {
      const [ledger, flow] = await Promise.all([kv(DECISION_KV.ledger), kv(DECISION_KV.flowLedger)]);
      memo = { ...doc, candidates: buildCandidates(flowView(doc)), ledgerSummary: ledger?.summary ?? null, flowLedgerSummary: flow?.summary ?? null };
      return memo;
    }
    return doc ? { ...doc, candidates: buildCandidates(flowView(doc)) } : doc;
  }

  async function ledger(book = null) {
    const l = await kv(book === "flow" ? DECISION_KV.flowLedger : DECISION_KV.ledger);
    if (!l) return null;
    return { version: l.version, updatedAt: l.updatedAt, summary: l.summary, entries: l.entries.map(({ z, universe, ...rest }) => ({ ...rest, universeSize: rest.universeSize ?? universe?.length ?? null })) };
  }

  // Radar danh mục Elite 10 (30/10/2026): lịch sử hạng GỌN của N phiên gần nhất — danh mục + hạng / Z toàn vũ trụ của mọi mã từng vào
  // danh mục trong cửa sổ (để vẽ vệt hạng / Z, mũi tên lên-xuống hạng, sự kiện vào-ra, tua lại). ~2 KB/phiên thay vì ~170 KB tài liệu đủ.
  let rhMemo = null;
  // HL-RADAR P4 (20/11/2026): lịch sử gọn của danh mục Elite HL — n phiên gần nhất có Elite HL (2–30, mặc định 10), dựng từ tài liệu
  // đã lưu (không tính số mới); nhớ tới khi có phiên mới.
  let hlhMemo = null;
  async function hlHistory(days = 10) {
    const n = Math.max(2, Math.min(30, Math.round(Number(days) || 10)));
    const idx = (await kv(DECISION_KV.index))?.dates ?? [];
    const key = `${idx[idx.length - 1] ?? ""}|${n}`;
    if (hlhMemo?.key === key) return hlhMemo.value;
    // Đọc lùi tới khi đủ n phiên có Elite HL (phiên trước 12/11/2026 không có hl), tối đa 3n tài liệu.
    const want = idx.slice(-n * 3);
    const docs = (await Promise.all(want.map((d) => kv(DECISION_KV.decision(d))))).filter((d) => d?.hl).slice(-n);
    const value = hlHistoryFromDocs(docs);
    hlhMemo = { key, value };
    return value;
  }

  async function rankHistory(days = 6) {
    const n = Math.max(2, Math.min(15, Math.round(Number(days) || 6)));
    const idx = (await kv(DECISION_KV.index))?.dates ?? [];
    const key = `${idx[idx.length - 1] ?? ""}|${n}`;
    if (rhMemo?.key === key) return rhMemo.value;
    // E4-HL: radar hạng / Z thuộc về danh mục dòng tiền (xếp theo Z) -> dùng flowPortfolio khi tài liệu là bản E4-HL.
    const docs = (await Promise.all(idx.slice(-n).map((d) => kv(DECISION_KV.decision(d))))).filter((d) => d?.portfolio).map((d) => (d.flowPortfolio ? { ...d, portfolio: d.flowPortfolio } : d));
    const tickers = new Set(docs.flatMap((d) => d.portfolio.map((p) => p.ticker)));
    const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
    const value = {
      dates: docs.map((d) => d.date),
      sessions: docs.map((d) => ({
        date: d.date,
        portfolio: d.portfolio.map((p) => ({ ticker: p.ticker, rank: p.rank ?? null, Z: r3(p.Z), weight: r3(p.weight), retained: Boolean(p.retained) })),
        ranks: Object.fromEntries((d.scores ?? []).filter((x) => tickers.has(x.ticker)).map((x) => [x.ticker, { rank: x.rank ?? null, Z: r3(x.Z) }])),
      })),
    };
    rhMemo = { key, value };
    return value;
  }

  /** Danh mục từ bộ lọc của một tài khoản trên phiên quyết định mới nhất (tính khi được hỏi; không ghi sổ). */
  async function personalPortfolio(filter, prevHoldings = []) {
    if (!userFilters) return null;
    const p = await panel.panel();
    const doc = await decision();
    if (!p || !doc) return null;
    const zone = (await buyZone?.().catch(() => null)) ?? new Set();
    const pre = userFilters.personal({ filter, panel: p, doc, prices: new Map(), buyZone: zone });
    const prices = await loadPrices([...new Set([...pre.pass, ...CAL_SYMBOLS])], doc.date);
    return { date: doc.date, ...userFilters.personal({ filter, panel: p, doc, prices, buyZone: zone, prevHoldings }) };
  }

  /**
   * Độ mới của quyết định so với lịch phiên thật (VN-Index): số phiên ĐÃ ĐÓNG sau phiên của tài liệu. 0 = mới nhất; 1 = bình thường
   * trong khoảng từ lúc đóng cửa tới khi bảng dựng xong (sau 17:00); ≥ 2 = job dựng đã lỡ ít nhất một phiên. Lỗi nguồn -> null.
   */
  let freshMemo = null;
  async function freshness(date) {
    if (!date) return null;
    try {
      // Lịch phiên: ưu tiên `sessionDates` (mọi phiên đã đóng, kể cả khi nến chỉ số của phiên đó bị lỗi giá = 0) — sự cố 13/11/2026:
      // nến VN-Index có khối lượng nhưng giá = 0 nên chuỗi giá đóng cửa bỏ qua phiên đó và bảng chậm một phiên mà không có cảnh báo.
      if (!freshMemo || now() - freshMemo.at > 5 * 60_000) freshMemo = { at: now(), dates: (sessionDates ? await sessionDates() : (await vnIndex()).map((r) => r[0])).slice().sort() };
      const dates = freshMemo.dates;
      const latestSession = dates[dates.length - 1] ?? null;
      const sessionsBehind = dates.filter((d) => d > date).length;
      // Quá hạn: phiên mới nhất đã đóng và đã qua 20:00 giờ VN của ngày đó (bảng thường dựng sau 17:00) mà vẫn chưa có bảng.
      const overdue = sessionsBehind >= 1 && latestSession != null && now() >= Date.parse(`${latestSession}T13:00:00Z`);
      return { latestSession, sessionsBehind, overdue };
    } catch (e) { log.warn?.(`[elite] độ mới quyết định: ${e.message}`); return null; }
  }
  // LQ-v1: phiên đã khoá trước khi có số đo thanh khoản -> tính khi trả (không ghi vào tài liệu đã khoá, không đổi danh mục).
  let liqMemo = null;
  async function liquidityMap(doc) {
    if (liqMemo?.date === doc.date && liqMemo.n === doc.scores.length) return liqMemo.map;
    const prices = await loadPrices(doc.scores.map((s) => s.ticker), doc.date);
    const map = new Map();
    for (const s of doc.scores) {
      const rows = (prices.get(s.ticker) ?? []).filter((r) => r.date <= doc.date && r.closeAdj > 0);
      if (rows.length && rows[rows.length - 1].date === doc.date) map.set(s.ticker, liquidityStats(rows, s.sigma20 ?? null));
    }
    liqMemo = { date: doc.date, n: doc.scores.length, map };
    return map;
  }
  async function withLiquidity(doc) {
    if (!doc?.scores?.length || doc.scores.every((s) => s.liq)) return doc;
    try { const m = await liquidityMap(doc); return { ...doc, scores: doc.scores.map((s) => (s.liq ? s : { ...s, liq: m.get(s.ticker) ?? null })) }; }
    catch (e) { log.warn?.(`[elite] số đo thanh khoản: ${e.message}`); return doc; }
  }
  /** Hồ sơ 360°: số đo + chuỗi 60 phiên của một mã, tại phiên quyết định mới nhất. */
  // W5 (19/11/2026): đệm theo (phiên quyết định, mã) — số đo chỉ đổi khi có phiên mới; trước đây mỗi lần gọi nạp lại chuỗi giá (~1,7 s).
  const liqTickerMemo = new Map();
  async function liquidity(ticker) {
    const doc = await decision();
    if (!doc) return null;
    const mk = `${doc.date}|${ticker}`;
    if (liqTickerMemo.has(mk)) return liqTickerMemo.get(mk);
    const out = await liquidityFresh(doc, ticker);
    if (liqTickerMemo.size > 400) liqTickerMemo.delete(liqTickerMemo.keys().next().value);
    liqTickerMemo.set(mk, out);
    return out;
  }
  async function liquidityFresh(doc, ticker) {
    const rows = ((await loadPrices([ticker], doc.date)).get(ticker) ?? []).filter((r) => r.date <= doc.date && r.closeAdj > 0);
    if (!rows.length) return { date: doc.date, ticker, missing: true, rules: lqPublicRules() };
    const sc = doc.scores.find((s) => s.ticker === ticker);
    return { date: doc.date, ticker, inPanel: Boolean(sc), sigma20: sc?.sigma20 ?? null, liq: liquidityStats(rows, sc?.sigma20 ?? null), series: liquiditySeries(rows), rules: lqPublicRules() };
  }

  /** Lớp trình bày cho GET /api/elite/decision: thêm số liệu HIỂN THỊ (không lưu vào KV, không đổi tài liệu đã khoá). */
  async function present(doc0, { withFreshness = true } = {}) {
    if (!doc0) return doc0;
    const doc = withFreshness ? await withLiquidity(doc0) : doc0;
    return {
      ...doc, liquidity: lqPublicRules(),
      // PX0: pha vòng đời đợt pha loãng của các mã trong bảng (tính khi trả, không ghi vào tài liệu đã khoá).
      ...(dilution ? { dilution: await (async () => { try { return { version: PX_VERSION, rules: PX_RULES, pxR1: PX_R1, byTicker: await dilution(doc.date, doc.scores.map((s) => s.ticker)) }; } catch (e) { log.warn?.(`[elite] PX0: ${e.message}`); return null; } })() } : {}),
      // K0 luôn là bản mới nhất (thêm kết quả HL-r2 14/11/2026) — ghi chú bằng chứng, không phải một phần danh mục đã khoá.
      ...(doc.hl ? { hl: { ...doc.hl, tier1: doc.hl.tier1 ?? HL_TIER1, k0: HL_K0 } } : {}),
      display: { ledgerCostRoundTrip: COST_ROUND_TRIP, flowMinAdvBn: ELIGIBILITY.minValueVnd / 1e9, flowMinPrice: ELIGIBILITY.minPrice,
        flowRrgPenalty: RRG_RULE.penalty, flowBufferRank: PORTFOLIO.bufferRank, flowMaxPerSector: PORTFOLIO.maxPerSector, flowWeightCap: PORTFOLIO.weightCap },
      ...(withFreshness ? { freshness: await freshness(doc.date) } : {}),
    };
  }

  return { build, decision, ledger, rankHistory, hlHistory, personalPortfolio, present, freshness, liquidity, withLiquidity };
}

/** N5: mã danh mục Elite 10 của phiên quyết định gần nhất (đọc thẳng KV, không dựng lại) — cho job nạp sẵn nến phút trước giờ mở cửa. */
export async function eliteWarmTickers(store, limit = 12) {
  const idx = (await store.getKv(DECISION_KV.index).catch(() => null))?.value?.dates ?? [];
  const d = idx[idx.length - 1];
  const doc = d ? (await store.getKv(DECISION_KV.decision(d)).catch(() => null))?.value : null;
  return [...new Set((doc?.portfolio ?? []).map((p) => String(p.ticker ?? "").toUpperCase()).filter((t) => /^[A-Z][A-Z0-9]{2}$/.test(t)))].slice(0, limit);
}
