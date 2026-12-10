// Thần Đèn ĐĂNG — dịch vụ Gateway (T2): CHỈ GOM từ tài liệu sẵn có (Elite HL, topbar, chuỗi VN-Index), có cache, không job nặng.
import { buildWishes } from "./wishRules.js";
import { computeMood } from "./moodRules.js";
import { answer } from "./askRouter.js";

export function createGenieService({ getDecision, getTopbar, getVnCloses, ledger = null, now = Date.now, log = console, moodTtlMs = 5_000, vnTtlMs = 3_600_000 }) {
  let wishMemo = null, moodMemo = null, vnMemo = null, moodInflight = null;

  async function decisionDoc() {
    const svc = getDecision?.();
    if (!svc) return null;
    const doc = await svc.decision(null);
    if (!doc) return null;
    return svc.present ? svc.present(doc, { withFreshness: true }) : doc;
  }

  async function wishes() {
    const doc = await decisionDoc();
    const key = doc ? `${doc.date}|${doc.builtAt}|${doc.freshness?.sessionsBehind ?? ""}` : "none";
    if (wishMemo?.key !== key) {
      wishMemo = { key, built: buildWishes(doc), doc };
      if (ledger) void ledger.record(wishMemo.built);
    }
    if (ledger) void ledger.score();
    return wishMemo;
  }

  async function vnCloses() {
    if (vnMemo && now() - vnMemo.at < vnTtlMs) return vnMemo.closes;
    const closes = await getVnCloses().catch((e) => { log.warn?.(`[genie] chuỗi VN-Index: ${e.message}`); return vnMemo?.closes ?? []; });
    vnMemo = { at: now(), closes };
    return closes;
  }

  async function mood() {
    if (moodMemo && now() - moodMemo.at < moodTtlMs) return moodMemo.value;
    moodInflight ??= (async () => {
      const [topbar, closes] = await Promise.all([getTopbar().catch(() => null), vnCloses()]);
      const value = computeMood({ topbar, vnCloses: closes, now: now() });
      moodMemo = { at: now(), value, topbar };
      return value;
    })().finally(() => { moodInflight = null; });
    return moodInflight;
  }

  return {
    async wishes() { return (await wishes()).built; },
    mood,
    async ledger() { return ledger ? ledger.read() : null; },
    async ask(question) {
      const [{ built, doc }, m] = await Promise.all([wishes(), mood()]);
      const led = ledger ? (await ledger.read({ limit: 1 }).catch(() => null))?.summary ?? null : null;
      return answer(question, { decision: doc, built, mood: m, topbar: moodMemo?.topbar ?? null, ledger: led });
    },
    /** Vòng nền: ghi sổ đúng phiên kể cả khi không ai mở web (WISH-r1 không phụ thuộc người xem). */
    async tick() { try { await wishes(); } catch (e) { log.warn?.(`[genie] vòng nền: ${e.message}`); } },
  };
}
