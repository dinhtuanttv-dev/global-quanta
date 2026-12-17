// Radar A-r1 — dịch vụ Gateway (sau công tắc FEATURE_SECTOR_RADAR). Chạy NGAY SAU job Top 20 (16:10) trên dữ liệu prepareAlpha
// đã nạp — không nạp lại chuỗi. Đọc thêm: KV matrix:shares (số cổ phiếu), 1 ngày market_daily (sàn). Ghi: radar:latest,
// radar:ledger (sổ ghi tiến A-r1), radar:pit (ảnh chụp quyền số top 60 + thay đổi ICB cấp 2 theo ngày, nền dữ liệu phương án B).
import { PORTFOLIO, PREREG, RADAR_ENGINE, RADAR_KV, RADAR_LABEL, RADAR_LEDGER_KV, RADAR_PIT_KV, RADAR_PREREG_HASH, RA } from "./radarDefs.js";
import { computeRadar, impactMap } from "./radarEngine.js";
import { pickPortfolio } from "./radarPortfolio.js";
import { appendRecord, emptyLedger, rebalanceDue, summarizeLedger } from "./radarLedger.js";
import { momentumRanked } from "./radarSim.js";
import { describeRows } from "./radarDescribe.js";

export const SHARES_KV = "matrix:shares";
export const PIT_MAX = 800;
const PIT_TOP = 60;

/** Cập nhật ảnh chụp theo thời điểm (chỉ thêm). */
export function updatePit(pit, date, { weights, sectorOf }) {
  const out = { version: 1, icbSince: pit?.icbSince ?? null, days: [...(pit?.days ?? [])], icb: { ...(pit?.icb ?? {}) }, icbChanges: [...(pit?.icbChanges ?? [])] };
  if (!out.days.some((d) => d.date === date)) {
    out.days.push({ date, top: weights.slice(0, PIT_TOP).map(([t, w]) => [t, Math.round(w * 1e5) / 1e5]) });
    if (out.days.length > PIT_MAX) out.days = out.days.slice(-PIT_MAX);
  }
  const first = !pit?.icb;
  for (const [t, s] of sectorOf) {
    if (out.icb[t] === s) continue;
    if (!first) out.icbChanges.push({ date, ticker: t, from: out.icb[t] ?? null, to: s });
    out.icb[t] = s;
  }
  if (out.icbChanges.length > 2000) out.icbChanges = out.icbChanges.slice(-2000);
  out.icbSince ||= date;
  return out;
}

export function createRadarService({ service, now = Date.now, log = console }) {
  const store = service.store;

  async function hoseSet() {
    const dates = await store.getMarketDailyDates();
    const last = dates.at(-1);
    const rows = last ? await store.getMarketDailyByDate(last) : [];
    return new Set(rows.filter((r) => r.exchange === "HOSE").map((r) => String(r.symbol).toUpperCase()));
  }

  /** Gọi bởi alphaService sau khi dựng Top 20. Lỗi ở đây không được làm hỏng Top 20 (bên gọi bắt lỗi). */
  async function onAlphaBuilt({ data, top20Doc, sectorNames = new Map(), seriesOf = null }) {
    const started = now();
    const ce = data.cal.dates.length - 1, date = data.cal.dates[ce];
    const sharesDoc = (await store.getKv(SHARES_KV).catch(() => null))?.value ?? null;
    const shares = new Map(Object.entries(sharesDoc?.map ?? {}).filter(([, v]) => v > 0));
    const hose = await hoseSet().catch(() => new Set());
    const impactOf = shares.size && hose.size ? impactMap(data, ce, { shares, hose }) : new Map();
    const rad = computeRadar(data, ce, { impactOf, shares });
    // lớp mô tả: hạng 5 / 20 phiên trước (cùng engine), giai đoạn + nền SEPA, đường RS — không đổi A1 / sổ / danh mục
    const past = (h) => (ce - h >= 0 ? computeRadar(data, ce - h, { withFund: false }) : null);
    const p5 = past(5), p20 = past(20);
    const rankMap = (r) => (r ? new Map(r.rows.map((x) => [x.ticker, x.rank])) : undefined);
    describeRows(data, ce, rad.rows, { seriesOf, rankAt: { d5: rankMap(p5), d20: rankMap(p20) } });
    const s5 = new Map((p5?.sectors ?? []).map((s) => [s.code, s.S]));
    for (const s of rad.sectors) { const o = s5.get(s.code); s.dS5 = o != null && s.S != null ? Math.round((s.S - o) * 10) / 10 : null; }
    const isPillar = (t) => (impactOf.get(t)?.rank ?? Infinity) <= RA.pillarTop;

    let ledger = (await store.getKv(RADAR_LEDGER_KV).catch(() => null))?.value ?? emptyLedger();
    if (ledger.hash !== RADAR_PREREG_HASH) ledger = { ...emptyLedger(), archived: { hash: ledger.hash, records: ledger.records?.length ?? 0 } };
    const last = ledger.records.at(-1);
    const byA0 = [...rad.rows].sort((a, b) => b.A0 - a.A0 || a.ticker.localeCompare(b.ticker));
    const book = pickPortfolio(rad.rows, { held: last?.A1 ?? [], isPillar });
    const due = rebalanceDue(ledger, data.cal, ce);
    if (due) {
      ledger = appendRecord(ledger, {
        date, regime: rad.context.regime,
        A1: book.picks,
        A0: pickPortfolio(byA0, { held: last?.A0 ?? [], isPillar }).picks,
        mom: pickPortfolio(momentumRanked(data, ce), { held: last?.mom ?? [], maxPillars: null }).picks,
        M1: top20Doc?.dataAsOf === date ? (top20Doc.top20 ?? []).map((x) => x.ticker) : null,
        universe: rad.rows.map((r) => [r.ticker, r.sector]),
      });
      await store.setKv(RADAR_LEDGER_KV, ledger);
    }
    const weights = [...impactOf].map(([t, x]) => [t, x.weight]).sort((a, b) => b[1] - a[1]);
    const sectorOf = new Map(data.items.filter((it) => it.sector).map((it) => [it.ticker, it.sector]));
    const pit = updatePit((await store.getKv(RADAR_PIT_KV).catch(() => null))?.value ?? null, date, { weights, sectorOf });
    await store.setKv(RADAR_PIT_KV, pit);

    // danh mục đang nắm = bản ghi cuối của sổ (ngày cân bằng: vừa ghi); ứng viên = chọn lại theo điểm hôm nay
    const held = ledger.records.at(-1)?.A1 ?? book.picks, heldSince = ledger.records.at(-1)?.date ?? null;
    const m1Rank = new Map([...(top20Doc?.top20 ?? []), ...(top20Doc?.others ?? [])].map((x) => [x.ticker, x.rank]));
    const name = (c) => (c == null ? "Chưa phân loại" : sectorNames.get(c) ?? c);
    const lastC = ledger.records.length ? data.cal.calOf.get(ledger.records.at(-1).date) : null;
    const doc = {
      engine: RADAR_ENGINE, prereg: PREREG.id, hash: RADAR_PREREG_HASH, label: RADAR_LABEL,
      dataAsOf: date, builtAt: new Date(now()).toISOString(), universe: rad.n,
      context: { ...rad.context, leadersByTier: Object.fromEntries(["Lớn", "Vừa", "Nhỏ"].map((t) => [t, rad.rows.filter((r) => r.leader && r.tier === t).length])),
        rsLeadsPrice: rad.rows.filter((r) => r.rsLeadsPrice).length, breakouts: rad.rows.filter((r) => r.base?.status === "BREAKOUT").length },
      shares: { source: "VNDirect finfo OUTSTANDING_SHARES", fetchedAt: sharesDoc?.fetchedAt ?? null, hose: impactOf.size },
      sectors: rad.sectors.map((s) => ({ ...s, name: name(s.code) })),
      rows: rad.rows.map((r) => ({ ...r, sectorName: name(r.sector), m1Rank: m1Rank.get(r.ticker) ?? null, inBook: held.includes(r.ticker) })),
      portfolio: {
        picks: held, since: heldSince, candidate: book.picks, cash: Math.round((1 - held.length / PORTFOLIO.size) * 100),
        excluded: book.excluded.slice(0, 15),
        rebalancedToday: due, nextRebalanceIn: lastC == null ? 0 : Math.max(0, PORTFOLIO.rebalance - (ce - lastC)),
        rules: { size: PORTFOLIO.size, perSector: PORTFOLIO.perSector, maxPillars: PORTFOLIO.maxPillars, keepTop: PORTFOLIO.keepTop, rebalance: PORTFOLIO.rebalance },
      },
      ledger: summarizeLedger(ledger, data),
      pit: { days: pit.days.length, since: pit.days[0]?.date ?? null, icbChanges: pit.icbChanges.length },
    };
    await store.setKv(RADAR_KV, doc);
    log.info?.(`[radar] ${date}: ${rad.n} mã, ${rad.sectors.length} ngành, sổ ${ledger.records.length}${due ? " (+1)" : ""}, ${now() - started} ms`);
    return doc;
  }

  return {
    onAlphaBuilt,
    async latest() { return (await store.getKv(RADAR_KV).catch(() => null))?.value ?? null; },
  };
}
