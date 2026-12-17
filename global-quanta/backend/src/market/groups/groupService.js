// Nhóm cổ phiếu NG-v1 — job buildStockGroups (16:05 ngày GD, sau buildSectorRotation 15:50). Chỉ chạy khi FEATURE_STOCK_GROUPS bật.
// Đọc kho (market_daily từng ngày, matrix:shares, ICB, thành phần rổ); ghi KV groups:latest + sổ groups:ledger + lưu trữ rổ groups:index-archive.
import { createPanelBuilder } from "./panel.js";
import { alignBench, bankSymbols, classifyAt, groupIndicators, hypothesisPicks, forwardExcess } from "./groupEngine.js";
import { appendSignals, emptyLedger, scoreLedger, summarizeLedger } from "./groupLedger.js";
import { FAMILIES, GROUPS, GROUPS_ENGINE, GROUPS_INDEX_ARCHIVE_KV, GROUPS_KV, GROUPS_LEDGER_KV, INDEX_CODES, NG, NG_PREREG_HASH, PREREG, EVIDENCE_LABEL } from "./groupDefs.js";
import { ICB_KV } from "../sectors/icbTaxonomy.js";

export const SHARES_KV = "matrix:shares"; // Trading Matrix làm mới mỗi 24 giờ (VNDirect OUTSTANDING_SHARES)
export const INDEX_ARCHIVE_MAX = 400;
export const MEMBERS_CAP = 300;

/** Thêm bản thành phần rổ nếu khác bản cuối (chỉ thêm). Trả archive mới. */
export function updateIndexArchive(archive, date, current) {
  const snaps = [...(archive?.snapshots ?? [])];
  const norm = Object.fromEntries(Object.entries(current).filter(([, v]) => v?.length).map(([k, v]) => [k, [...new Set(v)].sort()]));
  if (!Object.keys(norm).length) return { snapshots: snaps };
  const last = snaps.at(-1);
  const merged = { ...(last?.members ?? {}), ...norm };
  const same = last && JSON.stringify(last.members) === JSON.stringify(merged);
  if (!same && (!last || last.date !== date)) snaps.push({ date, members: merged });
  else if (!same) snaps[snaps.length - 1] = { date, members: merged };
  return { snapshots: snaps.slice(-INDEX_ARCHIVE_MAX) };
}
/** Thành phần rổ tại ngày d: bản lưu gần nhất có ngày ≤ d; chưa có -> bản sớm nhất (ghi cờ). */
export function indexMembersAt(archive, d) {
  const snaps = archive?.snapshots ?? [];
  let pick = null;
  for (const s of snaps) if (s.date <= d) pick = s;
  const fallback = !pick && snaps.length > 0;
  pick ??= snaps[0] ?? null;
  return { members: Object.fromEntries(Object.entries(pick?.members ?? {}).map(([k, v]) => [k, new Set(v)])), asOf: pick?.date ?? null, fallback };
}

export function createGroupService({ service, now = Date.now, log = console }) {
  const store = service.store;

  async function currentComponents() {
    const out = {}, errors = [];
    for (const [id, codes] of Object.entries(INDEX_CODES)) {
      for (const code of codes) {
        try { const r = await service.getIndexComponents(code); if (r?.symbols?.length) { out[id] = r.symbols; break; } }
        catch (e) { errors.push(`${code}: ${String(e.message).slice(0, 80)}`); }
      }
    }
    return { out, errors };
  }

  async function build() {
    const started = now();
    let heapPeak = process.memoryUsage().heapUsed;
    const sample = () => { const h = process.memoryUsage().heapUsed; if (h > heapPeak) heapPeak = h; };
    const allDates = await store.getMarketDailyDates();
    const dates = allDates.slice(-NG.windowSessions);
    if (dates.length < 30) throw new Error(`market_daily chỉ có ${dates.length} phiên.`);
    const builder = createPanelBuilder(dates);
    for (const d of dates) { builder.add(d, await store.getMarketDailyByDate(d)); if (d.endsWith("5")) sample(); }
    const P = builder.finalize(); sample();
    const t = P.T - 1, asOf = P.dates[t];
    const bench = alignBench(P, await store.getBars("VNINDEX", dates[0], asOf));
    if (!(bench[t] > 0)) throw new Error("Thiếu VN-Index phiên cuối.");
    const sharesDoc = (await store.getKv(SHARES_KV).catch(() => null))?.value ?? null;
    const shares = new Map(Object.entries(sharesDoc?.map ?? {}).filter(([, v]) => v > 0));
    const icb = (await store.getKv(ICB_KV).catch(() => null))?.value ?? null;
    const banks = bankSymbols(icb);
    const comp = await currentComponents();
    const archive = updateIndexArchive((await store.getKv(GROUPS_INDEX_ARCHIVE_KV).catch(() => null))?.value ?? null, asOf, comp.out);
    await store.setKv(GROUPS_INDEX_ARCHIVE_KV, archive);
    const ctxAt = (d) => { const im = indexMembersAt(archive, d); return { ctx: { shares, banks, indexMembers: im.members }, im }; };

    const { ctx, im } = ctxAt(asOf);
    const cls = classifyAt(P, t, ctx);
    let mv = 0, mv20 = 0;
    for (let s = 0; s < P.N; s++) for (let j = Math.max(0, t - 19); j <= t; j++) { const v = P.value[s * P.T + j]; if (v > 0) { mv20 += v; if (j === t) mv += v; } }
    const rowsFor = (scope) => GROUPS.map((g) => {
      const members = cls[scope].get(g.id) ?? [];
      const ind = groupIndicators(P, t, members, { bench, stats: cls.stats, marketValue: mv, marketValue20: mv20 });
      const symbols = members.map((s) => [P.symbols[s], cls.stats.med20[s]]).sort((a, b) => (b[1] || 0) - (a[1] || 0)).slice(0, MEMBERS_CAP).map(([x]) => x);
      return { id: g.id, family: g.family, label: g.label, ...ind, symbols };
    });
    const scopes = { all: rowsFor("all"), tradable: rowsFor("tradable") }; sample();

    // Sổ ghi tiến: ghi tín hiệu phiên cuối, chấm bản ghi đã đủ h phiên (phân nhóm lại tại đúng ngày ghi, chỉ dữ liệu ≤ ngày đó).
    const ledger = (await store.getKv(GROUPS_LEDGER_KV).catch(() => null))?.value ?? emptyLedger();
    const picks = hypothesisPicks(P, t, cls, bench);
    const appended = appendSignals(ledger, asOf, picks);
    const tOf = new Map(P.dates.map((d, i) => [d, i])), allIdx = new Map(allDates.map((d, i) => [d, i])), clsCache = new Map([[asOf, cls]]);
    const clsAt = (d) => { if (!clsCache.has(d)) clsCache.set(d, classifyAt(P, tOf.get(d), ctxAt(d).ctx)); return clsCache.get(d); };
    const scoring = scoreLedger(ledger, {
      score: (d, h, p) => { const i = tOf.get(d); return i == null || i + h > t ? null : forwardExcess(P, i, h, p, clsAt(d)); },
      expired: (d) => d < P.dates[0],
    });
    await store.setKv(GROUPS_LEDGER_KV, ledger);
    const ledgerSummary = summarizeLedger(ledger, { today: asOf, dateIndex: (d) => allIdx.get(d) ?? null });
    sample();

    const doc = {
      engine: GROUPS_ENGINE, prereg: PREREG.id, hash: NG_PREREG_HASH, evidence: EVIDENCE_LABEL,
      asOf, generatedAt: new Date(now()).toISOString(), families: FAMILIES, rules: NG,
      scopes, picksToday: picks, ledger: ledgerSummary,
      quality: {
        sessions: P.T, firstDate: P.dates[0], symbols: P.N, present: cls.stats.present.reduce((a, b) => a + b, 0),
        missingShares: cls.missingShares, sharesFetchedAt: sharesDoc?.fetchedAt ?? null, banks: banks.size,
        indexAsOf: im.asOf, indexFallback: im.fallback, indexArchive: archive.snapshots.length, indexErrors: comp.errors,
        benchDate: asOf, shortHistory: P.T < NG.week52,
      },
    };
    await store.setKv(GROUPS_KV, doc);
    const ms = now() - started, heapMb = Math.round(heapPeak / 1048576);
    log.info?.(`[groups] ${asOf}: ${P.N} mã × ${P.T} phiên, sổ +${appended} / chấm ${scoring.scored}, ${ms} ms, đỉnh heap ${heapMb} MB`);
    return { asOf, symbols: P.N, sessions: P.T, appended, scored: scoring.scored, lost: scoring.lost, ms, heapPeakMb: heapMb };
  }

  return { jobs: { buildStockGroups: build }, latest: async () => (await store.getKv(GROUPS_KV).catch(() => null))?.value ?? null };
}

export const GROUPS_SCHEDULE = [{ name: "buildStockGroups", at: "16:05", tradingDayOnly: true }];
