// Lời giải thích cho sự kiện theo dõi (T-127, phương án B PR B4, FEATURE_BRAIN_WATCH_EXPLAIN): bậc D viết "Lý do có thể", qua bộ kiểm số;
// chỉ cho luật mức dừng / đổi pha / đổi sóng; trần 10 / người / ngày, giữ qua khởi động lại; không qua bước kiểm → không thêm gì; tắt → không gọi AI.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { createExplainer, explainQuestion, EXPLAIN_RULES, EXPLAIN_STATE } from "../src/market/brain/explain.js";
import { createWatchService } from "../src/market/brain/watch.js";

const quiet = { warn() {}, info() {}, log() {} };
const at = (date, hhmm) => Date.parse(`${date}T${hhmm}:00+07:00`);
const EV = { id: "k", rule: "cham-muc-dung", ticker: "HPG", textVi: "HPG đóng cửa 25.400, chạm mức dừng Elite 25.500 (phiên 21/12)." };
const ANSWER = { text: "Lý do có thể: khối ngoại bán ròng 5 phiên liền [1]. LNST quý giảm 12% [2].", sources: [{ n: 1, kind: "tab", tab: "dong-tien", labelVi: "Dòng tiền · Áp lực", asOf: "2026-12-21", numbers: [1] }, { n: 2, kind: "tab", tab: "phan-tich-co-ban", labelVi: "Tab Cơ bản", asOf: "2026-12-19" }], model: "m", noData: false };

function assist(results, seen = []) {
  let i = 0;
  return { seen, available: (u) => u === "owner", async run(o) { seen.push(o); const r = results[Math.min(i++, results.length - 1)]; if (r instanceof Error) throw r; return r; } };
}

test("explainQuestion: có câu mô tả, mã, đòi 'Lý do có thể', cấm khuyến nghị; không chứa dữ liệu riêng khác", () => {
  const q = explainQuestion(EV);
  assert.match(q, /HPG đóng cửa 25\.400/); assert.match(q, /Lý do có thể:/); assert.match(q, /Không khuyến nghị mua bán/);
  assert.deepEqual(EXPLAIN_RULES.rules, ["cham-muc-dung", "gan-muc-dung", "doi-pha-wyckoff", "doi-song-elliott"]);
});

test("Explainer: tắt → null không gọi AI; bật → câu đã kiểm + nguồn gọn; luật lịch / cảnh báo riêng không giải thích; AI không trả lời → null", async () => {
  let on = false;
  const seen = [];
  const vault = createVault();
  const ex = createExplainer({ enabled: () => on, assist: assist([ANSWER, null, { text: "", sources: [], noData: true }], seen), getVault: () => vault, now: () => at("2026-12-21", "15:45"), log: quiet });
  assert.equal(await ex.explain("owner", EV), null); assert.equal(seen.length, 0);
  on = true;
  const r = await ex.explain("owner", EV);
  assert.match(r.text, /^Lý do có thể: khối ngoại bán ròng/);
  assert.deepEqual(r.sources[0], { n: 1, labelVi: "Dòng tiền · Áp lực", asOf: "2026-12-21", tab: "dong-tien", kind: "tab" });
  assert.deepEqual(seen[0].tickers, ["HPG"]);
  assert.equal(await ex.explain("owner", { ...EV, rule: "chot-quyen" }), null);
  assert.equal(await ex.explain("owner", { ...EV, rule: "canh-bao" }), null);
  assert.equal(await ex.explain("owner", EV), null, "AI null");
  assert.equal(await ex.explain("owner", EV), null, "chưa có dữ liệu → không thêm");
  assert.equal(await ex.explain("nguoi-khac", EV), null, "không phải chủ dự án");
});

test("Explainer: trần 10 / người / ngày, giữ qua khởi động lại (đếm trong kho); ngày mới đếm lại", async () => {
  let t = at("2026-12-21", "15:45");
  const vault = createVault(), seen = [];
  const make = () => createExplainer({ enabled: () => true, assist: assist([ANSWER], seen), getVault: () => vault, now: () => t, log: quiet });
  const a = make();
  for (let i = 0; i < 6; i++) assert.ok(await a.explain("owner", EV));
  const b = make(); // khởi động lại
  for (let i = 0; i < 4; i++) assert.ok(await b.explain("owner", EV));
  assert.equal(await b.explain("owner", EV), null);
  assert.equal(seen.length, 10);
  assert.equal((await vault.readJson(EXPLAIN_STATE)).used.owner, 10);
  t = at("2026-12-22", "11:45");
  assert.ok(await b.explain("owner", EV));
});

test("Luật theo dõi + giải thích: sự kiện trong hộp có explainVi và nguồn", async () => {
  const vault = createVault();
  const ex = createExplainer({ enabled: () => true, assist: assist([ANSWER]), getVault: () => vault, now: () => at("2026-12-21", "15:45"), log: quiet });
  const w = createWatchService({ enabled: () => true, getVault: () => vault, owners: () => ["owner"], now: () => at("2026-12-21", "15:45"), log: quiet, explain: (uid, e) => ex.explain(uid, e),
    sources: { watchlists: async () => ({ state: { lists: [{ tickers: ["HPG"] }] } }), decision: async () => ({ portfolio: [{ ticker: "HPG", stop: 25_500 }] }), price: async () => ({ close: 25_400, date: "2026-12-21" }) } });
  const r = await w.runFor("owner");
  assert.equal(r.events.length, 1);
  assert.match(r.events[0].explainVi, /^Lý do có thể/); assert.equal(r.events[0].sources.length, 2);
  assert.match((await w.events("owner"))[0].explainVi, /khối ngoại/);
});
