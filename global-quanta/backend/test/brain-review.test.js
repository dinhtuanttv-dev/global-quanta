// Sửa sau rà soát độc lập khi gộp #686–#693 (CLAUDE.md: rà soát sau khi gộp PR lớn). Mỗi test lỗi trên mã cũ, đạt trên bản sửa.
import test from "node:test";
import assert from "node:assert/strict";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { createVault } from "../src/market/brain/vault.js";
import { createBrainTool } from "../src/market/brain/brainTool.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { createAssistantTier, assistFromEnv } from "../src/market/brain/assistant.js";
import { createAuditor } from "../src/market/brain/auditor.js";
import { createHarvest } from "../src/market/brain/harvest.js";
import { createScholarExtractor, CARDS_SCHEMA } from "../src/market/brain/scholar.js";
import { createGenieService } from "../src/market/genie/genieService.js";

const quiet = { warn() {}, info() {}, log() {} };

async function vaultWithPrivate() {
  const v = createVault();
  await v.write(`${BRAIN_ROOT}/85-Kien-thuc/Wyckoff VSA/Spring.md`, `---\ntype: "kien-thuc"\nevidence: "MÔ TẢ"\n---\n\n# Spring\n\n## Định nghĩa (trang 41)\n- Spring wyckoff rũ bỏ pha C khối lượng thấp.\n`);
  await v.write(`${BRAIN_ROOT}/80-Thu-hoach/2026/12/21-12 Spring.md`, `---\ntype: "thu-hoach"\nevidence: "THĂM DÒ"\n---\n\n# Spring\n\n## Trả lời\nSpring wyckoff rũ bỏ pha C khối lượng thấp.\n`);
  await v.write(`${BRAIN_ROOT}/10-Ma/VPL.md`, `---\ntype: "ma"\nticker: "VPL"\nevidence: "THĂM DÒ"\n---\n\n# VPL\n\n## Phiên gần nhất\n- Spring wyckoff rũ bỏ pha C.\n`);
  return v;
}

test("Phòng họp AI (brain_search mặc định): không đọc 85-Kien-thuc và 80-Thu-hoach; bậc D của chủ dự án vẫn đọc được", async () => {
  const v = await vaultWithPrivate();
  const room = createBrainTool({ getVault: () => v, enabled: () => true });
  const hits = (await room.run("brain_search", { query: "spring wyckoff rũ bỏ pha C" })).data?.hits ?? [];
  assert.ok(hits.length > 0);
  assert.ok(hits.every((h) => !h.path.startsWith("85-Kien-thuc/") && !h.path.startsWith("80-Thu-hoach/")), JSON.stringify(hits.map((h) => h.path)));
  const kit = await createAssistantTools({ getVault: () => v }).build({ privateOk: true });
  const d = (await kit.exec("brain_search", { query: "spring wyckoff rũ bỏ pha C" })).data.hits.map((h) => h.path);
  assert.ok(d.some((p) => p.startsWith("85-Kien-thuc/")), JSON.stringify(d));
});

test("/api/genie/health: bậc D tắt → không có trường tierD (y như main)", async () => {
  const off = { available: () => false, run: async () => null, status: () => ({ enabled: false, providers: ["gemini"], order: ["gemini"], geminiPaid: false, owners: 1, budget: {} }) };
  const on = { ...off, status: () => ({ ...off.status(), enabled: true }) };
  const svc = (assist) => createGenieService({ getDecision: async () => null, getTopbar: async () => null, getVnCloses: async () => [], librarian: null, assist, log: quiet });
  assert.equal("tierD" in (await svc(off).health()), false);
  assert.equal((await svc(on).health()).tierD.enabled, true);
});

/** Claude giả: gọi journal_positions rồi trả lời chỉ trích ghi chú (không trích Nhật ký). */
function claudeUsesJournal() {
  const script = [{ calls: [{ name: "journal_positions", args: {} }] }, { calls: [{ name: "brain_search", args: { query: "VPL", ticker: "VPL" } }] }, { text: "Bạn đang giữ VPL, ghi chú VPL nói về spring [2]." }];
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

test("Thu hoạch: lượt có gọi công cụ Nhật ký thì không lưu, kể cả khi câu chỉ trích nguồn khác", async () => {
  const v = await vaultWithPrivate();
  const journal = { forRequest: () => ({ tools: [{ name: "journal_positions", description: "x", input_schema: { type: "object", properties: {} } }], has: (n) => n === "journal_positions",
    exec: async () => ({ ok: true, data: { asOf: "2026-12-21", positions: [{ ticker: "VPL", openQty: 2000 }] } }) }) };
  const h = createHarvest({ getVault: () => v, enabled: () => true });
  const tier = createAssistantTier({ enabled: () => true, owners: () => ["u1"], tools: createAssistantTools({ getVault: () => v, journal }), config: assistFromEnv({ BRAIN_ASSIST_PROVIDERS: "claude" }),
    auditor: createAuditor(), log: quiet, hasClaude: () => true, claudeApi: async () => claudeUsesJournal(), todayVn: () => "2026-12-21", harvest: h });
  const r = await tier.run({ question: "Tôi đang giữ mã nào?", userId: "u1", journalToken: "tok" });
  assert.ok(r.answerId, JSON.stringify(r));
  assert.ok(r.sources.every((s) => !String(s.tool ?? "").startsWith("journal_")), "câu không trích Nhật ký");
  assert.deepEqual(await h.save({ userId: "u1", answerId: r.answerId }), { ok: false, error: "journal" });
});

test("Người học qua Claude: lời dặn hệ thống có đủ lược đồ JSON (tên khoá concept / statement / pages)", async () => {
  const seen = [];
  const ex = createScholarExtractor({ paid: false, claudeModel: "claude-test", claudeApi: async () => ({ create: async (p) => { seen.push(p); return { content: [{ type: "text", text: "{\"cards\":[]}" }] }; } }) });
  await ex({ system: "Hệ thống", text: "Đoạn sách", schema: CARDS_SCHEMA });
  for (const k of ["concept", "statement", "pages", "kind", "khai-niem"]) assert.match(seen[0].system, new RegExp(k), k);
});
