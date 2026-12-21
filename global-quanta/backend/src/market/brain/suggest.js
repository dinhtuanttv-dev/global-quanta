// Bộ não AI Thần đèn — đề xuất chờ duyệt và công tắc từng loại tin (T-129, phương án B PR B6, FEATURE_BRAIN_SUGGEST).
// Đề xuất: AI chỉ HỎI, không bao giờ tự làm. Hôm nay có một loại: "Thêm DGC vào danh sách theo dõi?" khi một mã được nhắc trong ít nhất
// 2 / 5 bản tin gần nhất mà chưa có trong ★ danh sách nào của người đó. Người dùng bấm Đồng ý thì CHÍNH giao diện thêm mã vào danh sách
// đang chọn (qua đồng bộ ★ sẵn có) rồi báo Gateway đánh dấu "đã đồng ý"; Gateway không ghi danh sách theo dõi. Bỏ → không hỏi lại mã đó 30 ngày.
// Công tắc từng loại tin (_state/brain-prefs.json, theo người): mỗi luật theo dõi, mỗi khung bản tin (hộp thư + Telegram), và chính đề xuất.
// Công tắc tắt (mặc định): không đề xuất, không đọc công tắc, hành vi y như main.

import { mentionedTickers } from "./briefLedger.js";
import { RULE_IDS, RULE_VI } from "./watch.js";

export const SUGGEST_STATE = "_state/suggestions.json";
export const PREFS_STATE = "_state/brain-prefs.json";
export const SUGGEST_RULES = Object.freeze({ lookback: 5, minMentions: 2, maxPending: 3, keep: 50, snoozeDays: 30, at: "16:00", windowMin: 120 });
const BRIEF_PREFS = [["ban-tin-sang", "Bản tin sáng"], ["ban-tin-trua", "Bản tin trưa"], ["ban-tin-chieu", "Bản tin chiều"], ["ban-tin-tuan", "Bản tin tuần"]];
/** Mọi loại tin bật / tắt được, theo thứ tự hiện trên giao diện. */
export const PREF_KEYS = Object.freeze([...BRIEF_PREFS.map(([k, labelVi]) => ({ key: k, labelVi, group: "ban-tin" })),
  ...RULE_IDS.map((k) => ({ key: k, labelVi: RULE_VI[k], group: "theo-doi" })), { key: "de-xuat", labelVi: "Đề xuất thêm mã", group: "de-xuat" }]);
const KEYS = new Set(PREF_KEYS.map((x) => x.key));

const VN = 7 * 3_600_000;
const pad = (n) => String(n).padStart(2, "0");
const vnDay = (t) => { const d = new Date(t + VN); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const vnMin = (t) => { const d = new Date(t + VN); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const dd = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Phần chữ của ghi chú bản tin: bỏ frontmatter, tiêu đề, dòng trích dẫn và mục Nguồn. */
export function briefBody(md) {
  let s = String(md ?? "");
  if (s.startsWith("---")) { const j = s.indexOf("\n---", 3); if (j > 0) s = s.slice(j + 4); }
  const k = s.indexOf("\n## Nguồn"); if (k >= 0) s = s.slice(0, k);
  return s.split("\n").filter((l) => !l.startsWith("#") && !l.startsWith(">")).join("\n");
}

/** Công tắc từng loại tin của mỗi người. off = danh sách khoá đang tắt. */
export function createPrefs({ getVault } = {}) {
  const read = async () => (await getVault().readJson(PREFS_STATE, null)) ?? { users: {} };
  return {
    keys: PREF_KEYS,
    async off(uid) { return new Set(((await read()).users[uid]?.off ?? []).filter((k) => KEYS.has(k))); },
    async get(uid) { const off = await this.off(uid); return PREF_KEYS.map((x) => ({ ...x, on: !off.has(x.key) })); },
    /** changes: { [key]: boolean } — chỉ khoá đã biết. */
    async set(uid, changes) {
      const st = await read(), off = new Set(st.users[uid]?.off ?? []);
      for (const [k, v] of Object.entries(changes ?? {})) { if (!KEYS.has(k) || typeof v !== "boolean") continue; if (v) off.delete(k); else off.add(k); }
      st.users[uid] = { off: [...off].filter((k) => KEYS.has(k)).sort(), at: new Date().toISOString() };
      await getVault().writeJson(PREFS_STATE, st);
      return this.get(uid);
    },
  };
}

/**
 * Đề xuất "Thêm mã vào danh sách theo dõi?" từ các bản tin gần nhất. Mỗi đề xuất: mã, câu hỏi, lý do có số và ngày; trạng thái
 * pending → approved | dismissed. Chỉ người dùng đổi trạng thái (decide); Gateway không làm việc được đề xuất.
 * deps: enabled(); getVault(); owners(); now; isTradingDay(date); prefs (createPrefs);
 *   sources: { briefs() → [{ date, status, markdown }] mới → cũ, watchlists(uid) → { state }, known() → Set|null }.
 */
export function createSuggester({ enabled = () => false, getVault, owners = () => [], now = Date.now, isTradingDay = () => true, prefs = null, sources = {}, log = console, rules = SUGGEST_RULES } = {}) {
  const on = () => { try { return enabled() === true; } catch { return false; } };
  const safe = async (f, ...a) => { try { return f ? await f(...a) : null; } catch (e) { log.warn?.(`[brain] đề xuất: ${e?.message}`); return null; } };
  const read = async () => (await getVault().readJson(SUGGEST_STATE, null)) ?? { users: {}, ranOn: null };
  let running = null;

  async function proposeFor(uid, st) {
    const t = now(), today = vnDay(t);
    if ((await prefs?.off(uid))?.has("de-xuat")) return [];
    const u = st.users[uid] ?? (st.users[uid] = { items: [] });
    const pending = u.items.filter((x) => x.status === "pending");
    if (pending.length >= rules.maxPending) return [];
    const briefs = ((await safe(sources.briefs)) ?? []).filter((b) => b?.status === "ok" && typeof b.date === "string").slice(0, rules.lookback);
    if (briefs.length < rules.minMentions) return [];
    const known = await safe(sources.known);
    const ws = (await safe(sources.watchlists, uid))?.state ?? null;
    const have = new Set((ws?.lists ?? []).flatMap((l) => (l?.tickers ?? []).map((x) => String(x).toUpperCase())));
    const blocked = new Set(u.items.filter((x) => x.status === "pending" || (x.status === "dismissed" && (t - Date.parse(x.decidedAt ?? x.at)) < rules.snoozeDays * 864e5) || x.status === "approved").map((x) => x.ticker));
    const seen = new Map(); // mã → ngày các bản tin nhắc tới
    for (const b of briefs) for (const tk of mentionedTickers(briefBody(b.markdown), { known, max: 30 })) { const a = seen.get(tk) ?? []; if (!a.includes(b.date)) a.push(b.date); seen.set(tk, a); }
    const cands = [...seen].filter(([tk, ds]) => ds.length >= rules.minMentions && !have.has(tk) && !blocked.has(tk)).sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
    const out = [];
    for (const [tk, ds] of cands.slice(0, rules.maxPending - pending.length)) {
      const item = { id: `${today}:them-theo-doi:${tk}`, kind: "them-theo-doi", ticker: tk, at: new Date(t).toISOString(), status: "pending",
        questionVi: `Thêm ${tk} vào danh sách theo dõi?`,
        reasonVi: `${tk} được nhắc trong ${ds.length} / ${briefs.length} bản tin gần nhất (${ds.slice().sort().map(dd).join(", ")}) và chưa có trong danh sách ★ nào của bạn.` };
      u.items.unshift(item); out.push(item);
    }
    u.items = u.items.slice(0, rules.keep);
    return out;
  }

  return {
    enabled: on,
    /** Tạo đề xuất mới cho một người ngay (nút "Tìm đề xuất" hoặc test). */
    async propose(uid) { if (!on()) return []; const st = await read(); const r = await proposeFor(uid, st); await getVault().writeJson(SUGGEST_STATE, st); return r; },
    async list(uid, { status = null } = {}) { const items = (await read()).users[uid]?.items ?? []; return status ? items.filter((x) => x.status === status) : items; },
    /** Người dùng quyết: decision "approved" | "dismissed". Chỉ đề xuất đang chờ của chính người đó. */
    async decide(uid, id, decision) {
      if (decision !== "approved" && decision !== "dismissed") return { ok: false, error: "decision" };
      const st = await read(), x = (st.users[uid]?.items ?? []).find((i) => i.id === id);
      if (!x) return { ok: false, error: "not-found" };
      if (x.status !== "pending") return { ok: false, error: "decided", item: x };
      x.status = decision; x.decidedAt = new Date(now()).toISOString();
      await getVault().writeJson(SUGGEST_STATE, st);
      return { ok: true, item: x };
    },
    /** Gọi mỗi phút: một lần mỗi ngày giao dịch trong cửa sổ từ 16:00 (sau bản tin chiều), cho từng chủ dự án. */
    async tick() {
      if (!on() || running) return running ?? null;
      const t = now(), [h, m] = rules.at.split(":").map(Number), mm = vnMin(t);
      if (!isTradingDay(new Date(t)) || mm < h * 60 + m || mm >= h * 60 + m + rules.windowMin) return null;
      running = (async () => {
        const st = await read(), today = vnDay(t);
        if (st.ranOn === today) return null;
        st.ranOn = today;
        const out = {};
        for (const uid of owners()) out[uid] = (await proposeFor(uid, st)).length;
        await getVault().writeJson(SUGGEST_STATE, st);
        return out;
      })().finally(() => { running = null; });
      return running;
    },
  };
}
