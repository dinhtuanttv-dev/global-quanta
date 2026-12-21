// AI Thần đèn — dịch vụ Gateway (T2): CHỈ GOM từ tài liệu sẵn có (Elite HL, topbar, chuỗi VN-Index), có cache, không job nặng.
import { buildWishes } from "./wishRules.js";
import { computeMood } from "./moodRules.js";
import { answer, extractTicker, knownTickers } from "./askRouter.js";
import { orchestrate } from "../brain/orchestrator.js";
import { cardsFor } from "./cards.js";

// features(): công tắc Gateway (featureFlags.js). Không truyền / lỗi → mặc định của main (không có thẻ).
export function createGenieService({ getDecision, getTopbar, getVnCloses, features = null, ledger = null, librarian = null, deep = null, assist = null, auditor = null, qa = null, now = Date.now, log = console, moodTtlMs = 5_000, vnTtlMs = 3_600_000 }) {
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

  /** Sổ hồi cứu WISH-r1h: dựng một lần từ tài liệu Elite HL đã khoá theo phiên, chấm tiếp theo nhịp sổ tiến. */
  function retro() {
    const svc = getDecision?.();
    if (!ledger?.ensureRetro || !svc?.decision) return Promise.resolve(null);
    return ledger.ensureRetro((d) => svc.decision(d));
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
    async ledger() { if (!ledger) return null; void retro(); return ledger.read(); },
    /** opts.userId: chỉ có khi đã đăng nhập (route xác thực) — điều kiện của bậc C (R30). Không lưu userId ở đâu cả (R31). */
    async ask(question, { userId = null, journalToken = null, authorization = null, conversationId = null } = {}) {
      const [{ built, doc }, m] = await Promise.all([wishes(), mood()]);
      const led = ledger ? (await ledger.read({ limit: 1 }).catch(() => null))?.summary ?? null : null;
      const a = answer(question, { decision: doc, built, mood: m, topbar: moodMemo?.topbar ?? null, ledger: led });
      // B3: Điều phối — bậc B (Thủ thư, trích ghi chú) khi bậc A không hiểu / chỉ dẫn đường / mã ngoài danh mục HL. Hợp đồng không đổi.
      const tk = extractTicker(String(question ?? ""), knownTickers(doc));
      const heldHl = new Set((doc?.portfolio ?? []).filter((p) => p.hl).map((p) => p.ticker));
      const q = String(question ?? "").slice(0, 300);
      const r = await orchestrate({ question: q, a, librarian, heldHl, tickersIn: tk?.known ? [tk.ticker] : [], today: doc?.date ?? undefined, log, deep, userId, assist, journalToken, ...(userId && authorization ? { authorization } : {}), ...(userId && conversationId ? { conversationId } : {}) });
      try { auditor?.ask(r.tier); qa?.record(q, r); } catch { /* sổ chất lượng không được làm hỏng câu trả lời */ }
      // A2 (docs/than-den/07): thẻ dữ liệu chỉ khi FEATURE_GENIE_CHAT_V2 bật; tắt → trả đúng như main (không có trường cards).
      let chatV2 = false;
      try { chatV2 = features?.()?.genieChatV2 === true; } catch { chatV2 = false; }
      if (!chatV2) return r;
      let cards = [];
      try { cards = cardsFor(r, { decision: doc, built, mood: m, topbar: moodMemo?.topbar ?? null, ticker: tk?.known ? tk.ticker : null }); }
      catch (e) { log.warn?.(`[genie] thẻ: ${e.message}`); cards = []; }
      return { ...r, cards };
    },
    /** Sức khoẻ hỏi đáp: bậc C bật/tắt, ngân sách hôm nay, sổ QA-r1 (không có dữ liệu cá nhân). */
    async health() {
      await auditor?.load?.();
      return { version: "genie-health-1", tierC: deep ? deep.status() : { enabled: false, reasonVi: "chưa cấu hình" }, qa: auditor ? auditor.summary() : null, qaPending: qa?.pending() ?? 0,
        // T-103: bậc D chỉ hiện khi công tắc bật (số chủ dự án, nhà cung cấp có khoá — không lộ userId). Tắt → /health y như main (rà soát sau gộp #693).
        ...(assist?.status?.().enabled ? { tierD: assist.status() } : {}) };
    },
    /** Vòng nền: ghi sổ đúng phiên kể cả khi không ai mở web (WISH-r1 không phụ thuộc người xem). */
    async tick() { try { await wishes(); await retro(); } catch (e) { log.warn?.(`[genie] vòng nền: ${e.message}`); } },
    retro,
  };
}
