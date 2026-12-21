// T-114 — vì sao eval Gemini trả phí (21/12) chỉ trả lời 5/20: hết hạn 15 giây cả vòng, yêu cầu không huỷ được nên chạy nền ăn hạn mức,
// hết hạn của ta bị coi là lỗi tạm thời (chuyển mô hình + cho mô hình nghỉ), và dấu nguồn kiểu "[1, 2]" làm cả câu bị bỏ.
// Mỗi bài dưới đây trượt trên mã trước T-114. Model giả, không gọi API.
import test from "node:test";
import assert from "node:assert/strict";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { createVault } from "../src/market/brain/vault.js";
import { createAssistantTier, assistFromEnv, normalizeMarks, verifyAnswer, createSourceBook } from "../src/market/brain/assistant.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { geminiSession, withGeminiFallback, resetGeminiCooldown } from "../src/market/catalystChat/chatService.js";
import { runChatGemini } from "../src/market/catalystChat/geminiEngine.js";

const quiet = { warn() {}, info() {}, log() {} };
const OWNER = "u-owner";
async function vault() {
  const v = createVault();
  await v.write(`${BRAIN_ROOT}/60-Tai-lieu/2026/Wyckoff VSA (abc123).md`, `---\ntype: "tai-lieu"\ntitle: "Wyckoff VSA"\nasOf: "2026-12-20"\nevidence: "MÔ TẢ"\n---\n\n# Wyckoff VSA\n\n## Trang 41\n\nPha tích luỹ Wyckoff gồm 5 pha từ A đến E.\n\n## Trang 42\n\nPha C có cú rũ bỏ spring với khối lượng thấp.\n`);
  return v;
}
/** Gemini giả theo kịch bản; step.delay (ms) trước khi trả; ghi lại opts của startChat. */
function fakeGemini(script, seen = { starts: [] }) {
  let i = 0;
  return { seen, primary: "g", models: ["g"], currentModel: () => "g",
    startChat(o) { seen.starts.push(o); return { async sendMessageStream() {
      const step = script[i++] ?? { text: "" };
      if (step.delay) await new Promise((r) => setTimeout(r, step.delay));
      const text = step.text ?? "";
      return { stream: (async function* () { if (text) yield { text: () => text }; })(), response: Promise.resolve({ functionCalls: () => step.calls ?? [] }) };
    } }; } };
}
const SEARCH = { calls: [{ name: "brain_search", args: { query: "Wyckoff pha tích luỹ spring", onlyDocs: true } }] };
function tier(gemini, { config = {}, audits = [] } = {}) {
  return createAssistantTier({ enabled: () => true, owners: () => [OWNER], tools: createAssistantTools({ getVault: () => gemini.v, today: () => "2026-12-21" }),
    config: { ...assistFromEnv({ BRAIN_ASSIST_PROVIDERS: "gemini", BRAIN_GEMINI_PAID: "1" }), ...config }, auditor: { d: (e) => audits.push(e) }, log: quiet,
    hasGemini: () => true, hasClaude: () => false, geminiModel: async () => gemini, todayVn: () => "2026-12-21" });
}

test("T-114: dấu nguồn gộp \"[1, 2]\" / \"[nguồn 2]\" được tách thành [1][2] — không còn bỏ cả câu", async () => {
  assert.equal(normalizeMarks("Có 5 pha [1, 2]. Pha C [nguồn: 2]. Spring [src 1; 2]. Giữ [3]."), "Có 5 pha [1][2]. Pha C [2]. Spring [1][2]. Giữ [3].");
  assert.equal(normalizeMarks("Năm [2026] và [a, b] giữ nguyên."), "Năm [2026] và [a, b] giữ nguyên.");
  const book = createSourceBook();
  book.note({ path: "60-Tai-lieu/2026/A.md", title: "A", heading: "Trang 41", text: "Pha tích luỹ gồm 5 pha." });
  book.note({ path: "60-Tai-lieu/2026/A.md", title: "A", heading: "Trang 42", text: "Pha C có spring." });
  const v = verifyAnswer("Pha tích luỹ gồm 5 pha, pha C có spring [1, 2].", book);
  assert.equal(v.sentences.length, 1); assert.deepEqual(v.sentences[0].refs, [1, 2]); assert.equal(v.dropped.length, 0);

  const g = fakeGemini([SEARCH, { text: "Theo sách Wyckoff VSA, trang 41, pha tích luỹ gồm 5 pha từ A đến E [1, 2]." }]);
  g.v = await vault();
  const r = await tier(g).run({ question: "Theo sách đã tải, pha tích luỹ có mấy pha?", userId: OWNER });
  assert.ok(r, "trước T-114: mọi câu bị bỏ (không nguồn) → null");
  assert.match(r.text, /5 pha/); assert.ok(r.sources.length >= 1);
});

test("T-114: hạn Gemini lấy từ BRAIN_ASSIST_GEMINI_MS; hết hạn thì huỷ tín hiệu và sổ ghi lý do + công cụ đã gọi", async () => {
  assert.equal(assistFromEnv({ BRAIN_ASSIST_GEMINI_MS: "30000" }).geminiMs, 30_000);
  for (const bad of ["4000", "90000", "x"]) assert.equal(assistFromEnv({ BRAIN_ASSIST_GEMINI_MS: bad }).geminiMs, null, bad);
  assert.equal(assistFromEnv({ BRAIN_ASSIST_GEMINI_THINKING: "model" }).thinking, null);
  assert.equal(assistFromEnv({ BRAIN_ASSIST_GEMINI_THINKING: "HIGH" }).thinking, "high");
  const audits = [];
  const g = fakeGemini([SEARCH, { delay: 300, text: "Muộn [1]." }]);
  g.v = await vault();
  const r = await tier(g, { config: { geminiMs: 60 }, audits }).run({ question: "Theo sách đã tải, pha tích luỹ có mấy pha?", userId: OWNER });
  assert.equal(r, null, "trước T-114: hạn cố định 15 giây nên câu muộn 300 ms vẫn được trả lời");
  const a = audits.at(-1);
  assert.equal(a.reason, "gemini-timeout");
  assert.ok(a.trace.tools.some((t) => t.startsWith("brain_search@")), JSON.stringify(a.trace));
  assert.equal(g.seen.starts[0].signal?.aborted, true, "tín hiệu huỷ phải tới được phiên Gemini");
});

test("T-114: geminiSession gắn tín hiệu huỷ vào yêu cầu HTTP (chỉ khi được truyền)", async () => {
  const seen = [];
  const gen = { async generateContentStream(req, opts) { seen.push(opts); return { stream: (async function* () {})(), response: Promise.resolve({}) }; } };
  const ac = new AbortController();
  const drain = async (r) => { for await (const _ of r.stream); await r.response; };
  await drain(await geminiSession(gen, [], ac.signal).sendMessageStream("x"));
  await drain(await geminiSession(gen, []).sendMessageStream("x"));
  assert.equal(seen[0]?.signal, ac.signal);
  assert.equal(seen[1], undefined, "không truyền tín hiệu → gọi y như cũ");
});

test("T-114: abortable — lỗi do ta huỷ không chuyển mô hình, không cho mô hình nghỉ; mặc định giữ hành vi cũ", async () => {
  resetGeminiCooldown();
  const opened = [];
  const open = (name, opts) => { opened.push(name); return { async sendMessageStream() { throw new Error("This operation was aborted"); }, getHistory: async () => opts.history ?? [] }; };
  const ac = new AbortController(); ac.abort();
  const m = withGeminiFallback(["m1", "m2"], open, Date.now, { abortable: true });
  await assert.rejects(m.startChat({ history: [], signal: ac.signal }).sendMessageStream("x"), /aborted/);
  assert.deepEqual(opened, ["m1"], "trước T-114: mở thêm m2 và gửi lại sau khi đã hết hạn");
  const again = withGeminiFallback(["m1", "m2"], open, Date.now, { abortable: true });
  opened.length = 0;
  await assert.rejects(again.startChat({ history: [], signal: ac.signal }).sendMessageStream("x"));
  assert.equal(opened[0], "m1", "m1 không bị cho nghỉ vì lần huỷ của ta");
  resetGeminiCooldown();
  const old = withGeminiFallback(["m1", "m2"], (name, o) => { opened.push(name); return open(name, o); });
  opened.length = 0;
  await assert.rejects(old.startChat({ history: [], signal: ac.signal }).sendMessageStream("x"));
  assert.ok(opened.includes("m2"), "không bật abortable → chuyển mô hình như main");
  resetGeminiCooldown();
});

test("T-114: runChatGemini chuyển tín hiệu vào startChat (cả lượt cuối không công cụ)", async () => {
  const g = fakeGemini([{ calls: [{ name: "x", args: {} }] }, { calls: [{ name: "x", args: {} }] }, { text: "xong" }]);
  const ac = new AbortController();
  await runChatGemini({ messages: [{ role: "user", content: "q" }], system: "s", tools: [{ name: "x", description: "d", input_schema: { type: "object", properties: {} } }],
    execTool: async () => ({ ok: true }), emit: () => {}, model: g, signal: ac.signal, maxRounds: 1 });
  assert.ok(g.seen.starts.length >= 2);
  for (const o of g.seen.starts) assert.equal(o.signal, ac.signal);
});
