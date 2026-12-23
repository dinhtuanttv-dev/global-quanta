// Hội đồng phương pháp M3 (FEATURE_BRAIN_COUNCIL): bảng Hội đồng (đếm theo khung, mâu thuẫn, không điểm tổng), câu trích nguyên văn,
// luật hộp thư (lần đầu chỉ nhớ, ≥ 2 phương pháp đổi hoặc mâu thuẫn mới), lịch 16:20, công cụ bậc D, route tắt = 404.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { buildDocNotes } from "../src/market/brain/docs/docNotes.js";
import { createPassageIndex, quoteOnPage } from "../src/market/brain/council/passages.js";
import { buildCouncil, councilToolProvider, createCouncilService, diffCouncil, memoOf, renderCouncilText, LABEL_NONE, COUNCIL_RULE_ID } from "../src/market/brain/council/council.js";
import { reading } from "../src/market/brain/council/methods.js";

const quiet = { warn() {}, info() {}, log() {} };
const at = (d, hh, mm) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), hh - 7, mm);
const v = (school, nativeLabel, state, barDate = "2026-12-15", invalidation = null) => ({ school, nativeLabel, state, barDate, invalidation });

test("buildCouncil: đếm theo khung, mâu thuẫn trong cùng khung, không có điểm tổng, nhãn mô tả", () => {
  const readings = [
    reading("wyckoff", { frame: "W", state: "TICH_LUY", labelVi: "acc-C", invalidation: 24500 }),
    reading("elliott", { frame: "W", state: "TANG", labelVi: "Minor 3" }),
    reading("weinstein", { frame: "W", state: "GIAM", labelVi: "Stage 4" }),
    reading("price-action", { frame: "D", state: "TANG", labelVi: "pin bar tăng tại vùng hỗ trợ", invalidation: 26250 }),
  ];
  const c = buildCouncil({ ticker: "HPG", asOf: "2026-12-22", readings, citations: { wyckoff: [{ book: "Wyckoff VSA", page: 2, quote: "Spring là cú rũ bỏ cuối cùng." }] } });
  assert.deepEqual(c.counts, { W: { methods: 3, up: 2, down: 1, unclear: 0 }, D: { methods: 1, up: 1, down: 0, unclear: 0 } });
  assert.deepEqual(c.conflicts, [{ frame: "W", up: ["wyckoff", "elliott"], down: ["weinstein"] }]);
  assert.equal(c.label, LABEL_NONE);
  assert.deepEqual(c.passed, []);
  const keys = JSON.stringify(c).toLowerCase();
  for (const k of ["\"score\"", "confidence", "probability", "\"diem\""]) assert.equal(keys.includes(k), false, k);
  assert.equal(c.rows.find((r) => r.method === "time-cycle").state, null);
  const text = renderCouncilText(c);
  assert.match(text, /Khung tuần: 2 phương pháp mô tả tăng hoặc tích luỹ, 1 mô tả giảm hoặc phân phối, 0 không rõ\./);
  assert.match(text, /Wyckoff: tích luỹ \(khung tuần\) · acc-C · sai nếu dưới 24\.500 · Sách: Wyckoff VSA, tr\. 2: “Spring là cú rũ bỏ cuối cùng\.” · WY-r1: không đạt/);
  assert.match(text, /Weinstein: giảm \(khung tuần\) · Stage 4 · chưa đối chiếu trang sách/);
  assert.match(text, /Mâu thuẫn khung tuần: Wyckoff, Elliott mô tả lên, Weinstein mô tả xuống\./);
  assert.match(text, /Chu kỳ thời gian: không có dữ liệu\./);
  assert.ok(text.trim().endsWith(LABEL_NONE));
  assert.deepEqual(buildCouncil({ ticker: "XYZ" }).summaryVi, ["Chưa có phương pháp nào có dữ liệu cho mã này."]);
});

test("diffCouncil: lần đầu chỉ nhớ; đếm phương pháp đổi trạng thái (bỏ phương pháp mới có dữ liệu); mâu thuẫn mới", () => {
  const mk = (states) => buildCouncil({ ticker: "HPG", readings: Object.entries(states).map(([m, s]) => reading(m, { state: s, labelVi: "x" })) });
  const a = mk({ wyckoff: "TICH_LUY", elliott: "TANG" });
  assert.equal(diffCouncil(null, a).first, true);
  const b = mk({ wyckoff: "PHAN_PHOI", elliott: "TANG", weinstein: "GIAM" });
  const d = diffCouncil(memoOf(a), b);
  assert.deepEqual(d.changes.map((x) => [x.method, x.from, x.to]), [["wyckoff", "TICH_LUY", "PHAN_PHOI"]]);
  assert.deepEqual(d.newConflicts, ["W"]);
  assert.deepEqual(diffCouncil(memoOf(b), b), { changes: [], newConflicts: [], first: false });
});

function bookVault() {
  const vault = createVault();
  const notes = buildDocNotes({ id: "abcdef1", title: "Phương pháp Wyckoff VSA", fileName: "w.pdf", kind: "pdf", uploadedAt: "2026-12-22T08:00:00.000Z", bytes: 1, sha256: "s", storage: "volume" },
    { kind: "pdf", sections: [{ heading: "Trang 1", text: "Mở đầu." }, { heading: "Trang 2", text: "Giai đoạn tích luỹ là lúc dòng tiền lớn gom hàng trong vùng đi ngang.\nSpring là cú rũ bỏ cuối cùng dưới đáy vùng tích luỹ." }], stats: { pages: 2 }, needsOcr: false, warnings: [] });
  const notes2 = buildDocNotes({ id: "bbbbbb2", title: "Hồi ức của một thiên tài đầu tư chứng khoán", fileName: "l.pdf", kind: "pdf", uploadedAt: "2026-12-22T08:00:00.000Z", bytes: 1, sha256: "t", storage: "volume" },
    { kind: "pdf", sections: [{ heading: "Trang 9", text: "Tôi luôn cắt lỗ sớm, vì thua lỗ nhỏ là cái giá để ở lại cuộc chơi." }], stats: { pages: 1 }, needsOcr: false, warnings: [] });
  return { vault, ready: Promise.all([...notes, ...notes2].map((n) => vault.write(n.rel, n.text))) };
}

test("Dịch vụ: tắt → null; lookup gắn câu trích nguyên văn của đúng sách; câu hỏi kỷ luật chỉ khi có đoạn sách đỡ", async () => {
  const { vault, ready } = bookVault(); await ready;
  let on = false;
  const passages = createPassageIndex({ getVault: () => vault, log: quiet });
  const svc = createCouncilService({ enabled: () => on, getVault: () => vault, passages, log: quiet,
    sources: { cycle3d: async () => ({ views: { W: [v("wyckoff", "acc-C", "TICH_LUY")] } }), priceAction: async () => null } });
  assert.equal(await svc.lookup("HPG"), null);
  on = true;
  assert.equal(await svc.lookup("hp"), null);
  const c = await svc.lookup("hpg");
  const wy = c.rows.find((r) => r.method === "wyckoff");
  assert.deepEqual([wy.state, wy.citation.book, wy.citation.page], ["TICH_LUY", "Phương pháp Wyckoff VSA", 2]);
  const pages = await passages.pages();
  assert.ok(quoteOnPage(pages.find((p) => p.page === 2), wy.citation.quote));
  assert.deepEqual(c.discipline.map((q) => [q.id, q.citation.page]), [["stop", 9]]);
});

test("Theo lịch: lần đầu chỉ nhớ, ≥ 2 phương pháp đổi → một sự kiện hộp thư; 1 phương pháp đổi → không; một lần / ngày trong cửa sổ 16:20", async () => {
  const vault = createVault();
  let t = at("2026-12-22", 16, 25);
  const state = { wy: ["acc-C", "TICH_LUY"], el: ["Minor 3", "TANG"] };
  const delivered = [];
  const svc = createCouncilService({ enabled: () => true, getVault: () => vault, now: () => t, owners: () => ["u1"], log: quiet,
    sources: { watchlists: async () => ({ state: { lists: [{ tickers: ["HPG"] }] } }), decision: async () => ({ portfolio: [] }),
      cycle3d: async () => ({ views: { W: [v("wyckoff", ...state.wy), v("elliott", ...state.el)] } }) },
    deliver: async (uid, evs) => delivered.push(...evs.map((e) => ({ uid, ...e }))) });
  assert.equal((await svc.tick())[0].events.length, 0);        // lần đầu chỉ nhớ
  assert.equal(await svc.tick(), null);                         // đã chạy hôm nay
  state.wy = ["dist-B", "PHAN_PHOI"];
  t = at("2026-12-23", 16, 30);
  // Chỉ 1 phương pháp đổi, nhưng sinh mâu thuẫn mới ở khung tuần (Wyckoff xuống, Elliott lên) → một sự kiện.
  assert.equal((await svc.tick())[0].events.length, 1);
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].rule, COUNCIL_RULE_ID);
  assert.match(delivered[0].textVi, /^HPG: Hội đồng phương pháp đổi nhận định \(Wyckoff tích luỹ → phân phối; mâu thuẫn mới ở khung tuần\)/);
  t = at("2026-12-24", 15, 0);
  assert.equal(await svc.tick(), null);                         // ngoài cửa sổ
  state.wy = ["acc-D", "TANG"]; state.el = ["Minor 3", "TANG"];
  t = at("2026-12-24", 16, 21);
  await svc.tick();
  assert.equal(delivered.length, 1);                            // 1 đổi, mâu thuẫn biến mất → không báo
  state.wy = ["dist-A", "PHAN_PHOI"]; state.el = ["Minor 4", "GIAM"];
  t = at("2026-12-25", 16, 21);
  await svc.tick();
  assert.equal(delivered.length, 2);                            // 2 đổi
  assert.match(delivered[1].textVi, /Wyckoff tăng → phân phối, Elliott tăng → giảm/);
});

test("Công cụ method_council: mã sai → lỗi; tắt → lỗi; bật → bảng kèm chữ", async () => {
  let c = null;
  const tool = councilToolProvider({ lookup: async () => c }, { enabled: () => true });
  assert.equal(tool.has("method_council"), true);
  assert.equal((await tool.exec("method_council", { ticker: "??" })).ok, false);
  assert.equal((await tool.exec("method_council", { ticker: "HPG" })).ok, false);
  c = buildCouncil({ ticker: "HPG", readings: [reading("wyckoff", { state: "TANG", labelVi: "acc-E" })] });
  const r = await tool.exec("method_council", { ticker: "hpg" });
  assert.equal(r.ok, true); assert.match(r.data.text, /HPG · Hội đồng phương pháp/);
  assert.equal(councilToolProvider({ lookup: async () => c }).enabled(), false);
});
