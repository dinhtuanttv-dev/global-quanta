// Đề xuất chờ duyệt + công tắc từng loại tin (T-129, phương án B PR B6, FEATURE_BRAIN_SUGGEST): AI chỉ hỏi; mã nhắc ≥ 2 / 5 bản tin gần nhất,
// chưa có trong ★ → "Thêm … vào danh sách theo dõi?"; Đồng ý / Bỏ chỉ đổi trạng thái; Bỏ → không hỏi lại 30 ngày; công tắc tắt luật / khung bản tin.
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createVault } from "../src/market/brain/vault.js";
import { createPrefs, createSuggester, briefBody, PREF_KEYS, SUGGEST_STATE } from "../src/market/brain/suggest.js";
import { createNotifier } from "../src/market/brain/notify.js";
import { createWatchService } from "../src/market/brain/watch.js";
import { createBrainSuggestRouter } from "../src/routes/brainSuggest.js";

const quiet = { warn() {}, info() {}, log() {} };
const md = (text) => `---\ntype: ban-tin\n---\n# Bản tin chiều\n${text}\n## Nguồn\n- [1] ta_summary SSI SSI SSI\n> Không phải khuyến nghị. HAG`;
const BRIEFS = [
  { date: "2026-12-18", status: "ok", markdown: md("DGC tăng [1]. HPG giữ nền [2].") },
  { date: "2026-12-17", status: "ok", markdown: md("DGC có dòng tiền [1]. FPT yếu [2].") },
  { date: "2026-12-16", status: "stale", markdown: md("FPT FPT [1].") },
  { date: "2026-12-15", status: "ok", markdown: md("HPG, DGC và FPT [1].") },
];
const T = Date.parse("2026-12-18T16:10:00+07:00");

function make({ on = true, lists = [{ id: "a", tickers: ["HPG"] }], now = () => T } = {}) {
  const vault = createVault(), prefs = createPrefs({ getVault: () => vault });
  const s = createSuggester({ enabled: () => on, getVault: () => vault, owners: () => ["u1"], now, prefs, log: quiet,
    sources: { briefs: async () => BRIEFS, watchlists: async () => ({ state: { lists } }), known: async () => new Set(["DGC", "HPG", "FPT", "SSI", "HAG"]) } });
  return { vault, prefs, s };
}

test("briefBody bỏ frontmatter, tiêu đề, trích dẫn và mục Nguồn", () => {
  assert.equal(briefBody(md("DGC tăng [1].")).trim(), "DGC tăng [1].");
});

test("Đề xuất: tắt → không; mã ≥ 2 bản tin không cũ và chưa có trong ★ → hỏi; không trùng; quyết chỉ đổi trạng thái; Bỏ → 30 ngày không hỏi lại", async () => {
  assert.deepEqual(await make({ on: false }).s.propose("u1"), []);
  let t = T;
  const { s, vault } = make({ now: () => t });
  const a = await s.propose("u1");
  assert.deepEqual(a.map((x) => x.ticker), ["DGC", "FPT"], "DGC 3 bản tin, FPT 2 (bỏ bản cũ), HPG đã có, SSI / HAG chỉ ở Nguồn / trích dẫn");
  assert.equal(a[0].questionVi, "Thêm DGC vào danh sách theo dõi?");
  assert.match(a[0].reasonVi, /3 \/ 3 bản tin gần nhất \(15\/12, 17\/12, 18\/12\)/);
  assert.deepEqual(await s.propose("u1"), [], "đang chờ thì không hỏi lại");
  assert.equal((await s.decide("u1", a[0].id, "approved")).item.status, "approved");
  assert.equal((await s.decide("u1", a[0].id, "dismissed")).error, "decided");
  assert.equal((await s.decide("u2", a[1].id, "dismissed")).error, "not-found", "đề xuất của người khác");
  assert.equal((await s.decide("u1", a[1].id, "xoa")).error, "decision");
  await s.decide("u1", a[1].id, "dismissed");
  t += 10 * 864e5;
  assert.deepEqual(await s.propose("u1"), [], "DGC đã đồng ý; FPT bị bỏ chưa đủ 30 ngày");
  t += 25 * 864e5;
  assert.deepEqual((await s.propose("u1")).map((x) => x.ticker), ["FPT"]);
  assert.equal((await vault.readJson(SUGGEST_STATE)).users.u1.items.length, 3);
});

test("Công tắc: tắt de-xuat → không đề xuất; tắt luật → watch bỏ luật đó; tắt khung bản tin → hộp thư không nhận", async () => {
  const { s, prefs, vault } = make();
  const p = await prefs.set("u1", { "de-xuat": false, "gan-muc-dung": false, "ban-tin-chieu": false, "khong-co": false, "chot-quyen": "x" });
  assert.equal(p.length, PREF_KEYS.length);
  assert.deepEqual(p.filter((x) => !x.on).map((x) => x.key).sort(), ["ban-tin-chieu", "de-xuat", "gan-muc-dung"]);
  assert.deepEqual(await s.propose("u1"), []);
  const watch = createWatchService({ enabled: () => true, getVault: () => vault, owners: () => ["u1"], now: () => T, log: quiet, disabled: (uid) => prefs.off(uid),
    sources: { watchlists: async () => ({ state: { lists: [{ tickers: ["HPG"] }] } }), decision: async () => ({ portfolio: [{ ticker: "HPG", stop: 25000 }] }), price: async () => ({ close: 25300, date: "2026-12-18" }) } });
  assert.equal((await watch.runFor("u1")).events.length, 0, "gần mức dừng đã tắt");
  await prefs.set("u1", { "gan-muc-dung": true });
  assert.equal((await watch.runFor("u1")).events[0].rule, "gan-muc-dung");
  const n = createNotifier({ getVault: () => vault, owners: () => ["u1", "u2"], config: () => ({ chats: new Map(), fallback: null, hasBot: false, tickers: false }), muted: async (uid, k) => (await prefs.off(uid)).has(k), log: quiet });
  const r = await n.brief({ key: "2026-12-18:chieu", slot: "chieu", titleVi: "Bản tin chiều", date: "2026-12-18", text: "x", sources: [] });
  assert.equal(r.inbox, 1, "u1 tắt bản tin chiều, u2 vẫn nhận");
  assert.equal((await n.list("u1")).length, 0);
});

test("tick: một lần mỗi ngày giao dịch, từ 16:00; route: tắt = 404, người ngoài = 403, quyết và công tắc", async () => {
  let t = Date.parse("2026-12-18T15:30:00+07:00");
  const { s, prefs } = make({ now: () => t });
  assert.equal(await s.tick(), null, "trước 16:00");
  t = T;
  assert.deepEqual(await s.tick(), { u1: 2 });
  assert.equal(await s.tick(), null, "đã chạy hôm nay");

  let on = false;
  const app = express();
  app.use("/s", createBrainSuggestRouter({ getSuggester: () => s, getPrefs: () => prefs, verifyUser: async (h) => (h === "Bearer a" ? "u1" : h === "Bearer b" ? "u9" : null), getFeatures: () => ({ brainSuggest: on }), owners: () => ["u1"] }));
  app.use((req, res) => res.status(404).json({ error: "404" }));
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}/s`;
  const call = (p, { auth = "Bearer a", body } = {}) => fetch(base + p, { method: body ? "POST" : "GET", headers: { authorization: auth, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  try {
    assert.equal((await call("/")).status, 404);
    on = true;
    assert.equal((await call("/", { auth: "Bearer b" })).status, 403);
    assert.equal((await call("/", { auth: "x" })).status, 401);
    const g = await (await call("/")).json();
    assert.equal(g.items.length, 2); assert.equal(g.prefs.length, PREF_KEYS.length);
    assert.equal((await call("/decide", { body: { id: g.items[0].id, decision: "approved" } })).status, 200);
    assert.equal((await call("/decide", { body: { id: g.items[0].id, decision: "dismissed" } })).status, 409);
    assert.equal((await call("/decide", { body: { id: "khong", decision: "dismissed" } })).status, 404);
    assert.equal((await call("/decide", { body: { id: "x" } })).status, 400);
    const p = await (await call("/prefs", { body: { changes: { "ban-tin-sang": false } } })).json();
    assert.equal(p.prefs.find((x) => x.key === "ban-tin-sang").on, false);
    assert.equal((await call("/prefs", { body: { changes: [] } })).status, 400);
  } finally { srv.close(); }
});
