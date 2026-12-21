// Bậc D của AI Thần đèn (T-103, FEATURE_BRAIN_ASSIST): Gemini trước, Claude sau; chỉ chủ dự án; câu lệch số / không nguồn bị bỏ;
// BRAIN_GEMINI_PAID tắt → câu cần nguồn riêng đi thẳng Claude; hết ngân sách → lùi bậc; tắt → y như main. Model giả có kịch bản, không gọi API.
import test from "node:test";
import assert from "node:assert/strict";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { createVault } from "../src/market/brain/vault.js";
import { createLibrarian } from "../src/market/brain/librarian.js";
import { orchestrate, NO_AI_HINT } from "../src/market/brain/orchestrator.js";
import { createAuditor } from "../src/market/brain/auditor.js";
import { createBudget } from "../src/market/brain/budget.js";
import { createAssistantTier, assistFromEnv, verifyAnswer, createSourceBook, sentencesOf, tabOfTool, pageOf, PRIVATE_Q, ASSISTANT_NO_DATA } from "../src/market/brain/assistant.js";
import { createAssistantTools, notePath, PRIVATE_DIRS } from "../src/market/brain/assistantTools.js";
import { buildAssistantSystem } from "../src/market/brain/assistantPrompt.js";
import { BRAIN_TOOL_EXCLUDED } from "../src/market/brain/brainTool.js";
import { fold } from "../src/market/brain/librarian.js";
import fs from "node:fs";
import { createGenieService } from "../src/market/genie/genieService.js";

const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/genie-prod-2026-12-10.json", import.meta.url), "utf8"));

const quiet = { warn() {}, info() {}, log() {} };
const OWNER = "u-owner";

async function buildVault() {
  const v = createVault();
  await v.write(`${BRAIN_ROOT}/10-Ma/VPL.md`, `---\ntype: "ma"\nticker: "VPL"\nasOf: "2026-12-19"\nevidence: "THĂM DÒ"\n---\n\n# VPL\n\n## Phiên gần nhất 19/12/2026 (THĂM DÒ)\n- Elite HL hạng 2 · tỷ trọng 15,0%\n- Giá đóng cửa 103.100 · mức dừng 89.685\n`);
  await v.write(`${BRAIN_ROOT}/60-Tai-lieu/2026/Wyckoff VSA (abc123).md`, `---\ntype: "tai-lieu"\ntitle: "Wyckoff VSA"\nasOf: "2026-12-20"\nevidence: "MÔ TẢ"\n---\n\n# Wyckoff VSA\n\nGiới thiệu.\n\n## Trang 41\n\nPha tích luỹ Wyckoff gồm 5 pha từ A đến E. Pha C có cú rũ bỏ (spring).\n\n## Trang 42\n\nKhối lượng giảm dần trong pha B.\n`);
  await v.write(`${BRAIN_ROOT}/85-Kien-thuc/_cho-duyet/Wyckoff VSA/Spring.md`, `---\ntype: "kien-thuc"\nevidence: "MÔ TẢ"\n---\n\n# Spring\n\n## Định nghĩa (trang 41)\n- Spring chưa duyệt wyckoff tích luỹ 99 pha.\n`);
  return v;
}

/** Gemini giả: mỗi lượt sendMessageStream trả bước tiếp theo của kịch bản ({ calls } hoặc { text } hoặc Error). */
function fakeGemini(script, seen = { prompts: [], tools: [] }) {
  let i = 0;
  return {
    seen, primary: "gemini-test", models: ["gemini-test"], currentModel: () => "gemini-test",
    startChat(o) { seen.prompts.push(o.systemInstruction); seen.tools.push(o.tools); return {
      async sendMessageStream() {
        const step = script[i++] ?? { text: "" };
        if (step instanceof Error) throw step;
        const text = step.text ?? "";
        const response = Promise.resolve({ functionCalls: () => step.calls ?? [] });
        return { stream: (async function* () { if (text) yield { text: () => text }; })(), response };
      },
    }; },
  };
}
/** Claude giả (api.stream): mỗi lượt trả tool_use hoặc chữ. */
function fakeClaude(script, seen = { n: 0, params: [] }) {
  let i = 0;
  return { seen, stream(params) {
    seen.n++; seen.params.push(params);
    const step = script[i++] ?? { text: "" };
    let cb = null;
    return {
      on(ev, f) { if (ev === "text") cb = f; return this; },
      async finalMessage() {
        if (step instanceof Error) throw step;
        if (step.calls) return { stop_reason: "tool_use", model: "claude-test", content: step.calls.map((c, k) => ({ type: "tool_use", id: `t${i}${k}`, name: c.name, input: c.args })) };
        cb?.(step.text);
        return { stop_reason: "end_turn", model: "claude-test", content: [{ type: "text", text: step.text }] };
      },
    };
  } };
}

const SEARCH_DOCS = { calls: [{ name: "brain_search", args: { query: "Wyckoff pha tích luỹ", onlyDocs: true } }] };
const SEARCH_VPL = { calls: [{ name: "brain_search", args: { query: "VPL mức dừng", ticker: "VPL" } }] };

function tier({ vault, gemini = null, claude = null, env = {}, enabled = true, owners = [OWNER], budget, auditor = createAuditor() } = {}) {
  const tools = createAssistantTools({ getVault: () => vault, today: () => "2026-12-21" });
  return createAssistantTier({ enabled: () => enabled, owners: () => owners, tools, config: assistFromEnv(env), auditor, budget, log: quiet,
    hasGemini: () => Boolean(gemini), hasClaude: () => Boolean(claude), geminiModel: async () => gemini, claudeApi: async () => claude, todayVn: () => "2026-12-21" });
}

test("Cấu hình: BRAIN_ASSIST_PROVIDERS mặc định gemini,claude; giá trị lạ bị bỏ; BRAIN_GEMINI_PAID mặc định tắt; BRAIN_ASSIST_DAILY 60", () => {
  assert.deepEqual(assistFromEnv({}), { providers: ["gemini", "claude"], paid: false, daily: 60, geminiMs: null, thinking: "low" });
  assert.deepEqual(assistFromEnv({ BRAIN_ASSIST_PROVIDERS: "claude, gpt ,gemini,claude", BRAIN_GEMINI_PAID: "1", BRAIN_ASSIST_DAILY: "5" }), { providers: ["claude", "gemini"], paid: true, daily: 5, geminiMs: null, thinking: "low" });
  assert.deepEqual(assistFromEnv({ BRAIN_ASSIST_PROVIDERS: "x", BRAIN_ASSIST_DAILY: "-1" }).providers, ["gemini", "claude"]);
  assert.equal(assistFromEnv({ BRAIN_ASSIST_DAILY: "-1" }).daily, 60);
  for (const q of ["Theo sách đã tải, pha tích luỹ có mấy bước?", "tài liệu quý 3 HPG", "nhật ký lệnh của tôi"]) assert.ok(PRIVATE_Q.test(fold(q)), q);
  assert.ok(!PRIVATE_Q.test(fold("ngành nào dẫn dắt")));
});

test("Kiểm câu: bỏ câu không [n], câu có số không truy được về nguồn của chính nó, từ cấm; nhận câu 'chưa có dữ liệu'", () => {
  const book = createSourceBook();
  const n1 = book.note({ path: "10-Ma/VPL.md", title: "VPL", heading: "Phiên gần nhất", evidence: "THĂM DÒ", asOf: "2026-12-19", text: "Giá đóng cửa 103.100 · mức dừng 89.685" });
  const n2 = book.tab("elite_ticker", { ticker: "VPL" }, { ok: true, data: { asOf: "2026-12-21", rank: 2, weight: 15 } });
  assert.equal(n1, 1); assert.equal(n2, 2); assert.equal(book.tab("elite_ticker", { ticker: "VPL" }, { ok: true, data: {} }), 2, "cùng công cụ + tham số → cùng số");
  const v = verifyAnswer("VPL đóng cửa 103.100, mức dừng 89.685 [1]. Hạng 2, tỷ trọng 15% [2]. Giá mục tiêu 150.000 [1]. Câu không nguồn. Nên mua VPL [2].", book, "VPL thế nào");
  assert.deepEqual(v.sentences.map((s) => s.refs), [[1], [2]]);
  assert.deepEqual(v.dropped.map((d) => d.why.split(":")[0]), ["số lệch", "không nguồn", "từ cấm"]);
  assert.equal(v.mismatch, 1);
  assert.equal(verifyAnswer(ASSISTANT_NO_DATA, createSourceBook(), "x").noData, true);
  assert.deepEqual(sentencesOf("- Ý một [1].\n- Ý hai [2]. Ý ba [1]."), ["Ý một [1].", "Ý hai [2].", "Ý ba [1]."]);
  assert.deepEqual(tabOfTool("ws_sector"), { tab: "phan-tich-nganh", labelVi: "Ngành" });
  assert.equal(tabOfTool("ws_commodities").tab, "ket-noi-the-gioi");
  assert.deepEqual([pageOf("Trang 41"), pageOf("Trang 41 (tiếp 2)"), pageOf("Định nghĩa (trang 12–14)"), pageOf("Trang trại"), pageOf(null)], [41, 41, 12, null, null]);
});

test("Bậc D: Gemini trả lời từ sách, nguồn ghi tên tài liệu và trang; câu lệch số bị bỏ và nói rõ; nguồn đánh số lại", async () => {
  const vault = await buildVault();
  const g = fakeGemini([SEARCH_DOCS, { text: "Theo sách Wyckoff VSA, pha tích luỹ gồm 5 pha từ A đến E [1]. Pha C kéo dài 37 phiên [1]." }]);
  const auditor = createAuditor();
  const d = tier({ vault, gemini: g, claude: fakeClaude([]), env: { BRAIN_GEMINI_PAID: "1" }, auditor });
  const r = await d.run({ question: "Theo sách đã tải, pha tích luỹ Wyckoff có mấy bước?", userId: OWNER });
  assert.equal(r.provider, "gemini"); assert.equal(r.model, "gemini-test");
  assert.match(r.text, /^Theo sách Wyckoff VSA, pha tích luỹ gồm 5 pha từ A đến E \[1\]\. \(Đã bỏ 1 câu không kiểm được\.\)$/);
  assert.equal(r.dropped, 1);
  assert.equal(r.sources.length, 1);
  assert.equal(r.sources[0].kind, "note"); assert.equal(r.sources[0].page, 41); assert.equal(r.sources[0].n, 1);
  assert.match(r.sources[0].labelVi, /Wyckoff VSA, trang 41/);
  assert.equal(r.sources[0].numbers, undefined, "không trả dữ liệu đối chiếu nội bộ");
  assert.match(g.seen.prompts[0], /Cuối MỖI câu ghi số nguồn/);
  const day = Object.values(auditor.summary().days)[0];
  assert.equal(day.d.ok, 1); assert.equal(day.d.models["gemini-test"], 1); assert.equal(day.d.mismatch, 1);
});

test("Bậc D: thẻ kiến thức chưa duyệt (_cho-duyet) không bao giờ là nguồn; note_read chặn đường dẫn ngoài phạm vi", async () => {
  const vault = await buildVault();
  const kit = await createAssistantTools({ getVault: () => vault, today: () => "2026-12-21" }).build({ privateOk: true });
  const r = await kit.exec("brain_search", { query: "spring chưa duyệt wyckoff", onlyDocs: true });
  assert.ok(r.ok); assert.ok(r.data.hits.every((h) => !h.path.startsWith("85-Kien-thuc/_cho-duyet/")));
  assert.ok(BRAIN_TOOL_EXCLUDED.includes("85-Kien-thuc/_cho-duyet/"));
  const nr = await kit.exec("note_read", { path: "60-Tai-lieu/2026/Wyckoff VSA (abc123).md", heading: "Trang 42" });
  assert.ok(nr.ok); assert.deepEqual(nr.data.hits.map((h) => h.heading), ["Trang 42"]);
  for (const bad of ["85-Kien-thuc/_cho-duyet/Wyckoff VSA/Spring.md", "70-Hoi-dap/x.md", "../x.md", "_state/brain-state.json", "10-Ma/VPL.txt", ""]) {
    assert.equal((await kit.exec("note_read", { path: bad })).ok, false, bad);
  }
  assert.equal(notePath("Global Quanta/10-Ma/VPL.md", []), "10-Ma/VPL.md");
  // privateOk = false: tài liệu tải lên / thẻ / ghi chú đã lưu biến mất khỏi cả brain_search lẫn note_read.
  const pub = await createAssistantTools({ getVault: () => vault, today: () => "2026-12-21" }).build({ privateOk: false });
  assert.equal((await pub.exec("brain_search", { query: "Wyckoff pha tích luỹ", onlyDocs: true })).data.hits.length, 0);
  assert.equal((await pub.exec("note_read", { path: "60-Tai-lieu/2026/Wyckoff VSA (abc123).md" })).ok, false);
  assert.ok((await pub.exec("note_read", { path: "10-Ma/VPL.md" })).ok);
  assert.deepEqual(PRIVATE_DIRS, ["60-Tai-lieu/", "80-Thu-hoach/", "85-Kien-thuc/", "86-Ban-do-khai-niem/", "87-So-tinh-huong/"]);
  assert.ok(kit.tools.some((t) => t.name === "note_read") && kit.tools.some((t) => t.name === "brain_search"));
  assert.doesNotMatch(buildAssistantSystem({ todayVn: "2026-12-21" }), /Lượt này không đọc được tài liệu/);
  assert.match(buildAssistantSystem({ todayVn: "2026-12-21", privateOk: false }), /Lượt này không đọc được tài liệu/);
});

test("Bậc D: Gemini 503 → Claude trả lời; mọi câu bị bỏ → chuyển Claude; câu không dữ liệu → 'chưa có dữ liệu', không gọi Claude", async () => {
  const vault = await buildVault();
  const claudeOk = () => fakeClaude([SEARCH_VPL, { text: "VPL có mức dừng 89.685 theo ghi chú phiên 19/12 (THĂM DÒ) [1]." }]);
  const c1 = claudeOk();
  const r1 = await tier({ vault, gemini: fakeGemini([new Error("[503 Service Unavailable] high demand")]), claude: c1 }).run({ question: "VPL mức dừng bao nhiêu?", userId: OWNER });
  assert.equal(r1.provider, "claude"); assert.equal(r1.model, "claude-test"); assert.match(r1.text, /89\.685 .*\[1\]\.$/); assert.equal(c1.seen.n, 2);
  const c2 = claudeOk();
  const r2 = await tier({ vault, gemini: fakeGemini([SEARCH_VPL, { text: "VPL có mức dừng 77.777 [1]." }]), claude: c2 }).run({ question: "VPL mức dừng bao nhiêu?", userId: OWNER });
  assert.equal(r2.provider, "claude", "Gemini bị bỏ hết câu → Claude");
  const c3 = fakeClaude([]);
  const r3 = await tier({ vault, gemini: fakeGemini([{ text: ASSISTANT_NO_DATA }]), claude: c3 }).run({ question: "Giá cà phê Brazil tuần sau?", userId: OWNER });
  assert.equal(r3.text, ASSISTANT_NO_DATA); assert.equal(r3.noData, true); assert.deepEqual(r3.sources, []); assert.equal(c3.seen.n, 0);
  // Cả hai hỏng → null (Điều phối lùi bậc).
  assert.equal(await tier({ vault, gemini: fakeGemini([new Error("503")]), claude: fakeClaude([new Error("overloaded")]) }).run({ question: "VPL mức dừng?", userId: OWNER }), null);
});

test("Bậc D: BRAIN_GEMINI_PAID tắt → câu về sách / tài liệu đi thẳng Claude, Gemini không được gọi; bật → Gemini trước", async () => {
  const vault = await buildVault();
  const gSeen = { prompts: [], tools: [] };
  const c = fakeClaude([SEARCH_DOCS, { text: "Theo sách Wyckoff VSA, trang 41, có 5 pha [1]." }]);
  const r = await tier({ vault, gemini: fakeGemini([], gSeen), claude: c }).run({ question: "Theo sách đã tải, pha tích luỹ có mấy bước?", userId: OWNER });
  assert.equal(r.provider, "claude"); assert.equal(gSeen.prompts.length, 0); assert.equal(r.sources[0].page, 41);
  // Câu thường khi chưa trả phí: Gemini chạy với lời dặn không có nguồn riêng.
  const g2 = fakeGemini([{ text: ASSISTANT_NO_DATA }]);
  await tier({ vault, gemini: g2, claude: fakeClaude([]) }).run({ question: "ngành nào đang dẫn dắt", userId: OWNER });
  assert.match(g2.seen.prompts[0], /Lượt này không đọc được tài liệu/);
});

test("Bậc D: chỉ chủ dự án + công tắc bật; hết ngân sách → null", async () => {
  const vault = await buildVault();
  const base = { vault, gemini: fakeGemini([{ text: ASSISTANT_NO_DATA }]), claude: null };
  assert.equal(tier({ ...base, enabled: false }).available(OWNER), false);
  assert.equal(tier(base).available("u-other"), false);
  assert.equal(tier(base).available(null), false);
  assert.equal(tier({ ...base, owners: [] }).available(OWNER), false);
  assert.equal(tier({ vault, gemini: null, claude: null }).available(OWNER), false, "không nhà cung cấp nào có khoá");
  assert.equal(tier(base).available(OWNER), true);
  const auditor = createAuditor();
  const t = tier({ ...base, budget: createBudget({ limits: { perUser: 0, global: 0 } }), auditor });
  assert.equal(await t.run({ question: "x y z", userId: OWNER }), null);
  assert.equal(Object.values(auditor.summary().days)[0].d.fallbacks["budget-global"], 1);
  assert.deepEqual(Object.keys(t.status()).sort(), ["budget", "enabled", "geminiPaid", "order", "owners", "providers"]);
});

// ---------- Điều phối ----------
const A = (intent, extra = {}) => ({ intent, text: `Bậc A ${intent}.`, sources: [{ id: "a", labelVi: "A", asOf: null }], focus: null, genieState: "idle", ...extra });
const fakeAssist = (result, calls = { n: 0 }) => ({ calls, available: (u) => u === OWNER, run: async () => { calls.n++; return typeof result === "function" ? result() : result; } });
const D_OK = { text: "VPL có mức dừng 89.685 [1].", sources: [{ n: 1, kind: "tab", id: "tool:elite_ticker", tab: "quyet-dinh", labelVi: "Tab Quyết định · elite_ticker", asOf: "2026-12-21" }], model: "gemini-test", provider: "gemini", dropped: 0, noData: false };

test("Điều phối: chủ dự án → bậc D trả AskAnswer (tier D, model, nguồn có tab); bậc A số liệu đơn giản vẫn trả lời trước", async () => {
  const vault = await buildVault();
  const lib = createLibrarian({ getVault: () => vault });
  const calls = { n: 0 };
  const r = await orchestrate({ question: "VPL thay đổi gì từ phiên 15/12?", a: A("UNKNOWN"), librarian: lib, userId: OWNER, assist: fakeAssist(D_OK, calls), log: quiet });
  assert.equal(r.tier, "D"); assert.equal(r.intent, "BRAIN"); assert.equal(r.model, "gemini-test"); assert.deepEqual(r.focus, { tab: "quyet-dinh" });
  assert.equal(r.text, D_OK.text); assert.deepEqual(r.sources, D_OK.sources); assert.equal(calls.n, 1);
  const m = await orchestrate({ question: "thị trường hôm nay", a: A("MARKET"), librarian: lib, userId: OWNER, assist: fakeAssist(D_OK, calls), log: quiet });
  assert.equal(m.tier, "A"); assert.equal(calls.n, 1, "bậc A trả lời trọn → không tốn lượt bậc D");
  // R41: câu hàng hoá → bậc D (đọc được công cụ hàng hoá) trước khi nói "kho chưa có".
  const g = await orchestrate({ question: "giá vàng hôm nay", a: A("MARKET"), librarian: lib, userId: OWNER, assist: fakeAssist(D_OK), log: quiet });
  assert.equal(g.tier, "D");
});

test("Điều phối: bậc D hỏng → đi tiếp đường cũ, câu bậc B nói rõ không dùng AI; người khác / tắt → y hệt khi không có bậc D", async () => {
  const vault = await buildVault();
  const lib = createLibrarian({ getVault: () => vault });
  const q = "VPL vì sao mức dừng";
  const plain = await orchestrate({ question: q, a: A("UNKNOWN"), librarian: lib, tickersIn: ["VPL"], log: quiet });
  assert.equal(plain.tier, "B");
  const failed = await orchestrate({ question: q, a: A("UNKNOWN"), librarian: lib, tickersIn: ["VPL"], userId: OWNER, assist: fakeAssist(null), log: quiet });
  assert.equal(failed.tier, "B"); assert.equal(failed.text, `${plain.text} ${NO_AI_HINT}`);
  const thrown = await orchestrate({ question: q, a: A("UNKNOWN"), librarian: lib, tickersIn: ["VPL"], userId: OWNER, assist: fakeAssist(() => { throw new Error("x"); }), log: quiet });
  assert.equal(thrown.tier, "B");
  for (const userId of [null, "u-other"]) {
    const calls = { n: 0 };
    const other = await orchestrate({ question: q, a: A("UNKNOWN"), librarian: lib, tickersIn: ["VPL"], userId, assist: fakeAssist(D_OK, calls), log: quiet });
    assert.deepEqual(other, plain); assert.equal(calls.n, 0);
  }
  // Không Thủ thư: chủ dự án vẫn có bậc D; bậc D hỏng thì giữ bậc A như main.
  assert.equal((await orchestrate({ question: q, a: A("UNKNOWN"), librarian: null, userId: OWNER, assist: fakeAssist(D_OK) })).tier, "D");
  assert.deepEqual(await orchestrate({ question: q, a: A("UNKNOWN"), librarian: null, userId: OWNER, assist: fakeAssist(null) }), { ...A("UNKNOWN"), tier: "A" });
});

test("AI Thần đèn: genieService chuyển assist + userId cho Điều phối; /health có tierD khi cấu hình, không có khi không truyền", async () => {
  const getDecision = () => ({ decision: async () => JSON.parse(JSON.stringify(FX.decision)) });
  const svc = (assist) => createGenieService({ getDecision, getTopbar: async () => null, getVnCloses: async () => [], librarian: null, assist, log: quiet });
  const calls = { n: 0 };
  const assist = { ...fakeAssist(D_OK, calls), status: () => ({ enabled: true, providers: ["gemini"], order: ["gemini", "claude"], geminiPaid: false, owners: 1, budget: {} }) };
  const r = await svc(assist).ask("Theo sách đã tải, pha tích luỹ Wyckoff có mấy bước?", { userId: OWNER });
  assert.equal(r.tier, "D"); assert.equal(calls.n, 1);
  const other = await svc(assist).ask("Theo sách đã tải, pha tích luỹ Wyckoff có mấy bước?", { userId: null });
  assert.notEqual(other.tier, "D");
  assert.equal((await svc(assist).health()).tierD.enabled, true);
  assert.equal("tierD" in (await svc(null).health()), false);
});
