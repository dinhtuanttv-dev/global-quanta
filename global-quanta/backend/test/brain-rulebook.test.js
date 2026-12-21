// Sổ tay quy tắc cá nhân (T-133, phương án C PR C4, FEATURE_BRAIN_RULEBOOK): đề xuất từ Nhật ký (chỉ khi mở khoá, số không lưu), từ câu chấm Sai
// có ghi chú, từ sổ điều ước đã có phán quyết; chỉ vào sổ khi bạn duyệt; bậc D đọc my_rules của chính người hỏi.
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createVault } from "../src/market/brain/vault.js";
import { createRulebook, journalProposals, feedbackProposals, wishProposals, rulesToolProvider, RULEBOOK_STATE } from "../src/market/brain/rulebook.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { createBrainRulebookRouter } from "../src/routes/brainRulebook.js";

const ep = (ticker, entryDate, exitDate, pnl, { stop = null, avgBuy = 100, avgSell = null, r = null, hold = 5, setup = null } = {}) =>
  ({ ticker, status: "closed", buyQty: 100, entryDate, exitDate, realizedPnl: pnl, stop, avgBuy, avgSell: avgSell ?? (pnl > 0 ? 110 : 90), rMultiple: r, holdingDays: hold, returnPct: pnl / 10000, setup });
const EPS = [
  ...Array.from({ length: 5 }, (_, i) => ep("HPG", `2026-10-0${i + 1}`, `2026-10-1${i}`, -500, { stop: 95, avgSell: 90, r: -2, hold: 15, setup: "Phá nền" })),
  ...Array.from({ length: 5 }, (_, i) => ep("FPT", `2026-11-0${i + 1}`, `2026-11-0${i + 3}`, 300, { stop: 95, avgSell: 104, r: 0.6, hold: 4, setup: "Đỉnh" })),
  ep("VNM", "2026-10-20", "2026-10-22", -200), ep("VNM", "2026-10-23", "2026-10-25", -200), ep("VNM", "2026-10-26", "2026-10-28", -100), ep("VNM", "2026-10-29", "2026-10-30", -100), ep("VNM", "2026-11-01", "2026-11-02", 50),
];

test("journalProposals: bán dưới cắt lỗ, thiếu cắt lỗ, giữ lệnh thua, chốt sớm, vào lại sau thua, thiết lập; chữ quy tắc không có số", () => {
  const ps = journalProposals(EPS);
  assert.deepEqual(ps.map((p) => p.key).sort(), ["gd:ban-duoi-cat-lo", "gd:de-lenh-thang-chay", "gd:giu-lenh-thua", "gd:nhap-cat-lo", "gd:thiet-lap-uu-tien:Đỉnh", "gd:thiet-lap-xem-lai:Phá nền", "gd:vao-lai-sau-thua"].sort());
  for (const p of ps) assert.doesNotMatch(p.ruleVi.replace(/1R|5 ngày/g, ""), /\d/, p.ruleVi); // chữ quy tắc cố định, không mang số Nhật ký
  assert.match(ps.find((p) => p.key === "gd:ban-duoi-cat-lo").evidenceVi, /^5\/5 lệnh thua/);
  assert.deepEqual(journalProposals(EPS.slice(0, 3)), [], "dưới 5 vòng thì không đề xuất");
});

test("feedbackProposals và wishProposals", () => {
  const f = feedbackProposals([{ id: "abc123", verdict: "sai", note: "Luôn nêu ngày dữ liệu", question: "HPG hôm nay ra sao?", at: "2026-12-20T03:00:00Z" }, { id: "x", verdict: "dung", note: "ok" }, { id: "y", verdict: "sai", note: " " }]);
  assert.equal(f.length, 1); assert.equal(f[0].ruleVi, "Khi tôi hỏi kiểu “HPG hôm nay ra sao?”: Luôn nêu ngày dữ liệu"); assert.match(f[0].evidenceVi, /20\/12\/2026/);
  assert.deepEqual(wishProposals({ verdict: "CHƯA ĐỦ MẪU" }), []);
  assert.equal(wishProposals({ verdict: "KHÔNG ĐẠT", horizons: { 20: { n: 64 } } })[0].key, "du:khong-dat");
});

test("Sổ tay: Nhật ký khoá → không đề xuất giao dịch; mở khoá → có; duyệt (sửa chữ) chỉ lưu chữ, không lưu bằng chứng; bỏ → không đề xuất lại; xoá", async () => {
  const vault = createVault();
  const journal = { verifySession: async (u, t) => { if (t !== "mo") throw new Error("khoá"); }, list: async () => [], getSettings: async () => ({}) };
  const B = createRulebook({ enabled: () => true, getVault: () => vault, getJournal: () => journal, feedback: async () => [{ id: "abc123", verdict: "sai", note: "Luôn nêu ngày dữ liệu", question: "HPG?", at: "2026-12-20T03:00:00Z" }], wishes: async () => null });
  assert.equal((await B.propose("u1", { journalToken: "sai" })).journal, "locked");
  assert.equal((await B.list("u1")).proposals.length, 1);
  const p = (await B.propose("u1", { journalToken: "mo" }));
  assert.equal(p.journal, "ok"); assert.equal(p.closedTrades, 0, "không có lệnh thì không đề xuất giao dịch");
  const fb = p.proposals[0];
  const r = await B.decide("u1", { key: fb.key, kind: fb.kind, ruleVi: "Luôn nêu ngày dữ liệu ở câu đầu", decision: "approved" });
  assert.equal(r.ok, true);
  const st = await vault.readJson(RULEBOOK_STATE);
  assert.deepEqual(Object.keys(st.users.u1.rules[0]).sort(), ["approvedAt", "key", "kind", "ruleVi"], "không lưu bằng chứng");
  assert.equal(st.users.u1.rules[0].ruleVi, "Luôn nêu ngày dữ liệu ở câu đầu");
  assert.equal((await B.list("u1")).proposals.length, 0, "đã duyệt thì không đề xuất lại");
  assert.equal((await B.decide("u1", { key: "gd:nhap-cat-lo", decision: "dismissed" })).ok, true);
  assert.equal((await B.decide("u1", { key: "xx:la", kind: "giao-dich", ruleVi: "abcdef", decision: "approved" })).error, "key");
  assert.equal((await B.decide("u1", { key: "gd:a", kind: "khac", ruleVi: "abcdef", decision: "approved" })).error, "rule");
  assert.equal((await B.rules("u2")).length, 0, "sổ tay của người khác");
  assert.equal((await B.remove("u1", fb.key)).ok, true);
  assert.equal((await B.rules("u1")).length, 0);
});

test("Nhật ký thật → đề xuất từ buildEpisodes; my_rules chỉ khi bật, privateOk, đúng người hỏi", async () => {
  const fills = [];
  let id = 0;
  for (let i = 0; i < 6; i++) {
    const d = (k) => `2026-10-${String(1 + i * 4 + k).padStart(2, "0")}`;
    fills.push({ id: `f${id++}`, kind: "fill", ticker: "HPG", side: "B", date: d(0), qty: 100, price: 100, fee: 0, stop: 95 }, { id: `f${id++}`, kind: "fill", ticker: "HPG", side: "S", date: d(2), qty: 100, price: 90, fee: 0, tax: 0 });
  }
  const vault = createVault();
  const B = createRulebook({ enabled: () => true, getVault: () => vault, getJournal: () => ({ verifySession: async () => {}, list: async () => fills, getSettings: async () => ({ feeRate: 0, taxRate: 0 }) }) });
  const p = await B.propose("u1", { journalToken: "mo" });
  assert.equal(p.closedTrades, 6);
  assert.ok(p.proposals.some((x) => x.kind === "giao-dich"), JSON.stringify(p.proposals));
  assert.equal(await vault.readJson(RULEBOOK_STATE), null, "rút đề xuất không ghi gì");
  await B.decide("u1", { key: p.proposals[0].key, kind: "giao-dich", ruleVi: p.proposals[0].ruleVi, decision: "approved" });
  let on = true;
  const T = createAssistantTools({ getVault: () => vault, extra: [rulesToolProvider(B, { enabled: () => on })] });
  assert.equal((await T.build({ privateOk: false, userId: "u1" })).tools.some((t) => t.name === "my_rules"), false);
  const kit = await T.build({ privateOk: true, userId: "u1" });
  const r = await kit.exec("my_rules", {});
  assert.equal(r.data.rules.length, 1); assert.equal(r.data.rules[0].kind, "Giao dịch");
  assert.equal((await (await T.build({ privateOk: true, userId: "u2" })).exec("my_rules", {})).data.rules.length, 0);
  on = false;
  assert.equal((await T.build({ privateOk: true, userId: "u1" })).tools.some((t) => t.name === "my_rules"), false);
});

test("Route: tắt = 404, chủ dự án, mã Nhật ký chỉ khi FEATURE_JOURNAL bật", async () => {
  const seen = [];
  const B = { list: async () => ({ rules: [], proposals: [] }), propose: async (u, o) => { seen.push(o.journalToken); return { journal: "none", rules: [], proposals: [] }; }, decide: async () => ({ ok: false, error: "key" }), remove: async () => ({ ok: false, rules: [] }) };
  let f = { brainRulebook: false, journal: false };
  const app = express();
  app.use("/r", createBrainRulebookRouter({ getRulebook: () => B, verifyUser: async (h) => (h === "Bearer a" ? "u1" : h === "Bearer b" ? "u9" : null), getFeatures: () => f, owners: () => ["u1"] }));
  app.use((req, res) => res.status(404).json({}));
  const srv = app.listen(0), base = `http://127.0.0.1:${srv.address().port}/r`;
  const call = (p, { auth = "Bearer a", method = "GET", headers = {}, body } = {}) => fetch(base + p, { method, headers: { authorization: auth, "content-type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined });
  try {
    assert.equal((await call("/")).status, 404);
    f = { brainRulebook: true, journal: false };
    assert.equal((await call("/", { auth: "Bearer b" })).status, 403);
    assert.equal((await call("/")).status, 200);
    await call("/propose", { method: "POST", headers: { "x-journal-token": "mo" } });
    f = { brainRulebook: true, journal: true };
    await call("/propose", { method: "POST", headers: { "x-journal-token": "mo" } });
    assert.deepEqual(seen, [null, "mo"]);
    assert.equal((await call("/decide", { method: "POST", body: { key: "x" } })).status, 400);
  } finally { srv.close(); }
});
