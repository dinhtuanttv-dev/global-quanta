// WISH-r1 (prereg 10/12/2026, docs/than-den/03_PREREG_WISH-r1.md): sổ "Đèn nhớ" — ghi điều ước (W) + nhóm cơ sở (B) mỗi phiên,
// chấm T+5 / T+20 so với VN-Index, trừ phí 0,4%/vòng, vào ở đóng cửa phiên kế tiếp, loại phiên vào tăng sát trần.
// Chỉ thêm, không sửa bản đã chấm (R15). Dưới 30 bản W đã chấm ở T+20: CHƯA ĐỦ MẪU, không nêu tỷ lệ (R14).
import { scoreEntries, wilson } from "../elite/aiRoomLedger.js";
import { loadAdjustedSeries } from "../elite/adjustedCloses.js";
import { isTradingDay } from "../calendar.js";
import { buildWishes } from "./wishRules.js";

export const WISH_LEDGER_VERSION = "WISH-r1 (prereg 10/12/2026)";
export const WISH_LEDGER = Object.freeze({ horizons: [5, 20], mainH: 20, entryLag: 1, limitUp: 0.067, cost: 0.004, minShow: 30, minVerdict: 60, tPass: 2, maxEntries: 6000, scoreEveryMs: 6 * 3_600_000 });
export const WISH_LEDGER_KEY = "local:genie:wish-ledger:v1";
// Sổ tiến bắt đầu từ phiên prereg (R15). Mọi phiên TRƯỚC mốc này chỉ vào sổ HỒI CỨU, không bao giờ vào phán quyết.
export const WISH_FORWARD_FROM = "2026-12-10";
// WISH-r1h (10/12/2026): dựng lại điều ước từ tài liệu Elite HL ĐÃ KHOÁ từng phiên (12/11 → 09/12), chấm cùng quy tắc WISH-r1.
// Chỉ MÔ TẢ: quy tắc chọn điều ước được viết sau khi đã thấy giai đoạn này, nên không dùng cho phán quyết (prereg 03, mục 6).
export const WISH_RETRO_VERSION = "WISH-r1h (hồi cứu 12/11–09/12/2026, mô tả)";
export const WISH_RETRO_KEY = "local:genie:wish-ledger:retro:v1";
export const WISH_RETRO = Object.freeze({ from: "2026-11-12", to: "2026-12-09", openUtc: "02:00:00Z" });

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
export function summarizeWishes(entries, R = WISH_LEDGER, { retro = false } = {}) {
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
      show: wAll.length >= R.minShow, n: wAll.length, sessions: wMeans.length, meanExcessNet: r6(mean(wAll)), tCluster: tStat(wMeans),
      beat: wAll.filter((x) => x > 0).length, beatCi90: wilson(wAll.filter((x) => x > 0).length, wAll.length),
      vsBaseline: { sessions: diffs.length, meanDiff: r6(mean(diffs)), t: tStat(diffs) },
      halves: wMeans.length >= 4 ? [r6(mean(wMeans.slice(0, half))), r6(mean(wMeans.slice(half)))] : null,
    };
  }
  const main = horizons[R.mainH];
  if (retro) {
    const shown = R.horizons.filter((h) => horizons[h].show).map((h) => `T+${h}`);
    return {
      version: WISH_RETRO_VERSION, total: entries.length, wishes: entries.filter((e) => e.group === "W").length, sessions: new Set(entries.map((e) => e.session)).size,
      horizons, verdict: "HỒI CỨU", show: shown.length > 0,
      labelVi: `HỒI CỨU — chỉ mô tả, không dùng cho phán quyết WISH-r1. ${shown.length ? `Đủ ${R.minShow} mẫu ở ${shown.join(", ")}.` : `Chưa đủ ${R.minShow} mẫu ở kỳ hạn nào.`}`,
      methodVi: "Dựng lại từ tài liệu Elite HL đã khoá của từng phiên (chỉ nhận tài liệu dựng trước giờ mở cửa phiên kế tiếp), chọn điều ước bằng đúng quy tắc hiện hành, chấm như sổ tiến. Quy tắc được viết sau khi đã thấy giai đoạn này nên kết quả có thể đẹp hơn thực tế.",
    };
  }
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

/** Tài liệu phiên `date` có được dựng TRƯỚC giờ mở cửa phiên kế tiếp không (chống nhìn trước khi hồi cứu). */
export function isPointInTime(doc, nextSession, openUtc = WISH_RETRO.openUtc) {
  if (!doc?.date || !doc.builtAt || !nextSession) return false;
  const limit = Date.parse(`${nextSession}T${openUtc}`), built = Date.parse(doc.builtAt);
  const added = doc.pzAddedAt ? Date.parse(doc.pzAddedAt) : null;
  return Number.isFinite(built) && built < limit && (added == null || added < limit);
}

/** Bản ghi hồi cứu: docs = tài liệu Elite HL đã khoá theo phiên. Trả { entries, sessions[] } — mỗi phiên kèm lý do nhận / loại. */
export function retroEntries(docs, { nextSessionOf, forwardFrom = WISH_FORWARD_FROM, recordedAt = new Date().toISOString() } = {}) {
  const entries = [], sessions = [];
  for (const doc of [...docs].filter(Boolean).sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
    if (!(doc.date < forwardFrom)) continue;
    if (!doc.hl) { sessions.push({ date: doc.date, status: "NO_HL" }); continue; }
    if (!isPointInTime(doc, nextSessionOf(doc.date))) { sessions.push({ date: doc.date, status: "LATE_BUILD", builtAt: doc.builtAt }); continue; }
    const built = buildWishes({ ...doc, freshness: null });
    sessions.push({ date: doc.date, status: built.status, wishes: built.wishes.map((w) => w.symbol), baseline: built.baseline.length });
    if (built.status !== "OK") continue;
    for (const e of sessionEntries({ ...built, sessionsBehind: 0 })) entries.push({ ...e, id: `R${e.id}`, retro: true, recordedAt });
  }
  return { entries, sessions };
}

/**
 * Lịch dự kiến sổ tiến (ƯỚC TÍNH, không phải kết quả): giả định mỗi phiên tới ghi trung bình `perSession` điều ước như các phiên đã ghi.
 * Một điều ước phiên s được chấm T+h ở phiên s + entryLag + h.
 */
/** Phiên thứ n SAU `from` (lịch có nghỉ lễ), quét tới 2 năm — null nếu không tìm được. */
export function sessionAfter(from, n, isTrading = (d) => isTradingDay(new Date(`${d}T03:00:00Z`))) {
  if (n <= 0) return from;
  const d = new Date(`${from}T00:00:00Z`);
  for (let k = 0, guard = 0; guard < 730; guard++) {
    d.setUTCDate(d.getUTCDate() + 1);
    const s = d.toISOString().slice(0, 10);
    if (isTrading(s) && ++k === n) return s;
  }
  return null;
}

export function forwardSchedule(entries, R = WISH_LEDGER, { today, after = sessionAfter } = {}) {
  const w = entries.filter((e) => e.group === "W" && !e.retro);
  const sessions = [...new Set(w.map((e) => e.session))].sort();
  if (!sessions.length) return null;
  const perSession = w.length / sessions.length;
  const first = sessions[0];
  const target = (need) => {
    const k = Math.ceil(need / Math.max(perSession, 0.1));
    const rec = after(first, k - 1); // phiên ghi thứ k (1 = phiên đầu)
    const scored = rec ? after(rec, R.entryLag + R.mainH) : null;
    return { need, recordSessions: k, lastRecordSession: rec, scoredOn: scored };
  };
  return {
    perSession: r6(perSession), recordedSessions: sessions.length, firstSession: first, today: today ?? null,
    show: target(R.minShow), verdict: target(R.minVerdict),
    noteVi: `Ước tính theo lịch phiên (có ngày nghỉ lễ), giả định trung bình ${String(Math.round(perSession * 10) / 10).replace(".", ",")} điều ước mỗi phiên như đã ghi; phiên không có điều ước sẽ làm lùi ngày.`,
  };
}

export function createWishLedger({ store, adjustedCloses = null, vnIndex, now = Date.now, log = console, rules = WISH_LEDGER }) {
  let chain = Promise.resolve(), lastScored = 0, scoring = null, lastRecorded = null;
  const load = async () => (await store.getKv(WISH_LEDGER_KEY))?.value ?? { version: WISH_LEDGER_VERSION, entries: [] };
  const save = (doc) => store.setKv(WISH_LEDGER_KEY, { ...doc, version: WISH_LEDGER_VERSION, updatedAt: new Date(now()).toISOString() });
  const serial = (fn) => (chain = chain.then(fn, fn));
  const loadRetro = async () => (await store.getKv(WISH_RETRO_KEY))?.value ?? null;
  const saveRetro = (doc) => store.setKv(WISH_RETRO_KEY, { ...doc, version: WISH_RETRO_VERSION, updatedAt: new Date(now()).toISOString() });
  let retroBuilding = null, retroLastScored = 0;
  async function scoreBook(entries) {
    const pending = entries.filter((e) => rules.horizons.some((h) => !e.results?.[h]));
    if (!pending.length) return entries;
    const vn = await vnIndex();
    if (!vn.length) return entries;
    const from = pending.map((e) => e.session).sort()[0], to = vn.length ? vn[vn.length - 1][0] : from;
    const series = await loadAdjustedSeries({ adjustedCloses, store, symbols: [...new Set(pending.map((e) => e.ticker))], from, to, log });
    return scoreEntries(entries, series, vn, rules);
  }
  return {
    /**
     * Dựng sổ hồi cứu MỘT LẦN (bản đã dựng giữ nguyên — chỉ thêm), sau đó chấm tiếp theo nhịp như sổ tiến.
     * loadDoc(date) → tài liệu Elite HL đã khoá của phiên đó (hoặc null).
     */
    ensureRetro(loadDoc, { force = false } = {}) {
      if (retroBuilding) return retroBuilding;
      retroBuilding = serial(async () => {
        let doc = await loadRetro();
        if (!doc || force) {
          const dates = [];
          for (let d = WISH_RETRO.from; d && d <= WISH_RETRO.to; d = sessionAfter(d, 1)) dates.push(d);
          const docs = await Promise.all(dates.map((d) => loadDoc(d).catch(() => null)));
          const built = retroEntries(docs.filter(Boolean), { nextSessionOf: (d) => sessionAfter(d, 1), recordedAt: new Date(now()).toISOString() });
          doc = { entries: appendEntries(doc?.entries ?? [], built.entries, rules.maxEntries), sessions: built.sessions, builtAt: new Date(now()).toISOString() };
          await saveRetro(doc);
          retroLastScored = 0;
        }
        if (force || now() - retroLastScored >= rules.scoreEveryMs) {
          retroLastScored = now();
          const next = await scoreBook(doc.entries ?? []);
          if (next !== doc.entries) { doc = { ...doc, entries: next }; await saveRetro(doc); }
        }
        return doc;
      }).catch((e) => { log.warn?.(`[genie-ledger] hồi cứu: ${e.message}`); return null; }).finally(() => { retroBuilding = null; });
      return retroBuilding;
    },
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
        const next = await scoreBook(entries);
        if (next === entries) return summarizeWishes(entries, rules);
        await save({ ...doc, entries: next });
        return summarizeWishes(next, rules);
      }).catch((e) => { log.warn?.(`[genie-ledger] chấm: ${e.message}`); return null; }).finally(() => { scoring = null; });
      return scoring;
    },
    async read({ limit = 30 } = {}) {
      const doc = await load(), entries = doc.entries ?? [];
      const lim = Math.min(Math.max(1, Number(limit) || 30), 120);
      const recent = entries.filter((e) => e.group === "W").slice(-lim).reverse();
      const rd = await loadRetro().catch(() => null), re = rd?.entries ?? [];
      const retro = rd ? {
        version: WISH_RETRO_VERSION, builtAt: rd.builtAt ?? null, updatedAt: rd.updatedAt ?? null, sessions: rd.sessions ?? [],
        summary: summarizeWishes(re, rules, { retro: true }), recent: re.filter((e) => e.group === "W").slice(-lim).reverse(),
      } : null;
      return { version: WISH_LEDGER_VERSION, rules, forwardFrom: WISH_FORWARD_FROM, updatedAt: doc.updatedAt ?? null, summary: summarizeWishes(entries, rules), recent,
        schedule: forwardSchedule(entries, rules), retro };
    },
  };
}
