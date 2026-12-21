// Thu hoạch (T-109, FEATURE_BRAIN_HARVEST): lưu câu trả lời bậc D đã kiểm vào 80-Thu-hoach. Gateway giữ bản đã kiểm theo answerId,
// chỉ người hỏi (chủ dự án) lưu được, câu có nguồn Nhật ký không lưu; tắt → hợp đồng câu trả lời và route y như trước.
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { createVault } from "../src/market/brain/vault.js";
import { createHarvest, harvestMarkdown, HARVEST } from "../src/market/brain/harvest.js";
import { createBrainHarvestRouter } from "../src/routes/brainHarvest.js";
import { createAssistantTier, assistFromEnv } from "../src/market/brain/assistant.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { createAuditor } from "../src/market/brain/auditor.js";
import { orchestrate } from "../src/market/brain/orchestrator.js";

const quiet = { warn() {}, info() {}, log() {} };
const T0 = Date.parse("2026-12-21T03:00:00Z"); // 10:00 giờ VN
const ANSWER = { text: "VPL có mức dừng 89.685 [1].", sources: [{ n: 1, kind: "note", path: "10-Ma/VPL.md", labelVi: "VPL · Phiên gần nhất", asOf: "2026-12-19" }, { n: 2, kind: "tab", tool: "elite_ticker", tab: "quyet-dinh", labelVi: "Tab Quyết định · elite_ticker", asOf: "2026-12-21" }],
  model: "claude-test", provider: "claude", dropped: 0, noData: false };

function mk({ on = true, t = T0 } = {}) {
  const clock = { t };
  const vault = createVault();
  const changes = [];
  const h = createHarvest({ getVault: () => vault, enabled: () => on, onChange: (r) => changes.push(r), now: () => clock.t });
  return { h, vault, changes, clock };
}

test("harvestMarkdown: frontmatter thu-hoach (THĂM DÒ, ngày VN), câu hỏi, trả lời kèm model, nguồn có liên kết Obsidian", () => {
  const md = harvestMarkdown({ title: "VPL mức dừng", question: "VPL mức dừng bao nhiêu?", text: ANSWER.text, sources: ANSWER.sources, model: "claude-test", provider: "claude", savedAt: "2026-12-20T18:30:00.000Z" });
  assert.match(md, /^---\ntype: "thu-hoach"\ntitle: "VPL mức dừng"/);
  assert.match(md, /asOf: "2026-12-21"/, "18:30 UTC = 01:30 ngày 21 giờ VN");
  assert.match(md, /evidence: "THĂM DÒ"/);
  assert.match(md, /## Trả lời \(bậc D, claude-test, 21\/12\/2026\)\nVPL có mức dừng 89\.685 \[1\]\./);
  assert.match(md, /- \[1\] VPL · Phiên gần nhất \(19\/12\/2026\) · \[\[10-Ma\/VPL\]\]/);
  assert.match(md, /- \[2\] Tab Quyết định · elite_ticker \(21\/12\/2026\)\n/);
});

test("remember: tắt, thiếu người hỏi, câu 'chưa có dữ liệu' → không giữ", () => {
  assert.equal(mk({ on: false }).h.remember({ userId: "u1", question: "q", answer: ANSWER }), null);
  const { h } = mk();
  assert.equal(h.remember({ userId: null, question: "q", answer: ANSWER }), null);
  assert.equal(h.remember({ userId: "u1", question: "q", answer: { ...ANSWER, noData: true } }), null);
  assert.match(h.remember({ userId: "u1", question: "q", answer: ANSWER }), /^[0-9a-f-]{36}$/);
});

test("save: đúng người → 80-Thu-hoach/YYYY/MM/DD-MM ‹câu hỏi›.md, trùng tên thêm (2), đồng bộ; người khác 403; lưu rồi / quá hạn → gone; Nhật ký → từ chối", async () => {
  const { h, vault, changes, clock } = mk();
  const id = h.remember({ userId: "u1", question: "VPL mức dừng bao nhiêu?", answer: ANSWER });
  assert.deepEqual(await h.save({ userId: "u2", answerId: id }), { ok: false, error: "forbidden" });
  const r = await h.save({ userId: "u1", answerId: id });
  assert.deepEqual(r, { ok: true, path: "80-Thu-hoach/2026/12/21-12 VPL mức dừng bao nhiêu.md" });
  assert.match(await vault.read(`${BRAIN_ROOT}/${r.path}`), /89\.685/);
  assert.deepEqual(changes, ["thu hoạch"]);
  assert.deepEqual(await h.save({ userId: "u1", answerId: id }), { ok: false, error: "gone" }, "lưu một lần");
  const id2 = h.remember({ userId: "u1", question: "VPL mức dừng bao nhiêu?", answer: ANSWER });
  assert.equal((await h.save({ userId: "u1", answerId: id2 })).path, "80-Thu-hoach/2026/12/21-12 VPL mức dừng bao nhiêu (2).md");
  const id3 = h.remember({ userId: "u1", question: "x", answer: ANSWER });
  assert.equal((await h.save({ userId: "u1", answerId: id3, title: "Ghi chú [VPL]/dừng" })).path, "80-Thu-hoach/2026/12/21-12 Ghi chú VPL dừng.md");
  const old = h.remember({ userId: "u1", question: "cũ", answer: ANSWER });
  clock.t += HARVEST.ttlMs + 1;
  assert.deepEqual(await h.save({ userId: "u1", answerId: old }), { ok: false, error: "gone" });
  const j = h.remember({ userId: "u1", question: "nhật ký", answer: { ...ANSWER, sources: [{ n: 1, kind: "tab", tool: "journal_stats", tab: "quyet-dinh", labelVi: "Tab Quyết định · journal_stats" }] } });
  assert.deepEqual(await h.save({ userId: "u1", answerId: j }), { ok: false, error: "journal" });
  assert.deepEqual(await h.save({ userId: "u1", answerId: "khong-co" }), { ok: false, error: "gone" });
});

test("Giữ tối đa 50 câu gần nhất", () => {
  const { h } = mk();
  const first = h.remember({ userId: "u1", question: "0", answer: ANSWER });
  for (let k = 1; k <= HARVEST.keep + 1; k++) h.remember({ userId: "u1", question: String(k), answer: ANSWER });
  assert.ok(h.size() <= HARVEST.keep + 1);
  return h.save({ userId: "u1", answerId: first }).then((r) => assert.deepEqual(r, { ok: false, error: "gone" }));
});

/** Claude giả: một lượt tìm, một lượt trả lời. */
function fakeClaude(script) {
  let i = 0;
  return { stream() {
    const step = script[i++] ?? { text: "" };
    let cb = null;
    return { on(ev, f) { if (ev === "text") cb = f; return this; },
      async finalMessage() {
        if (step.calls) return { stop_reason: "tool_use", model: "claude-test", content: step.calls.map((c, k) => ({ type: "tool_use", id: `t${i}${k}`, name: c.name, input: c.args })) };
        cb?.(step.text); return { stop_reason: "end_turn", model: "claude-test", content: [{ type: "text", text: step.text }] };
      } };
  } };
}

test("Bậc D + Điều phối: Thu hoạch bật → câu trả lời có answerId; tắt → không có trường answerId (hợp đồng y như trước)", async () => {
  const vault = createVault();
  await vault.write(`${BRAIN_ROOT}/10-Ma/VPL.md`, `---\ntype: "ma"\nticker: "VPL"\nasOf: "2026-12-19"\nevidence: "THĂM DÒ"\n---\n\n# VPL\n\n## Phiên gần nhất 19/12/2026 (THĂM DÒ)\n- Giá đóng cửa 103.100 · mức dừng 89.685\n`);
  const run = async (harvest) => {
    const assist = createAssistantTier({ enabled: () => true, owners: () => ["u1"], tools: createAssistantTools({ getVault: () => vault, today: () => "2026-12-21" }), config: assistFromEnv({ BRAIN_ASSIST_PROVIDERS: "claude" }),
      auditor: createAuditor(), log: quiet, hasClaude: () => true, claudeApi: async () => fakeClaude([{ calls: [{ name: "brain_search", args: { query: "VPL mức dừng", ticker: "VPL" } }] }, { text: "VPL có mức dừng 89.685 [1]." }]),
      todayVn: () => "2026-12-21", harvest });
    return orchestrate({ question: "VPL mức dừng bao nhiêu?", a: { intent: "UNKNOWN", text: "?", cards: [] }, librarian: null, assist, userId: "u1", log: quiet });
  };
  const off = await run(null);
  assert.equal(off.tier, "D"); assert.ok(!("answerId" in off));
  const { h } = mk();
  const on = await run(h);
  assert.match(on.answerId, /^[0-9a-f-]{36}$/);
  const saved = await h.save({ userId: "u1", answerId: on.answerId });
  assert.equal(saved.ok, true);
});

async function serve(router) {
  const app = express(); app.use("/h", router);
  const srv = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${srv.address().port}/h`;
  return { srv, call: async (path, { token, body } = {}) => { const r = await fetch(`${base}${path}`, { method: "POST", headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json" }, body: JSON.stringify(body ?? {}) }); return { status: r.status, json: await r.json().catch(() => null) }; } };
}

test("Route /api/brain/harvest: tắt → 404; chưa đăng nhập 401; không phải chủ 403; lưu 201; cũ 410; Nhật ký 422", async () => {
  const { h } = mk();
  let flag = false;
  const verifyUser = async (hd) => ({ "Bearer o": "owner", "Bearer x": "other" })[hd] ?? null;
  const { srv, call } = await serve(createBrainHarvestRouter({ getHarvest: () => h, verifyUser, getFeatures: () => ({ brainHarvest: flag }), owners: () => ["owner"] }));
  try {
    assert.equal((await call("/save", { token: "o" })).status, 404);
    flag = true;
    assert.equal((await call("/save")).status, 401);
    assert.equal((await call("/save", { token: "x" })).status, 403);
    const id = h.remember({ userId: "owner", question: "VPL?", answer: ANSWER });
    const ok = await call("/save", { token: "o", body: { answerId: id } });
    assert.equal(ok.status, 201); assert.match(ok.json.path, /^80-Thu-hoach\/2026\/12\/21-12 VPL\.md$/);
    assert.equal((await call("/save", { token: "o", body: { answerId: id } })).status, 410);
    const j = h.remember({ userId: "owner", question: "nk", answer: { ...ANSWER, sources: [{ n: 1, kind: "tab", tool: "journal_trades", labelVi: "x" }] } });
    const r = await call("/save", { token: "o", body: { answerId: j } });
    assert.equal(r.status, 422); assert.match(r.json.error, /Nhật ký/);
  } finally { srv.close(); }
});
