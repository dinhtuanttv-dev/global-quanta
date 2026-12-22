// RANK-r1 G4 — sổ tiến trên Gateway (sau công tắc FEATURE_QUANT_RANK, mặc định TẮT). Sổ tiến là phán quyết chính của RANK-r1 (prereg §6).
// Chạy sau Top 20 (16:10) trên dữ liệu prepareAlpha đã nạp; hệ số đóng băng từ rankModel.js (huấn luyện trên PC), không huấn luyện trên Gateway.
//   - Mỗi 20 phiên: chọn danh mục 20 mã (trần ngành 3, giữ mã còn trong top 30), đối chứng momentum 6-1, ghi sổ.
//   - Khi kỳ đủ 21 phiên: chấm R, universe, momentum, placebo (200 danh mục ngẫu nhiên cùng trần ngành), phí 0,30% × turnover.
//   - Cổng G1–G6 khi ≥ 24 kỳ. Nhãn "Mô tả, chưa kiểm định". Không đưa vào Điểm Elite.
// KV "local:" = chỉ trên volume Railway.
import { forwardReturns, pickPortfolio, portfolioReturn, turnover, universeReturn } from "../radar/radarPortfolio.js";
import { momentumRanked, placeboPick } from "../radar/radarSim.js";
import { rng } from "../structure/ml.js";
import { crossSection, evaluateRank, scoreRank } from "./rank.js";
import { RANK, RANK_ENGINE, RANK_LABEL, RANK_PORTFOLIO, RANK_PREREG, RANK_PREREG_HASH } from "./rankDefs.js";
import { RANK_MODEL } from "./rankModel.js";

export const RANK_KV = Object.freeze({ latest: "local:quant:rank:latest", ledger: "local:quant:rank:ledger" });
const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);
export const emptyRankLedger = () => ({ prereg: RANK_PREREG.id, engine: RANK_ENGINE, hash: RANK_PREREG_HASH, records: [], windows: [] });

/** Chấm các kỳ đã đủ 21 phiên (mỗi kỳ một lần). */
export function scoreRecords(ledger, data, { seed = RANK_PREREG.placebo.seed, paths = RANK_PREREG.placebo.paths, cost = RANK_PORTFOLIO.costPerTurnover } = {}) {
  const done = new Set(ledger.windows.map((w) => w.date)), out = [...ledger.windows];
  for (const rec of ledger.records) {
    if (done.has(rec.date)) continue;
    const c = data.cal.calOf.get(rec.date);
    if (c == null) continue;
    const rets = forwardReturns(data, c, rec.uni.map((u) => u[0]), RANK.horizon);
    if (!rets) continue;
    const rand = rng(seed + c), uni = rec.uni.map(([ticker, sector]) => ({ ticker, sector }));
    let pl = 0; for (let p = 0; p < paths; p++) pl += portfolioReturn(placeboPick(rand, uni, [], RANK_PORTFOLIO.size), rets) - cost * rec.to;
    out.push({ date: rec.date, n: rec.uni.length, uni: r4(universeReturn(rec.uni.map((u) => u[0]), rets)), R: { [rec.lambda]: { net: r4(portfolioReturn(rec.R, rets) - cost * rec.to), to: rec.to, ic: null } },
      mom: { net: r4(portfolioReturn(rec.mom, rets) - cost * rec.toMom), to: rec.toMom }, placebo: r4(pl / paths) });
  }
  return { ...ledger, windows: out.sort((a, b) => (a.date < b.date ? -1 : 1)) };
}

export function createRankService({ service, now = Date.now, log = console, model = RANK_MODEL }) {
  const store = service.store;
  const get = async (k) => (await store.getKv(k).catch(() => null))?.value ?? null;
  const usable = model && model.hash === RANK_PREREG_HASH && Array.isArray(model.w) && model.w.length === RANK.features.length + 1;

  async function onAlphaBuilt({ data }) {
    const started = now();
    if (!data?.cal?.dates?.length) return null;
    const ce = data.cal.dates.length - 1, date = data.cal.dates[ce];
    if (!usable) {
      const doc = { engine: RANK_ENGINE, prereg: RANK_PREREG.id, hash: RANK_PREREG_HASH, label: RANK_LABEL, dataAsOf: date, status: model ? "hệ số không khớp băm prereg — bỏ qua" : "chưa có hệ số (chạy pha dev trên PC rồi điền rankModel.js)", rows: [] };
      await store.setKv(RANK_KV.latest, doc);
      return doc;
    }
    const rows = crossSection(data, ce);
    const ranked = rows.map((r) => ({ ticker: r.ticker, sector: r.sector, p: scoreRank(model, r.x) })).sort((a, b) => b.p - a.p || (a.ticker < b.ticker ? -1 : 1));
    let ledger = (await get(RANK_KV.ledger)) ?? emptyRankLedger();
    if (ledger.hash !== RANK_PREREG_HASH) ledger = { ...emptyRankLedger(), archived: { hash: ledger.hash, records: ledger.records?.length ?? 0 } };
    const last = ledger.records.at(-1), lastC = last ? data.cal.calOf.get(last.date) : null;
    const due = rows.length >= RANK_PREREG.gates.G1.minNames && (!last || (lastC != null ? ce - lastC >= RANK_PORTFOLIO.rebalance : last.date < date));
    if (due && !ledger.records.some((r) => r.date === date)) {
      const R = pickPortfolio(ranked, { held: last?.R ?? [], maxPillars: null }).picks;
      const mom = pickPortfolio(momentumRanked(data, ce), { held: last?.mom ?? [], maxPillars: null }).picks;
      ledger = { ...ledger, records: [...ledger.records, { date, lambda: model.lambda, R, mom, to: r4(turnover(last?.R ?? null, R)), toMom: r4(turnover(last?.mom ?? null, mom)), uni: rows.map((r) => [r.ticker, r.sector]) }].slice(-200) };
    }
    ledger = scoreRecords(ledger, data);
    await store.setKv(RANK_KV.ledger, ledger);
    const forward = ledger.windows.length ? evaluateRank(ledger.windows, { phase: "forward", lambda: model.lambda, srVariance: model.srVariance }) : null;
    const cur = ledger.records.at(-1), curC = cur ? data.cal.calOf.get(cur.date) : null;
    const doc = {
      engine: RANK_ENGINE, prereg: RANK_PREREG.id, hash: RANK_PREREG_HASH, label: RANK_LABEL, dataAsOf: date, builtAt: new Date(now()).toISOString(),
      model: { lambda: model.lambda, trainedTo: model.trainedTo }, universe: rows.length,
      top: ranked.slice(0, 30).map((r, i) => ({ rank: i + 1, ticker: r.ticker, sector: r.sector, p: r4(r.p) })),
      portfolio: cur ? { since: cur.date, picks: cur.R, nextRebalanceIn: curC == null ? 0 : Math.max(0, RANK_PORTFOLIO.rebalance - (ce - curC)) } : null,
      forward: forward ? { windows: ledger.windows.length, need: RANK_PREREG.gates.G1.forwardWindows, verdict: ledger.windows.length < RANK_PREREG.gates.G1.forwardWindows ? "ĐANG GHI" : forward.verdict, gates: Object.fromEntries(Object.entries(forward.gates).map(([k, g]) => [k, g.pass])) } : { windows: 0, need: RANK_PREREG.gates.G1.forwardWindows, verdict: "ĐANG GHI" },
      ms: now() - started,
    };
    await store.setKv(RANK_KV.latest, doc);
    log.info?.(`[quant-rank] ${date}: ${rows.length} mã, sổ ${ledger.records.length} kỳ, chấm ${ledger.windows.length}, ${doc.ms} ms`);
    return doc;
  }

  return { onAlphaBuilt, latest: () => get(RANK_KV.latest) };
}
