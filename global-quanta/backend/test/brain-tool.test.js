// Bộ não Obsidian T-079 (FEATURE_BRAIN_TOOL): brain_search chỉ đọc cho agent Phòng họp AI qua /api/catalysts/chat.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { fullPath } from "../src/market/brain/notes.js";
import { createBrainTool, BRAIN_SEARCH_TOOL } from "../src/market/brain/brainTool.js";
import { buildToolList, buildSystemPrompt, createToolExecutor, loadToolSpecs } from "../src/market/catalystChat/chatTools.js";

async function seed() {
  const vault = createVault();
  await vault.write(fullPath("50-Phong-hop/Phòng họp 2026-12-18 VPL.md"), "---\ntype: \"phong-hop\"\nticker: \"VPL\"\ndate: \"2026-12-18\"\nasOf: \"2026-12-18\"\nevidence: \"THĂM DÒ\"\n---\n\n# Phòng họp 2026-12-18 VPL\n\nBản phân tích vòng nền.\n\n## Phe mua (THĂM DÒ)\n- Giá đóng cửa trên MA20 ba phiên, vùng mua còn hiệu lực.\n\n## Phe bán (THĂM DÒ)\n- Thanh khoản giảm so với trung bình.\n");
  await vault.write(fullPath("10-Ma/VPL.md"), "---\ntype: \"ma\"\nticker: \"VPL\"\nasOf: \"2026-12-18\"\n---\n\n# VPL\n\n## Phiên gần nhất 18/12/2026 (THĂM DÒ)\n- Vị trí giá vùng mua.\n");
  await vault.write(fullPath("70-Hoi-dap/Hỏi đáp 2026-12-18.md"), "---\ntype: \"hoi-dap\"\nevidence: \"HỎI ĐÁP\"\n---\n\n# Hỏi đáp\n\n## 09:00 · bậc B · ma\n- Hỏi: VPL vùng mua phe mua?\n");
  return vault;
}

test("Tắt: không có công cụ (specs null), gọi thẳng bị từ chối", async () => {
  const t = createBrainTool({ getVault: () => createVault() });
  assert.equal(t.specs(), null);
  assert.equal((await t.run("brain_search", { query: "VPL" })).ok, false);
});

test("Bật: tìm được phán quyết Phòng họp cũ và ghi chú mã, không bao giờ trả 70-Hoi-dap; kiểm tham số", async () => {
  const vault = await seed();
  const t = createBrainTool({ getVault: () => vault, enabled: () => true, today: () => "2026-12-18" });
  assert.deepEqual(t.specs().anthropic.map((x) => x.name), ["brain_search"]);
  const r = await t.run("brain_search", { query: "vùng mua phe mua", ticker: "vpl", limit: 8 });
  assert.equal(r.ok, true);
  const paths = r.data.hits.map((h) => h.path);
  assert.ok(paths.includes("50-Phong-hop/Phòng họp 2026-12-18 VPL.md"));
  assert.ok(paths.every((p) => !p.startsWith("70-Hoi-dap/")));
  const room = r.data.hits.find((h) => h.path.startsWith("50-Phong-hop/"));
  assert.equal(room.evidence, "THĂM DÒ"); assert.equal(room.asOf, "2026-12-18");
  assert.equal((await t.run("brain_search", { query: "x" })).ok, false);
  assert.equal((await t.run("brain_search", { query: "VPL", ticker: "VPL; DROP" })).ok, false);
  assert.equal((await t.run("brain_write", { query: "VPL" })).ok, false);
  assert.match((await t.run("brain_search", { query: "zzzz qqqq" })).notice, /Không có ghi chú/);
});

test("chatTools: brain null → danh sách công cụ và lời nhắc hệ thống y như main; bật → thêm brain_search + hướng dẫn; executor định tuyến brain_", async () => {
  const base = { macro: null, world: null, ws: null, elite: null };
  assert.deepEqual(buildToolList({ ...base, brain: null }), buildToolList(base));
  assert.equal(buildSystemPrompt({ ...base, brain: null }, "20/12/2026", "bull"), buildSystemPrompt(base, "20/12/2026", "bull"));
  const t = createBrainTool({ getVault: () => createVault(), enabled: () => true });
  const specs = await loadToolSpecs({ brain: () => t.specs() });
  assert.ok(buildToolList(specs).some((x) => x.name === BRAIN_SEARCH_TOOL.name));
  assert.match(buildSystemPrompt(specs, "20/12/2026"), /brain_search/);
  const calls = [];
  const exec = createToolExecutor({ getSnapshot: async () => null, calendar: async () => null, run: { brain: async (n, a) => { calls.push([n, a]); return { ok: true }; } } });
  assert.deepEqual(await exec("brain_search", { query: "VPL" }), { ok: true });
  assert.deepEqual(calls, [["brain_search", { query: "VPL" }]]);
  const noBrain = createToolExecutor({ getSnapshot: async () => null, calendar: async () => null, run: {} });
  assert.match((await noBrain("brain_search", {})).error, /Bộ não dự án hiện không khả dụng/);
});
