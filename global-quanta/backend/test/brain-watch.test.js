// Luật theo dõi theo tài khoản (T-125, phương án B PR B2, FEATURE_BRAIN_WATCH): ★ danh sách + Elite HL; chạm / gần mức dừng, đổi pha Wyckoff,
// đổi nhãn Elliott, KQKD sắp ra, sắp chốt quyền, cảnh báo có sẵn; mỗi (ngày, luật, mã) một lần; trần 12 / ngày; luật tắt bị bỏ; tắt → không làm gì.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { createWatchService, evaluateTicker, tickersOf, nativeOf, alertEvents, RULE_IDS, WATCH_EVENTS } from "../src/market/brain/watch.js";

const quiet = { warn() {}, info() {}, log() {} };
const at = (date, hhmm) => Date.parse(`${date}T${hhmm}:00+07:00`);
const c3d = (wy, el) => ({ asOf: "2026-12-19", views: { W: [{ school: "wyckoff", nativeLabel: wy, barDate: "2026-12-19" }, { school: "elliott", nativeLabel: el, barDate: "2026-12-19" }], D: [], M: [] } });

test("tickersOf: ★ danh sách trước, rồi Elite HL; bỏ trùng, bỏ mã sai dạng, tối đa 20", () => {
  assert.deepEqual(tickersOf({ lists: [{ tickers: ["hpg", "FPT", "X1"] }, { tickers: ["FPT", "VNM"] }] }, { portfolio: [{ ticker: "SSI" }, { ticker: "HPG" }] }), ["HPG", "FPT", "VNM", "SSI"]);
  assert.equal(tickersOf({ lists: [{ tickers: Array.from({ length: 30 }, (_, i) => `M${String(i).padStart(2, "0")}`) }] }, null).length, 20);
  assert.deepEqual(tickersOf(null, null), []);
  assert.deepEqual(nativeOf(c3d("acc-C", "W3"), "wyckoff"), { label: "acc-C", frame: "W", date: "2026-12-19" });
  assert.equal(nativeOf({ views: {} }, "wyckoff"), null);
});

test("evaluateTicker: mức dừng (chạm / gần 2%), đổi pha Wyckoff và Elliott so với lần trước, KQKD ≤ 3 ngày, GDKHQ ≤ 5 ngày; lần đầu chỉ ghi nhớ", () => {
  const base = { ticker: "HPG", today: "2026-12-21", price: { close: 25_400, date: "2026-12-19" } };
  const hit = evaluateTicker({ ...base, stop: { stop: 25_500 } });
  assert.deepEqual(hit.events.map((e) => e.rule), ["cham-muc-dung"]);
  assert.match(hit.events[0].textVi, /^HPG đóng cửa 25\.400, chạm mức dừng Elite 25\.500 \(phiên 19\/12\)\.$/);
  const near = evaluateTicker({ ...base, stop: { stop: 25_000 } });
  assert.deepEqual(near.events.map((e) => e.rule), ["gan-muc-dung"]); assert.match(near.events[0].textVi, /cách mức dừng Elite 25\.000 1,6%/);
  assert.deepEqual(evaluateTicker({ ...base, stop: { stop: 20_000 } }).events, []);
  const first = evaluateTicker({ ...base, c3d: c3d("acc-C", "W3") });
  assert.deepEqual(first.events, [], "lần đầu: chưa có nhãn cũ, không báo");
  assert.deepEqual(first.memo, { wyckoff: "acc-C", elliott: "W3" });
  const chg = evaluateTicker({ ...base, c3d: c3d("acc-D", "W3"), prev: first.memo });
  assert.deepEqual(chg.events.map((e) => [e.rule, e.data.from, e.data.to]), [["doi-pha-wyckoff", "acc-C", "acc-D"]]);
  const k = evaluateTicker({ ...base, season: { context: { next: { quarter: "Q4/2026", date: "2026-12-23" } } }, corp: { events: [{ t: "HPG", cat: "CASH", ex: "2026-12-26", cash: 500 }, { cat: "CASH", ex: "2027-03-01" }] } });
  assert.deepEqual(k.events.map((e) => e.rule), ["kqkd-sap-ra", "chot-quyen"]);
  assert.match(k.events[1].textVi, /GDKHQ cổ tức tiền 26\/12 \(500 đồng \/ cổ phiếu\)/);
  assert.deepEqual(evaluateTicker({ ...base, season: { context: { next: { date: "2027-01-10" } } }, corp: { events: [{ ex: "2026-12-20" }] } }).events, [], "quá xa / đã qua");
  for (const e of [...hit.events, ...near.events, ...chg.events, ...k.events]) assert.doesNotMatch(e.textVi, /nên mua|nên bán|chắc chắn/);
});

test("alertEvents: chỉ sự kiện cảnh báo sau mốc đã xem", () => {
  const list = { events: [{ id: "a", symbol: "fpt", firedAt: "2026-12-21T03:00:00Z", message: "Giá vượt 150.000" }, { id: "b", firedAt: "2026-12-20T03:00:00Z" }] };
  assert.deepEqual(alertEvents(list, "2026-12-20T12:00:00Z").map((e) => [e.rule, e.ticker, e.data.id]), [["canh-bao", "FPT", "a"]]);
  assert.equal(alertEvents(list, null).length, 2);
});

function svcWith({ on = () => true, t = () => at("2026-12-21", "11:45"), vault = createVault(), disabled = async () => new Set(), deliver = null, wy = "acc-C" } = {}) {
  const sent = [];
  const state = { wy };
  const svc = createWatchService({ enabled: on, getVault: () => vault, owners: () => ["owner"], now: t, log: quiet, disabled,
    deliver: deliver ?? (async (uid, ev) => { sent.push([uid, ev]); }),
    sources: {
      watchlists: async () => ({ state: { lists: [{ tickers: ["HPG", "FPT"] }] } }),
      decision: async () => ({ portfolio: [{ ticker: "HPG", stop: 25_500, close: 27_000 }] }),
      price: async (tk) => ({ close: tk === "HPG" ? 25_400 : 150_000, date: "2026-12-19" }),
      cycle3d: async () => c3d(state.wy, "W3"),
      corp: async (tk) => (tk === "FPT" ? { events: [{ cat: "CASH", ex: "2026-12-24", cash: 1000 }] } : { events: [] }),
      season: async () => null,
      alerts: async () => ({ events: [] }),
    } });
  return { svc, sent, state, vault };
}

test("Dịch vụ: tắt → không chạy; bật → đúng khung 11:40 / 15:40 ngày giao dịch, một lần / khung; sự kiện vào hộp và gửi đi; lần sau không báo trùng", async () => {
  let on = false;
  const { svc, sent, state } = svcWith({ on: () => on });
  assert.equal(await svc.tick(), null);
  on = true;
  const r = await svc.tick();
  assert.equal(r[0].uid, "owner");
  assert.deepEqual(r[0].events.map((e) => [e.rule, e.ticker]).sort(), [["cham-muc-dung", "HPG"], ["chot-quyen", "FPT"]]);
  assert.equal(sent.length, 1);
  assert.deepEqual(await svc.tick(), [], "khung đã chạy");
  state.wy = "acc-D";
  const again = await svc.runFor("owner");
  assert.deepEqual(again.events.map((e) => e.rule).sort(), ["doi-pha-wyckoff", "doi-pha-wyckoff"], "đổi pha ở cả hai mã; mức dừng và chốt quyền không báo lại trong ngày");
  const box = await svc.events("owner");
  assert.equal(box.length, 4); assert.ok(box.every((e) => e.ruleVi && e.textVi && e.id));
  assert.deepEqual(await svc.events("nguoi-khac"), []);
});

test("Dịch vụ: luật bị tắt (B6) không báo; trần 12 sự kiện / ngày; ngoài khung hoặc ngày nghỉ không chạy", async () => {
  const { svc } = svcWith({ disabled: async () => new Set(["cham-muc-dung"]) });
  const r = await svc.runFor("owner");
  assert.deepEqual(r.events.map((e) => e.rule), ["chot-quyen"]);
  const out = svcWith({ t: () => at("2026-12-21", "13:00") });
  assert.equal(await out.svc.tick(), null);
  const many = createWatchService({ enabled: () => true, getVault: () => createVault(), owners: () => ["owner"], now: () => at("2026-12-21", "11:45"), log: quiet, rules: { ...(await import("../src/market/brain/watch.js")).WATCH_RULES, maxPerDay: 2 },
    sources: { watchlists: async () => ({ state: { lists: [{ tickers: ["AAA", "BBB", "CCC"] }] } }), decision: async () => ({ portfolio: ["AAA", "BBB", "CCC"].map((t) => ({ ticker: t, stop: 100 })) }), price: async () => ({ close: 90, date: "2026-12-19" }) } });
  assert.equal((await many.runFor("owner")).events.length, 2);
  assert.deepEqual(RULE_IDS, ["cham-muc-dung", "gan-muc-dung", "doi-pha-wyckoff", "doi-song-elliott", "kqkd-sap-ra", "chot-quyen", "canh-bao"]);
  assert.ok(WATCH_EVENTS.startsWith("_state/"));
});
