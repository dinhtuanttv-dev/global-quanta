// Hộp thư + Telegram (T-126, phương án B PR B3): bản tin và sự kiện theo dõi vào hộp thư của chủ dự án; Telegram chỉ khi bật FEATURE_BRAIN_NOTIFY
// và có bot; sự kiện riêng chỉ gửi tóm tắt (không tên mã) trừ khi BRAIN_TELEGRAM_TICKERS=1; không bao giờ lộ khoá. Không gọi mạng thật.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { createNotifier, notifyFromEnv, briefTelegramText, watchTelegramText, telegramSender, INBOX_STATE } from "../src/market/brain/notify.js";

const quiet = { warn() {}, info() {}, log() {} };
const BRIEF = { key: "2026-12-21:chieu", slot: "chieu", titleVi: "Báo cáo cuối phiên", date: "2026-12-21", path: "90-Ban-tin/2026/12/21-chieu.md", text: "VN-Index tăng 0,9% [1].\nNgành Chứng khoán dẫn dắt [2].", sources: [{ n: 1, labelVi: "Tab Tổng quan", asOf: "2026-12-21", tab: "tong-quan", numbers: [1] }] };
const EV = [{ id: "2026-12-21:cham-muc-dung:HPG:", at: "2026-12-21T08:40:00Z", rule: "cham-muc-dung", ruleVi: "Chạm mức dừng", ticker: "HPG", textVi: "HPG đóng cửa 25.400, chạm mức dừng Elite 25.500 (phiên 21/12)." }];

test("notifyFromEnv: chỉ báo có / không có bot; ánh xạ chat theo người; chat dự phòng; BRAIN_TELEGRAM_TICKERS mặc định tắt", () => {
  const c = notifyFromEnv({ TELEGRAM_BOT_TOKEN: "123:abc", BRAIN_TELEGRAM_CHATS: "u1:111, u2:-222, x:abc", TELEGRAM_CHAT_ID: "999" });
  assert.equal(c.hasBot, true); assert.deepEqual([...c.chats], [["u1", "111"], ["u2", "-222"]]); assert.equal(c.fallback, "999"); assert.equal(c.tickers, false);
  assert.ok(!JSON.stringify(c).includes("abc"), "không mang khoá");
  assert.equal(notifyFromEnv({}).hasBot, false);
  assert.equal(notifyFromEnv({ BRAIN_TELEGRAM_TICKERS: "1" }).tickers, true);
});

test("Chữ Telegram: bản tin bỏ số nguồn, ghi THĂM DÒ, ≤ 3.500 ký tự; sự kiện mặc định chỉ tóm tắt không tên mã", () => {
  const b = briefTelegramText(BRIEF);
  assert.match(b, /^Báo cáo cuối phiên 21\/12\n\nVN-Index tăng 0,9%\.\nNgành Chứng khoán dẫn dắt\./);
  assert.match(b, /THĂM DÒ, không phải khuyến nghị/);
  assert.ok(briefTelegramText({ ...BRIEF, text: "x".repeat(9000) }).length <= 3500);
  assert.equal(watchTelegramText(EV), "AI Thần đèn: có 1 sự kiện theo dõi mới. Mở AI Thần đèn, mục Hộp thư, để xem.");
  assert.match(watchTelegramText(EV, { tickers: true }), /- HPG đóng cửa 25\.400/);
});

test("Notifier: hộp thư cho mọi chủ dự án; Telegram tắt → không gửi; bật + có bot → gửi đúng chat; không ghi trùng; đánh dấu đã đọc", async () => {
  const vault = createVault(), sent = [];
  let tgOn = false;
  const env = { TELEGRAM_BOT_TOKEN: "t", BRAIN_TELEGRAM_CHATS: "u2:222", TELEGRAM_CHAT_ID: "111" };
  const n = createNotifier({ getVault: () => vault, owners: () => ["u1", "u2"], config: () => notifyFromEnv(env), telegramOn: () => tgOn, log: quiet,
    sendTelegram: async (chat, text) => { sent.push([chat, text]); return { ok: true }; } });
  assert.deepEqual(await n.brief(BRIEF), { ok: true, inbox: 2, telegram: 0 });
  assert.equal(sent.length, 0, "Telegram tắt");
  tgOn = true;
  assert.deepEqual(await n.brief({ ...BRIEF, key: "2026-12-22:sang", titleVi: "Bản tin trước giờ mở cửa", date: "2026-12-22" }), { ok: true, inbox: 2, telegram: 2 });
  assert.deepEqual(sent.map((x) => x[0]), ["111", "222"], "u1 dùng chat dự phòng (chủ dự án đầu), u2 chat riêng");
  assert.deepEqual(await n.brief(BRIEF), { ok: true, inbox: 0, telegram: 2 }, "hộp thư không ghi trùng");
  const w = await n.watch("u1", EV);
  assert.deepEqual(w, { ok: true, inbox: 1, telegram: 1 });
  assert.doesNotMatch(sent.at(-1)[1], /HPG/, "sự kiện riêng: Telegram không tên mã");
  assert.equal((await n.watch("u1", EV)).telegram, 0, "không gửi lại sự kiện đã có");
  const items = await n.list("u1");
  assert.deepEqual(items.map((x) => x.kind), ["watch", "brief", "brief"]);
  assert.equal(items[2].sources[0].numbers, undefined, "không lưu dữ liệu đối chiếu nội bộ");
  assert.equal(await n.unread("u1"), 3);
  assert.equal(await n.markRead("u1", [items[0].id]), 1);
  assert.equal(await n.markRead("u1", "all"), 2);
  assert.equal(await n.unread("u1"), 0);
  assert.equal(await n.unread("u2"), 2);
  assert.ok((await vault.readJson(INBOX_STATE)).users.u2);
});

test("Notifier: không có chat cho người thứ hai và không có bot → bỏ qua Telegram; telegramSender không có khoá → không gọi mạng, lỗi mạng không lộ khoá", async () => {
  const n = createNotifier({ getVault: () => createVault(), owners: () => ["u1", "u2"], config: () => notifyFromEnv({ TELEGRAM_CHAT_ID: "111" }), telegramOn: () => true, sendTelegram: async () => ({ ok: true }), log: quiet });
  assert.equal((await n.brief(BRIEF)).telegram, 0, "không có bot");
  let called = 0;
  const s0 = telegramSender({ token: () => "", fetchImpl: async () => { called++; return { ok: true }; } });
  assert.deepEqual(await s0("1", "x"), { ok: false }); assert.equal(called, 0);
  const seen = [];
  const s1 = telegramSender({ token: () => "SECRET", fetchImpl: async (url, init) => { seen.push([url, JSON.parse(init.body)]); return { ok: true }; } });
  assert.deepEqual(await s1("111", "chào"), { ok: true });
  assert.deepEqual(seen[0][1], { chat_id: "111", text: "chào", disable_web_page_preview: true });
  const warns = [];
  const n2 = createNotifier({ getVault: () => createVault(), owners: () => ["u1"], config: () => notifyFromEnv({ TELEGRAM_BOT_TOKEN: "SECRET", TELEGRAM_CHAT_ID: "1" }), telegramOn: () => true,
    sendTelegram: async () => { throw new Error("fetch failed"); }, log: { warn: (m) => warns.push(m) } });
  assert.equal((await n2.brief(BRIEF)).telegram, 0);
  assert.ok(warns.every((m) => !m.includes("SECRET")));
});
