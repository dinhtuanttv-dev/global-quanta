// Nhà phân tích theo lịch (T-124, phương án B PR B1, FEATURE_BRAIN_BRIEFS): 08:30 / 11:35 / 15:30 ngày giao dịch, thứ Bảy 09:00;
// mỗi khung một lần mỗi ngày, chỉ trong cửa sổ 90 phút; dữ liệu cũ → ghi chú "dữ liệu cũ", không gửi; lỗi AI thử lại có giới hạn; tắt → không làm gì.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { createBriefService, dueSlots, newestTabDate, briefMarkdown, BRIEF_SLOTS, BRIEF_STATE } from "../src/market/brain/briefs.js";
import { BRAIN_TOOL_EXCLUDED } from "../src/market/brain/brainTool.js";

const quiet = { warn() {}, info() {}, log() {} };
/** Giờ VN → mili giây UTC. */
const at = (date, hhmm) => Date.parse(`${date}T${hhmm}:00+07:00`);

test("Khung: 08:30 / 11:35 / 15:30 ngày giao dịch, thứ Bảy 09:00; cửa sổ 90 phút; ngày nghỉ không có khung ngày", () => {
  assert.deepEqual(BRIEF_SLOTS.map((s) => [s.id, s.at]), [["sang", "08:30"], ["trua", "11:35"], ["chieu", "15:30"], ["tuan", "09:00"]]);
  const trading = () => true, closed = () => false;
  assert.deepEqual(dueSlots(at("2026-12-21", "08:29"), { isTradingDay: trading }).map((s) => s.id), []);
  assert.deepEqual(dueSlots(at("2026-12-21", "08:30"), { isTradingDay: trading }).map((s) => s.id), ["sang"]);
  assert.deepEqual(dueSlots(at("2026-12-21", "09:59"), { isTradingDay: trading }).map((s) => s.id), ["sang"]);
  assert.deepEqual(dueSlots(at("2026-12-21", "10:00"), { isTradingDay: trading }).map((s) => s.id), [], "quá 90 phút không chạy bù");
  assert.deepEqual(dueSlots(at("2026-12-21", "15:31"), { isTradingDay: trading }).map((s) => s.id), ["chieu"]);
  assert.deepEqual(dueSlots(at("2026-12-26", "09:10"), { isTradingDay: closed }).map((s) => s.id), ["tuan"], "26/12/2026 là thứ Bảy");
  assert.deepEqual(dueSlots(at("2026-12-25", "09:10"), { isTradingDay: trading }).map((s) => s.id), ["sang"], "thứ Sáu không có rà soát tuần");
  assert.deepEqual(dueSlots(at("2026-12-26", "08:40"), { isTradingDay: closed }).map((s) => s.id), []);
});

test("newestTabDate / briefMarkdown: lấy ngày mới nhất của nguồn tab; ghi chú có frontmatter, nguồn, dòng 'dữ liệu cũ' khi cũ", () => {
  assert.equal(newestTabDate([{ kind: "tab", asOf: "2026-12-18" }, { kind: "tab", asOf: "2026-12-19T08:00:00Z" }, { kind: "note", asOf: "2026-12-21" }]), "2026-12-19");
  assert.equal(newestTabDate([{ kind: "note", asOf: "2026-12-21" }]), null);
  const md = briefMarkdown({ slot: BRIEF_SLOTS[0], date: "2026-12-21", text: "VN-Index đóng 1.280 [1].", sources: [{ n: 1, labelVi: "Tab Tổng quan", asOf: "2026-12-19" }], model: "m", provider: "gemini", dataDate: "2026-12-12", stale: true, at: "x" });
  assert.match(md, /^---\ntype: "ban-tin"\nslot: "sang"/);
  assert.match(md, /Dữ liệu cũ: nguồn mới nhất là phiên 12\/12\/2026/);
  assert.match(md, /- \[1\] Tab Tổng quan \(19\/12\/2026\)/);
  assert.ok(BRAIN_TOOL_EXCLUDED.includes("90-Ban-tin/"), "bản tin AI không là nguồn của AI");
});

function fakeAssist(results, seen = []) {
  let i = 0;
  return { seen, available: (u) => u === "owner", async run(o) { seen.push(o); const r = results[Math.min(i++, results.length - 1)]; if (r instanceof Error) throw r; return r; } };
}
const OK = (asOf) => ({ text: "VN-Index đóng 1.280 điểm [1].\nNgành Chứng khoán dẫn dắt [2].", sources: [{ n: 1, kind: "tab", tab: "tong-quan", labelVi: "Tab Tổng quan", asOf }, { n: 2, kind: "tab", tab: "phan-tich-nganh", labelVi: "Ngành · RRG", asOf }], model: "gemini-test", provider: "gemini", dropped: 0, noData: false });

test("Dịch vụ: tắt → không chạy; bật → chạy khung đến hạn một lần, ghi 90-Ban-tin + trạng thái, gửi đi khi dữ liệu mới; lần tick sau không chạy lại", async () => {
  let on = false, t = at("2026-12-21", "08:31");
  const vault = createVault(), sent = [];
  const assist = fakeAssist([OK("2026-12-19")]);
  const svc = createBriefService({ enabled: () => on, getVault: () => vault, assist, owner: () => "owner", now: () => t, log: quiet,
    freshDate: (kind, date) => (kind === "today" ? date : "2026-12-19"), deliver: async (b) => { sent.push(b); return { ok: true, channels: ["test"] }; } });
  assert.equal(await svc.tick(), null);
  assert.equal(assist.seen.length, 0);
  on = true;
  const r = await svc.tick();
  assert.equal(r.length, 1); assert.equal(r[0].slot, "sang"); assert.equal(r[0].ok, true);
  assert.equal(assist.seen[0].long, true, "bản tin dùng luật dài"); assert.equal(assist.seen[0].userId, "owner");
  assert.equal(assist.seen[0].authorization, undefined, "không dữ liệu riêng");
  const md = await vault.read(`${BRAIN_ROOT}/90-Ban-tin/2026/12/21-sang.md`);
  assert.match(md, /# Bản tin trước giờ mở cửa 21\/12\/2026/);
  assert.equal(sent.length, 1); assert.equal(sent[0].stale, false);
  const st = await vault.readJson(BRIEF_STATE);
  assert.equal(st.runs["2026-12-21:sang"].status, "ok"); assert.deepEqual(st.runs["2026-12-21:sang"].delivered, { ok: true, channels: ["test"] });
  t += 5 * 60_000;
  assert.deepEqual(await svc.tick(), [{ slot: "sang", ok: false, error: "done", run: st.runs["2026-12-21:sang"] }]);
  assert.equal(assist.seen.length, 1, "khởi động lại / tick sau không chạy trùng");
  const items = await svc.list();
  assert.equal(items[0].key, "2026-12-21:sang"); assert.match(items[0].markdown, /Ngành Chứng khoán dẫn dắt/);
});

test("Dịch vụ: dữ liệu cũ hơn phiên cần → ghi 'dữ liệu cũ', KHÔNG gửi; lỗi AI → thử lại sau 15 phút, tối đa 3 lần; chủ dự án không có AI → bỏ qua", async () => {
  let t = at("2026-12-21", "11:36");
  const vault = createVault(), sent = [];
  const svc = createBriefService({ enabled: () => true, getVault: () => vault, assist: fakeAssist([OK("2026-12-19")]), owner: () => "owner", now: () => t, log: quiet,
    freshDate: (kind, date) => (kind === "today" ? date : "2026-12-19"), deliver: async (b) => { sent.push(b); return { ok: true }; } });
  const r = await svc.runSlot("trua");
  assert.equal(r.ok, true); assert.equal(r.brief.stale, true); assert.equal(sent.length, 0);
  assert.equal((await vault.readJson(BRIEF_STATE)).runs["2026-12-21:trua"].status, "stale");

  const seen = [];
  const v2 = createVault();
  const flaky = createBriefService({ enabled: () => true, getVault: () => v2, assist: fakeAssist([new Error("quota"), null, null, OK("2026-12-21")], seen), owner: () => "owner", now: () => t, log: quiet });
  assert.equal((await flaky.runSlot("chieu")).error, "ai");
  assert.equal((await flaky.runSlot("chieu")).error, "wait", "chưa đủ 15 phút");
  t += 15 * 60_000; assert.equal((await flaky.runSlot("chieu")).error, "ai");
  t += 15 * 60_000; assert.equal((await flaky.runSlot("chieu")).error, "ai");
  t += 15 * 60_000; assert.equal((await flaky.runSlot("chieu")).error, "wait", "quá 3 lần");
  assert.equal(seen.length, 3);
  assert.equal((await flaky.runSlot("chieu", { force: true })).ok, true, "chạy tay force được");

  const noAi = createBriefService({ enabled: () => true, getVault: () => createVault(), assist: { available: () => false }, owner: () => "owner", now: () => t, log: quiet });
  assert.equal((await noAi.runSlot("sang")).error, "no-ai");
  assert.equal((await noAi.runSlot("khong-co")).error, "slot");
});

test("Route /api/brain/briefs: tắt → 404; chưa đăng nhập 401; không phải chủ 403; chủ xem danh sách và chạy tay; slot sai 400; đã chạy 409", async (t) => {
  const express = (await import("express")).default;
  const { createBrainBriefsRouter } = await import("../src/routes/brainBriefs.js");
  let on = false;
  const vault = createVault();
  const svc = createBriefService({ enabled: () => true, getVault: () => vault, assist: fakeAssist([OK("2026-12-21")]), owner: () => "owner", now: () => at("2026-12-21", "15:40"), log: quiet });
  const app = express();
  app.use("/b", createBrainBriefsRouter({ getBriefs: () => svc, verifyUser: async (h) => (h === "Bearer O" ? "owner" : h === "Bearer X" ? "x" : null), getFeatures: () => ({ brainBriefs: on }), owners: () => ["owner"] }));
  app.use((req, res) => res.status(404).json({ error: "404" }));
  const srv = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  t.after(() => srv.close());
  const base = `http://127.0.0.1:${srv.address().port}/b`;
  const call = async (path, { token, body, method = body ? "POST" : "GET" } = {}) => { const r = await fetch(`${base}${path}`, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, json: await r.json().catch(() => null) }; };
  assert.equal((await call("/", { token: "O" })).status, 404);
  on = true;
  assert.equal((await call("/")).status, 401);
  assert.equal((await call("/", { token: "X" })).status, 403);
  assert.equal((await call("/run", { token: "O", body: { slot: "xx" } })).status, 400);
  const run = await call("/run", { token: "O", body: { slot: "chieu" } });
  assert.equal(run.status, 201); assert.equal(run.json.path, "90-Ban-tin/2026/12/21-chieu.md"); assert.equal(run.json.stale, false);
  assert.equal((await call("/run", { token: "O", body: { slot: "chieu" } })).status, 409);
  const list = await call("/", { token: "O" });
  assert.equal(list.status, 200); assert.equal(list.json.items[0].key, "2026-12-21:chieu"); assert.equal(list.json.status.slots.length, 4);
});
