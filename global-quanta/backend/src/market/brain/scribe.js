// Bộ não AI Thần đèn (B1) — tác nhân GHI CHÉP: mỗi vòng đọc tài liệu Gateway đã có, dựng ghi chú, chỉ ghi tệp đổi nội dung.
// Lần chạy đầu dựng lại lịch sử từ tài liệu Elite đã khoá (từ 12/11/2026); về sau chỉ xử lý phiên mới / tài liệu đổi (R24).
import { BRAIN_GENERATOR, catalystNote, fullPath, hlLedgerNote, mergeHistory, sectorNotes, sessionNote, tickerNote, tickerRowsOf, wishLedgerNote } from "./notes.js";
import { BRAIN_STATE_FILE } from "./vault.js";
import { isPointInTime, sessionAfter } from "../genie/wishLedger.js";
import { arlLedgerNote, roomNote } from "./roomNotes.js";

export const SCRIBE_RULES = Object.freeze({ backfillFrom: "2026-11-12", maxBackfill: 120 });

// T-077 FEATURE_BRAIN_ROOM: getRoom() → { records: [{ ticker, record }], ledger } (vòng nền Phòng họp AI + sổ ARL-v1);
// flags() → { room, private }. room tắt = y như main (không gọi getRoom). private tắt thì ghi chú Phòng họp chỉ có số đếm, không lời văn.
export function createScribe({ vault, getDecision, getTopbar = async () => null, getCatalysts = async () => null, getWishLedger = async () => null, getRoom = async () => null, flags = () => ({}), now = Date.now, log = console, rules = SCRIBE_RULES }) {
  let running = null, lastRun = null;

  async function runOnce() {
    const t0 = now();
    const svc = getDecision?.();
    if (!svc?.decision) return { ok: false, reasonVi: "Chưa có dịch vụ quyết định Elite." };
    const state = (await vault.readJson(BRAIN_STATE_FILE, null)) ?? { generator: BRAIN_GENERATOR, sessions: {}, tickers: {}, catalystAt: null, backfilledAt: null };
    const latest = await svc.decision(null);
    if (!latest?.date) return { ok: false, reasonVi: "Chưa có tài liệu Elite." };

    const dates = [];
    if (!state.backfilledAt) {
      for (let d = rules.backfillFrom; d && d < latest.date && dates.length < rules.maxBackfill; d = sessionAfter(d, 1)) dates.push(d);
    }
    dates.push(latest.date);

    let written = 0, skipped = 0;
    const put = async ({ path, md }) => { (await vault.write(fullPath(path), md)) ? written++ : skipped++; };
    const touched = new Set(), done = [];
    let topbar = null;
    try { topbar = await getTopbar(); } catch (e) { log.warn?.(`[brain] thanh trên: ${e.message}`); }

    let lastDoc = null;
    for (const date of dates) {
      const doc = date === latest.date ? await svc.decision(date).catch(() => null) ?? latest : await svc.decision(date).catch(() => null);
      if (!doc?.date) continue;
      lastDoc = doc;
      const key = `${doc.builtAt ?? ""}|${doc.pzAddedAt ?? ""}|${(doc.candidates ?? []).length}`;
      if (state.sessions[doc.date] === key) continue;
      const retro = !isPointInTime(doc, sessionAfter(doc.date, 1));
      await put(sessionNote(doc, { topbar: doc.date === latest.date ? topbar : null, retro }));
      // R24: lịch sử từng mã chỉ thêm — phiên đã có trong lịch sử không bị ghi đè dù tài liệu được dựng lại.
      for (const row of tickerRowsOf(doc, { retro })) {
        const { ticker, ...rest } = row;
        state.tickers[ticker] = mergeHistory(state.tickers[ticker], [rest]);
        touched.add(ticker);
      }
      state.sessions[doc.date] = key;
      done.push(doc.date);
    }

    let catalyst = null;
    try { catalyst = await getCatalysts(); } catch (e) { log.warn?.(`[brain] xúc tác: ${e.message}`); }
    for (const t of touched) if (state.tickers[t]?.length) await put(tickerNote(t, state.tickers[t], { catalyst }));
    if (lastDoc && done.length) {
      for (const n of sectorNotes(lastDoc)) await put(n);
      const hl = hlLedgerNote(latest.ledgerSummary ? latest : lastDoc); // ledgerSummary chỉ có ở tài liệu mới nhất
      if (hl) await put(hl);
    }
    if (catalyst?.scannedAt && catalyst.scannedAt !== state.catalystAt) {
      const n = catalystNote(catalyst);
      if (n) { await put(n); state.catalystAt = catalyst.scannedAt; }
    }
    try {
      const wl = await getWishLedger();
      const n = wishLedgerNote(wl);
      if (n) await put(n);
    } catch (e) { log.warn?.(`[brain] sổ điều ước: ${e.message}`); }

    let rooms = 0;
    const f = flags() ?? {};
    if (f.room === true) {
      try {
        const room = await getRoom();
        const byId = new Map((room?.ledger?.entries ?? []).map((e) => [e.id, e]));
        for (const { ticker, record } of room?.records ?? []) {
          const n = record ? roomNote(ticker, record, { entry: byId.get(`${ticker}|${record.session}`) ?? null, withText: f.private === true }) : null;
          if (n) { await put(n); rooms++; }
        }
        const arl = arlLedgerNote(room?.ledger);
        if (arl) await put(arl);
      } catch (e) { log.warn?.(`[brain] Phòng họp: ${e.message}`); }
    }

    if (!state.backfilledAt) state.backfilledAt = new Date(now()).toISOString();
    state.generator = BRAIN_GENERATOR;
    state.lastSession = latest.date;
    await vault.writeJson(BRAIN_STATE_FILE, state);
    return { ok: true, sessions: done, tickers: touched.size, written, skipped, durationMs: now() - t0, ...(f.room === true ? { rooms } : {}) };
  }

  return {
    /** Một vòng ghi chép; các lời gọi chồng nhau dùng chung một lượt. */
    run() {
      running ??= runOnce()
        .catch((e) => { log.warn?.(`[brain] ghi chép lỗi: ${e.message}`); return { ok: false, reasonVi: e.message }; })
        .then((r) => { lastRun = { ...r, at: new Date(now()).toISOString() }; return lastRun; })
        .finally(() => { running = null; });
      return running;
    },
    async status() {
      const [v, st] = await Promise.all([vault.status(), vault.readJson(BRAIN_STATE_FILE, null)]);
      return {
        version: BRAIN_GENERATOR, vault: v,
        state: st ? { lastSession: st.lastSession ?? null, sessions: Object.keys(st.sessions ?? {}).length, tickers: Object.keys(st.tickers ?? {}).length, catalystAt: st.catalystAt ?? null, backfilledAt: st.backfilledAt ?? null } : null,
        lastRun,
      };
    },
  };
}
