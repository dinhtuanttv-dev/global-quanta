// Elliott Pro v5 · EV5 (24/12/2026, docs/elliott-pro-v5/05 §1, §1c) — THƯ VIỆN cách đếm engine theo mã + SỔ KỊCH BẢN `ew-scn-v5`
// + SỔ DẢI CHIẾU `ew-proj-1` (thời gian thực, không nhìn trước). Chỉ chạy khi FEATURE_ELLIOTT_MAP bật (job elliottV5Ledger, 16:25).
//   Mỗi phiên: VNINDEX + mã thanh khoản nhất của universe Siêu Quét (tối đa V5_MAX_SYMBOLS), dựng bản đồ v5 trên lịch sử dài
//   (elliottHistory) với THƯ VIỆN của phiên trước (giữ cách đếm đã thấy -> ổn định), rồi:
//     - ghi kịch bản ew-scn-1.0 MỚI của các cách đếm engine (loggedAt = ngày dữ liệu); chấm kịch bản đang mở CHỈ bằng nến SAU ngày ghi;
//     - ghi dải 25–75% / 10–90% cho sóng đang chạy của cách đếm đang theo dõi; đóng khi sóng đó xác nhận xong ở phiên SAU.
//   Lịch sử cũ (stale) -> vẫn chấm, không ghi mới. Ba bảng chỉ ở kho cục bộ (tiền tố market_elliott_). Không đụng sổ ew-scn-1.0 / ew-v4.
import { buildElliottMap, empiricalBands, evaluateLifecycle, lenOf, nextWaveSpec, positionPath, scenariosForCount, scoreTwoBaselines, waveSpec,
  ELLIOTT_V5_VERSION, BANDS_V1_HASH } from "../vendor/quantCore.mjs";

export const V5_LIBRARY_TABLE = "market_elliott_v5_library";
export const V5_LEDGER_TABLE = "market_elliott_v5_ledger";
export const V5_PROJ_TABLE = "market_elliott_v5_proj";
export const V5_KV_LAST = "elliott:v5:lastRun";
export const V5_MAX_SYMBOLS = 60;
export const V5_LEDGER_VERSION = "ew-scn-v5";
export const V5_PROJ_VERSION = "ew-proj-1";
/** Đặt trước SC-r1 (docs/elliott-pro-v5/05 §1c): chỉ kịch bản ghi SAU ngày này; chạy khi ≥ 300 đã đóng từ ≥ 30 mã; cổng S1–S3 z ≥ 1,96. */
export const SCR1_PREREG = Object.freeze({ registeredAt: "2026-12-24", minClosed: 300, minSymbols: 30, zPass: 1.96, placeboK: 5, placeboSeed: 20261224 });
const TERMINAL = new Set(["target1", "target2", "invalidated", "expired"]);

const fromRows = (rows) => rows.map(([date, open, high, low, close, volume]) => ({ time: date, open, high, low, close, volume: volume ?? 0 }))
  .filter((b) => b.close > 0);
const scKey = (symbol, sc) => `${symbol}|${sc.template}|${sc.anchors.map((a) => a.time).join(",")}`;
const outcomeOf = (lc) => {
  const t = lc.events.map((e) => e.type);
  return t.includes("target1") ? "hit" : lc.triggerPrice != null && t.includes("invalidated") ? "miss" : null;
};

export function createElliottV5Ledger({ store, history, log = console, maxSymbols = V5_MAX_SYMBOLS }) {
  async function universe() {
    const u = (await store.getKv("scanner:universe").catch(() => null))?.value?.tickers ?? [];
    return ["VNINDEX", ...u.map((t) => t.ticker).filter((t) => t && t !== "VNINDEX")].slice(0, maxSymbols);
  }

  async function updateSymbol(symbol) {
    const h = await history.get({ symbol, tf: "D" });
    const bars = fromRows(h.rows ?? []);
    if (bars.length < 120) return { symbol, skipped: "thiếu nến" };
    const prevDoc = (await store.selectRows(V5_LIBRARY_TABLE, { eq: { id: symbol }, limit: 1 }))[0]?.doc;
    const m = buildElliottMap(bars, { symbol, prev: prevDoc?.counts ?? [] });
    if (m.error) return { symbol, skipped: m.error };
    const asOf = m.asOf, fresh = !h.stale;
    await store.upsertRows(V5_LIBRARY_TABLE, [{ id: symbol, symbol, doc: { asOf, version: ELLIOTT_V5_VERSION, bandsHash: BANDS_V1_HASH, activeId: m.activeId, counts: m.counts } }], "id");
    const rows = [];
    const existing = new Map((await store.selectRows(V5_LEDGER_TABLE, { eq: { symbol } })).map((r) => [r.id, r]));
    if (fresh) for (const c of m.counts) {
      if (c.rank == null || c.status === "invalidated" || c.status === "archived") continue;
      for (const sc of scenariosForCount(c, symbol)) {
        const id = scKey(symbol, sc);
        if (existing.has(id) || rows.some((r) => r.id === id)) continue;
        rows.push({ id, symbol, doc: { scenario: sc, countId: c.id, loggedAt: asOf, version: V5_LEDGER_VERSION, state: "waiting", triggerPrice: null, outcome: null, closedAt: null, updatedAt: asOf } });
      }
    }
    let closed = 0;
    for (const r of existing.values()) {
      if (!r.doc || TERMINAL.has(r.doc.state)) continue;
      const lc = evaluateLifecycle(r.doc.scenario, bars, r.doc.loggedAt);
      const outcome = outcomeOf(lc);
      const done = TERMINAL.has(lc.state);
      if (done) closed++;
      rows.push({ ...r, doc: { ...r.doc, state: lc.state, triggerPrice: lc.triggerPrice, outcome, closedAt: done ? (lc.events[lc.events.length - 1]?.time ?? asOf) : null, updatedAt: asOf } });
    }
    if (rows.length) await store.upsertRows(V5_LEDGER_TABLE, rows, "id");
    // Sổ dải chiếu (PJ-r1 Q1): sóng đang chạy của cách đếm đang theo dõi.
    const act = m.counts.find((c) => c.id === m.activeId);
    const proj = [];
    const openProj = new Map((await store.selectRows(V5_PROJ_TABLE, { eq: { symbol } })).filter((r) => r.doc && r.doc.real == null).map((r) => [r.id, r]));
    if (act) for (const node of positionPath(act.structure)) {
      const spec = nextWaveSpec(node);
      const base = `${symbol}|${node.degree}|${node.pattern ?? node.kind}|${node.start.time}`;
      if (fresh && spec?.running && spec.kind) {
        const id = `${base}|${spec.index}`, b = empiricalBands(spec.kind);
        if (b && !openProj.has(id) && !(await store.selectRows(V5_PROJ_TABLE, { eq: { id }, limit: 1 }))[0]) {
          proj.push({ id, symbol, doc: { version: V5_PROJ_VERSION, countId: act.id, kind: spec.kind, index: spec.index, p10: b.p10, p25: b.p25, p50: b.p50, p75: b.p75, p90: b.p90,
            book: b.book, loggedAt: asOf, real: null, closedAt: null } });
        }
      }
      for (let k = 2; k < node.children.length + (node.complete ? 1 : 0); k++) {
        const r = openProj.get(`${base}|${k}`);
        if (!r || r.doc.loggedAt >= asOf || !node.children[k - 1].complete) continue;
        const sp = waveSpec(node, k);
        if (sp && sp.refLen > 0) proj.push({ ...r, doc: { ...r.doc, real: lenOf(sp.from, node.children[k - 1].end) / sp.refLen, closedAt: asOf } });
      }
    }
    if (proj.length) await store.upsertRows(V5_PROJ_TABLE, proj, "id");
    return { symbol, asOf, logged: rows.filter((r) => r.doc.state === "waiting" && r.doc.loggedAt === asOf).length, closed, stale: !fresh, bars };
  }

  async function run() {
    const syms = await universe();
    let ok = 0, failed = 0, closed = 0;
    const barsBySym = new Map();
    for (const s of syms) { // tuần tự (~20 ms CPU / mã), tránh dồn bộ nhớ
      try {
        const r = await updateSymbol(s);
        if (!r.skipped) { ok++; barsBySym.set(s, r.bars); }
        closed += r.closed ?? 0;
      } catch (e) { failed++; log.warn?.(`[elliott-v5] ${s}: ${e.message}`); }
    }
    // Chấm hai chuẩn trên sổ (mô tả, công khai trong summary). Chuẩn giả cần nến -> tính ở đây, lưu KV.
    const all = (await store.selectRows(V5_LEDGER_TABLE, {})).map((r) => r.doc && { symbol: r.symbol, loggedAt: r.doc.loggedAt, dir: r.doc.scenario.dir,
      triggerPrice: r.doc.triggerPrice, target1: r.doc.scenario.targets[0].price, invalidation: r.doc.scenario.invalidation.price, outcome: r.doc.outcome }).filter(Boolean);
    const score = scoreTwoBaselines(all.filter((x) => x.loggedAt > SCR1_PREREG.registeredAt), barsBySym, { seed: SCR1_PREREG.placeboSeed, k: SCR1_PREREG.placeboK });
    barsBySym.clear();
    const res = { at: new Date().toISOString(), symbols: syms.length, ok, failed, closed, version: V5_LEDGER_VERSION, score };
    await store.setKv(V5_KV_LAST, res).catch(() => {});
    return res;
  }

  async function engine(symbol) {
    const doc = (await store.selectRows(V5_LIBRARY_TABLE, { eq: { id: symbol }, limit: 1 }))[0]?.doc ?? null;
    const rows = (await store.selectRows(V5_LEDGER_TABLE, { eq: { symbol } })).map((r) => ({ id: r.id, ...r.doc })).sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1)).slice(0, 40);
    return { symbol, library: doc, scenarios: rows };
  }

  async function summary() {
    const rows = (await store.selectRows(V5_LEDGER_TABLE, {})).map((r) => ({ symbol: r.symbol, ...r.doc })).filter((r) => r.loggedAt);
    const after = rows.filter((r) => r.loggedAt > SCR1_PREREG.registeredAt);
    const closedRows = after.filter((r) => r.triggerPrice != null && r.outcome);
    const syms = new Set(closedRows.map((r) => r.symbol));
    const proj = (await store.selectRows(V5_PROJ_TABLE, {})).map((r) => r.doc).filter(Boolean);
    const pc = proj.filter((p) => p.real != null && p.real > 0);
    const last = await store.getKv(V5_KV_LAST).catch(() => null);
    return {
      version: V5_LEDGER_VERSION, prereg: SCR1_PREREG, logged: rows.length, loggedAfterPrereg: after.length,
      closed: closedRows.length, closedSymbols: syms.size,
      enough: closedRows.length >= SCR1_PREREG.minClosed && syms.size >= SCR1_PREREG.minSymbols,
      score: last?.value?.score ?? null, lastRun: last?.value ? { at: last.value.at, ok: last.value.ok, failed: last.value.failed } : null,
      projections: { version: V5_PROJ_VERSION, logged: proj.length, closed: pc.length,
        cover2575: pc.length ? pc.filter((p) => p.real >= p.p25 && p.real <= p.p75).length / pc.length : null,
        cover1090: pc.length ? pc.filter((p) => p.real >= p.p10 && p.real <= p.p90).length / pc.length : null },
      label: "MÔ TẢ · chưa kiểm định",
    };
  }

  return { run, updateSymbol, engine, summary };
}
