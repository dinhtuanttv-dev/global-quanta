// WISH-r1 (prereg 10/12/2026, docs/than-den/03_PREREG_WISH-r1.md): sổ "Đèn nhớ" — ghi điều ước (W) + nhóm cơ sở (B) mỗi phiên,
// chấm T+5 / T+20 so với VN-Index, trừ phí 0,4%/vòng, vào ở đóng cửa phiên kế tiếp, loại phiên vào tăng sát trần.
// Chỉ thêm, không sửa bản đã chấm (R15). Dưới 30 bản W đã chấm ở T+20: CHƯA ĐỦ MẪU, không nêu tỷ lệ (R14).
import { scoreEntries, wilson } from "../elite/aiRoomLedger.js";
import { loadAdjustedSeries } from "../elite/adjustedCloses.js";

export const WISH_LEDGER_VERSION = "WISH-r1 (prereg 10/12/2026)";
export const WISH_LEDGER = Object.freeze({ horizons: [5, 20], mainH: 20, entryLag: 1, limitUp: 0.067, cost: 0.004, minShow: 30, minVerdict: 60, tPass: 2, maxEntries: 6000, scoreEveryMs: 6 * 3_600_000 });
export const WISH_LEDGER_KEY = "local:genie:wish-ledger:v1";

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const r6 = (x) => (fin(x) ? Math.round(x * 1e6) / 1e6 : null);
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
function tStat(a) {
  if (a.length < 3) return null;
  const m = mean(a), sd = Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
  return sd > 0 ? r6(m / (sd / Math.sqrt(a.length))) : null;
}

/** Bản ghi một phiên từ kết quả buildWishes (chỉ phiên mới nhất, sessionsBehind = 0). */
export function sessionEntries(built, now = Date.now()) {
  if (!built?.date || built.sessionsBehind !== 0) return [];
  const at = new Date(now).toISOString();
  const w = (built.wishes ?? []).map((x) => ({ id: `W|${x.symbol}|${built.date}`, group: "W", ticker: x.symbol, session: built.date, hlRank: x.hlRank ?? null, regime: built.market?.regime ?? null, recordedAt: at, results: {} }));
  const b = (built.baseline ?? []).map((t) => ({ id: `B|${t}|${built.date}`, group: "B", ticker: t, session: built.date, regime: built.market?.regime ?? null, recordedAt: at, results: {} }));
  return [...w, ...b];
}

/** Chỉ thêm bản mới; bản cùng id giữ nguyên (R15). */
export function appendEntries(entries, add, max = WISH_LEDGER.maxEntries) {
  const have = new Set(entries.map((e) => e.id));
  const next = [...entries, ...add.filter((e) => !have.has(e.id))];
  return next.length > max ? next.slice(next.length - max) : next;
}

/** Lợi suất vượt đã trừ phí; bản vào sát trần bị loại. */
const netOf = (e, h, cost) => (e.results?.[h] && !e.results[h].limitUp && fin(e.results[h].excess) ? e.results[h].excess - cost : null);

/** Tổng hợp theo prereg: H1 (W > 0, t theo cụm phiên), H2 (W − B theo phiên), H3 (hai nửa cùng dấu). */
export function summarizeWishes(entries, R = WISH_LEDGER) {
  const horizons = {};
  for (const h of R.horizons) {
    const byS = new Map();
    for (const e of entries) {
      const v = netOf(e, h, R.cost);
      if (v == null) continue;
      const s = byS.get(e.session) ?? { W: [], B: [] };
      s[e.group === "W" ? "W" : "B"].push(v); byS.set(e.session, s);
    }
    const sessions = [...byS.keys()].sort();
    const wMeans = sessions.map((s) => mean(byS.get(s).W)).filter(fin);
    const diffs = sessions.map((s) => { const x = byS.get(s); return x.W.length && x.B.length ? mean(x.W) - mean(x.B) : null; }).filter(fin);
    const wAll = entries.filter((e) => e.group === "W").map((e) => netOf(e, h, R.cost)).filter(fin);
    const half = Math.floor(wMeans.length / 2);
    horizons[h] = {
      n: wAll.length, sessions: wMeans.length, meanExcessNet: r6(mean(wAll)), tCluster: tStat(wMeans),
      beat: wAll.filter((x) => x > 0).length, beatCi90: wilson(wAll.filter((x) => x > 0).length, wAll.length),
      vsBaseline: { sessions: diffs.length, meanDiff: r6(mean(diffs)), t: tStat(diffs) },
      halves: wMeans.length >= 4 ? [r6(mean(wMeans.slice(0, half))), r6(mean(wMeans.slice(half)))] : null,
    };
  }
  const main = horizons[R.mainH];
  let verdict = "CHƯA ĐỦ MẪU";
  if (main.n >= R.minVerdict) {
    const h1 = main.meanExcessNet > 0 && main.tCluster >= R.tPass, h2 = main.vsBaseline.meanDiff > 0 && main.vsBaseline.t >= R.tPass;
    const h3 = Array.isArray(main.halves) && main.halves.every((x) => x > 0);
    verdict = h1 && h2 && h3 ? "ĐẠT" : "KHÔNG ĐẠT";
  }
  const show = main.n >= R.minShow;
  return {
    version: WISH_LEDGER_VERSION, total: entries.length, wishes: entries.filter((e) => e.group === "W").length, horizons, verdict, show,
    labelVi: show ? `${verdict} — WISH-r1, ${main.n} điều ước đã chấm ở T+${R.mainH}.` : `CHƯA ĐỦ MẪU — cần ≥ ${R.minShow} điều ước đã chấm ở T+${R.mainH} (hiện ${main.n}).`,
    methodVi: "Vào ở đóng cửa phiên kế tiếp, giá điều chỉnh, trừ VN-Index và 0,4% phí một vòng; phiên vào tăng sát trần bị loại. Nhóm cơ sở = mọi mã HL ở vùng mua cùng phiên.",
  };
}

export function createWishLedger({ store, adjustedCloses = null, vnIndex, now = Date.now, log = console, rules = WISH_LEDGER }) {
  let chain = Promise.resolve(), lastScored = 0, scoring = null, lastRecorded = null;
  const load = async () => (await store.getKv(WISH_LEDGER_KEY))?.value ?? { version: WISH_LEDGER_VERSION, entries: [] };
  const save = (doc) => store.setKv(WISH_LEDGER_KEY, { ...doc, version: WISH_LEDGER_VERSION, updatedAt: new Date(now()).toISOString() });
  const serial = (fn) => (chain = chain.then(fn, fn));
  return {
    /** Ghi phiên (tất định từ tài liệu HL — không phụ thuộc người xem). Bỏ qua nếu phiên này đã ghi. */
    record(built) {
      const add = sessionEntries(built, now());
      if (!add.length || lastRecorded === built.date) return Promise.resolve();
      return serial(async () => {
        const doc = await load();
        await save({ ...doc, entries: appendEntries(doc.entries ?? [], add, rules.maxEntries) });
        lastRecorded = built.date;
      }).catch((e) => log.warn?.(`[genie-ledger] ghi: ${e.message}`));
    },
    score({ force = false } = {}) {
      if (scoring) return scoring;
      if (!force && now() - lastScored < rules.scoreEveryMs) return Promise.resolve(null);
      scoring = serial(async () => {
        const doc = await load(), entries = doc.entries ?? [];
        lastScored = now();
        const pending = entries.filter((e) => rules.horizons.some((h) => !e.results?.[h]));
        if (!pending.length) return summarizeWishes(entries, rules);
        const vn = await vnIndex();
        const from = pending.map((e) => e.session).sort()[0], to = vn.length ? vn[vn.length - 1][0] : from;
        const series = await loadAdjustedSeries({ adjustedCloses, store, symbols: [...new Set(pending.map((e) => e.ticker))], from, to, log });
        const next = scoreEntries(entries, series, vn, rules);
        await save({ ...doc, entries: next });
        return summarizeWishes(next, rules);
      }).catch((e) => { log.warn?.(`[genie-ledger] chấm: ${e.message}`); return null; }).finally(() => { scoring = null; });
      return scoring;
    },
    async read({ limit = 30 } = {}) {
      const doc = await load(), entries = doc.entries ?? [];
      const recent = entries.filter((e) => e.group === "W").slice(-Math.min(Math.max(1, Number(limit) || 30), 120)).reverse();
      return { version: WISH_LEDGER_VERSION, rules, updatedAt: doc.updatedAt ?? null, summary: summarizeWishes(entries, rules), recent };
    },
  };
}
