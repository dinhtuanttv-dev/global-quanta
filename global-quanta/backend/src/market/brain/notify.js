// Bộ não AI Thần đèn — gửi bản tin và sự kiện theo dõi (T-126, phương án B PR B3).
// Hai nơi nhận:
//   1. Hộp thư trong AI Thần đèn (_state/inbox.json, 100 mục gần nhất / chủ dự án) — có khi bật bản tin (FEATURE_BRAIN_BRIEFS) hoặc luật theo dõi (FEATURE_BRAIN_WATCH).
//   2. Telegram — chỉ khi bật thêm FEATURE_BRAIN_NOTIFY và Gateway có TELEGRAM_BOT_TOKEN (bot sẵn có của Chart Vision; người dùng tự tạo / đặt khoá).
//      Chat nhận: BRAIN_TELEGRAM_CHATS="userId:chatId,…" theo từng chủ dự án; không có thì chủ dự án ĐẦU TIÊN nhận ở BRAIN_TELEGRAM_CHAT_ID hoặc TELEGRAM_CHAT_ID.
// Riêng tư (Doc phương án B, mục Rủi ro): Telegram nằm ngoài ứng dụng. Bản tin (dữ liệu chung) gửi nguyên văn, cắt ≤ 3.500 ký tự.
// Sự kiện theo dõi chạm danh sách riêng → mặc định chỉ gửi tóm tắt "Có N sự kiện mới, mở AI Thần đèn để xem", không tên mã;
// BRAIN_TELEGRAM_TICKERS=1 (người dùng quyết) thì gửi câu đầy đủ. Không bao giờ ghi khoá vào log hay kho.

export const INBOX_STATE = "_state/inbox.json";
export const NOTIFY_RULES = Object.freeze({ keep: 100, telegramChars: 3500, timeoutMs: 10_000 });
const ON = /^(1|true|on|yes)$/i;

/** Cấu hình gửi từ biến môi trường (chỉ kiểm có / không có khoá, không trả giá trị khoá). */
export function notifyFromEnv(env = process.env) {
  const chats = new Map();
  for (const pair of String(env.BRAIN_TELEGRAM_CHATS ?? "").split(",")) {
    const [u, c] = pair.split(":").map((s) => s?.trim());
    if (u && c && /^-?\d{1,20}$/.test(c)) chats.set(u, c);
  }
  const fallback = String(env.BRAIN_TELEGRAM_CHAT_ID ?? env.TELEGRAM_CHAT_ID ?? "").trim();
  return { hasBot: Boolean(String(env.TELEGRAM_BOT_TOKEN ?? "").trim()), chats, fallback: /^-?\d{1,20}$/.test(fallback) ? fallback : null, tickers: ON.test(String(env.BRAIN_TELEGRAM_TICKERS ?? "").trim()) };
}

const clip = (s, n) => { const t = String(s ?? ""); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
/** Bỏ frontmatter và dòng nguồn của ghi chú bản tin → chữ gửi Telegram. */
export function briefTelegramText(brief, max = NOTIFY_RULES.telegramChars) {
  const body = String(brief.text ?? "").replace(/\s*\[\d{1,2}\]/g, "").trim();
  return clip(`${brief.titleVi} ${brief.date.slice(8, 10)}/${brief.date.slice(5, 7)}\n\n${body}\n\n(AI Thần đèn tự viết theo lịch, THĂM DÒ, không phải khuyến nghị.)`, max);
}
/** Sự kiện theo dõi → chữ Telegram: tóm tắt (mặc định) hoặc đầy đủ khi người dùng cho phép nhắc tên mã. */
export function watchTelegramText(events, { tickers = false } = {}) {
  if (!tickers) return `AI Thần đèn: có ${events.length} sự kiện theo dõi mới. Mở AI Thần đèn, mục Hộp thư, để xem.`;
  return clip(["AI Thần đèn, sự kiện theo dõi:", ...events.map((e) => `- ${e.textVi}${e.explainVi ? ` ${String(e.explainVi).replace(/\s*\[\d{1,2}\]/g, "")}` : ""}`)].join("\n"), NOTIFY_RULES.telegramChars);
}

/**
 * deps: getVault(); owners(); config() = notifyFromEnv(); telegramOn() = FEATURE_BRAIN_NOTIFY; sendTelegram(chatId, text) → { ok };
 * muted(uid, key) → true khi người đó tắt loại tin này (B6, tuỳ chọn; key = "ban-tin-<khung>"); now; log. → { brief(brief), watch(uid, events), list(uid), markRead(uid, ids|"all"), unread(uid) }.
 */
export function createNotifier({ getVault, owners = () => [], config = () => notifyFromEnv(), telegramOn = () => false, sendTelegram = null, muted = async () => false, now = Date.now, log = console, rules = NOTIFY_RULES } = {}) {
  const tgOn = () => { try { return telegramOn() === true && config().hasBot && typeof sendTelegram === "function"; } catch { return false; } };
  const chatOf = (uid) => { const c = config(); return c.chats.get(uid) ?? (owners()[0] === uid ? c.fallback : null); };
  async function push(uid, item) {
    const vault = getVault();
    const box = (await vault.readJson(INBOX_STATE, null)) ?? { users: {} };
    const list = box.users[uid] ?? [];
    if (list.some((x) => x.id === item.id)) return false;
    box.users[uid] = [{ ...item, read: false }, ...list].slice(0, rules.keep);
    await vault.writeJson(INBOX_STATE, box);
    return true;
  }
  async function tg(uid, text) {
    if (!tgOn()) return { ok: false, reason: "off" };
    const chat = chatOf(uid);
    if (!chat) return { ok: false, reason: "no-chat" };
    try { const r = await sendTelegram(chat, text); return { ok: Boolean(r?.ok), ...(r?.ok ? {} : { reason: "telegram" }) }; }
    catch (e) { log.warn?.(`[brain] Telegram: ${String(e?.message ?? e).slice(0, 80)}`); return { ok: false, reason: "network" }; }
  }
  return {
    /** Bản tin đã viết (không cũ) → hộp thư mọi chủ dự án + Telegram. */
    async brief(brief) {
      const out = { inbox: 0, telegram: [] };
      for (const uid of owners()) {
        let mute = false; try { mute = (await muted(uid, `ban-tin-${brief.slot}`)) === true; } catch { mute = false; }
        if (mute) continue; // T-129: người này tắt khung bản tin này
        if (await push(uid, { id: `brief:${brief.key}`, kind: "brief", at: new Date(now()).toISOString(), titleVi: `${brief.titleVi} ${brief.date.slice(8, 10)}/${brief.date.slice(5, 7)}`, textVi: brief.text, path: brief.path, sources: (brief.sources ?? []).map(({ n, labelVi, asOf, tab }) => ({ n, labelVi, asOf, tab })) })) out.inbox++;
        out.telegram.push(await tg(uid, briefTelegramText(brief)));
      }
      return { ok: true, inbox: out.inbox, telegram: out.telegram.filter((x) => x.ok).length };
    },
    /** Sự kiện theo dõi của một người → hộp thư + Telegram (tóm tắt nếu chưa cho phép nhắc mã). */
    async watch(uid, events) {
      let n = 0;
      for (const e of events) if (await push(uid, { id: `watch:${e.id}`, kind: "watch", at: e.at, titleVi: `${e.ruleVi}${e.ticker ? ` · ${e.ticker}` : ""}`, textVi: e.textVi, explainVi: e.explainVi ?? null, ticker: e.ticker ?? null, rule: e.rule, sources: e.sources ?? [] })) n++;
      const t = n ? await tg(uid, watchTelegramText(events, { tickers: config().tickers })) : { ok: false, reason: "none" };
      return { ok: true, inbox: n, telegram: t.ok ? 1 : 0 };
    },
    async list(uid, { limit = 50 } = {}) { const box = (await getVault().readJson(INBOX_STATE, null)) ?? { users: {} }; return (box.users[uid] ?? []).slice(0, Math.min(rules.keep, Math.max(1, Number(limit) || 50))); },
    async unread(uid) { return (await this.list(uid, { limit: rules.keep })).filter((x) => !x.read).length; },
    async markRead(uid, ids) {
      const vault = getVault(), box = (await vault.readJson(INBOX_STATE, null)) ?? { users: {} };
      const set = ids === "all" ? null : new Set(Array.isArray(ids) ? ids.map(String) : []);
      let n = 0;
      for (const x of box.users[uid] ?? []) if (!x.read && (!set || set.has(x.id))) { x.read = true; n++; }
      if (n) await vault.writeJson(INBOX_STATE, box);
      return n;
    },
    status: () => { const c = config(); return { telegram: tgOn(), chats: c.chats.size + (c.fallback ? 1 : 0), tickersInTelegram: c.tickers }; },
  };
}

/** Gửi Telegram bằng bot sẵn có. Không ghi khoá ra log; lỗi trả { ok: false }. */
export function telegramSender({ token = () => process.env.TELEGRAM_BOT_TOKEN, fetchImpl = (...a) => fetch(...a), timeoutMs = NOTIFY_RULES.timeoutMs } = {}) {
  return async (chatId, text) => {
    const k = String(token() ?? "").trim();
    if (!k) return { ok: false };
    const res = await fetchImpl(`https://api.telegram.org/bot${k}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }), signal: AbortSignal.timeout(timeoutMs) });
    return { ok: Boolean(res?.ok) };
  };
}
