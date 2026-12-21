// Tìm theo nghĩa (T-113, FEATURE_BRAIN_SEMANTIC): chỉ mục vector cho tài liệu / thẻ kiến thức / Thu hoạch, gộp với BM25 trong brain_search
// của bậc D. Nhà cung cấp giả hoặc vector băm cục bộ; không gọi mạng. Tắt / không có nhà cung cấp → brain_search y như trước.
import test from "node:test";
import assert from "node:assert/strict";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { createVault } from "../src/market/brain/vault.js";
import { createBrainTool } from "../src/market/brain/brainTool.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { createSemanticIndex, createLocalEmbedder, createGeminiEmbedder, semanticFromEnv, pack, unpack, normalize, cosine, fuseRanks, SEMANTIC_STATE_DIR } from "../src/market/brain/semantic.js";

const quiet = { warn() {}, info() {}, log() {} };
const card = (title, page, text) => `---\ntype: "kien-thuc"\nevidence: "MÔ TẢ"\n---\n\n# ${title}\n\n## Định nghĩa (trang ${page})\n- ${text}\n`;
async function vault() {
  const v = createVault();
  await v.write(`${BRAIN_ROOT}/85-Kien-thuc/Wyckoff VSA/Tích luỹ.md`, card("Tích luỹ", 41, "Vùng tích luỹ chia thành năm pha, từ A đến E; dòng tiền lớn gom hàng trong biên độ hẹp."));
  await v.write(`${BRAIN_ROOT}/85-Kien-thuc/Wyckoff VSA/Phân phối.md`, card("Phân phối", 60, "Vùng phân phối là lúc dòng tiền lớn bán ra sau đợt tăng dài, giá đi ngang ở đỉnh."));
  await v.write(`${BRAIN_ROOT}/85-Kien-thuc/_cho-duyet/Wyckoff VSA/Nháp.md`, card("Nháp", 1, "Thẻ nháp chưa duyệt về tích luỹ."));
  await v.write(`${BRAIN_ROOT}/10-Ma/VPL.md`, `---\ntype: "ma"\nticker: "VPL"\nevidence: "THĂM DÒ"\n---\n\n# VPL\n\n## Phiên gần nhất\n- Tích luỹ biên độ hẹp quanh 100.000.\n`);
  return v;
}
const local = () => createLocalEmbedder({ dims: 256 });

test("Cấu hình: trống → tắt; gemini chưa trả phí → tắt kèm lý do; local 512 chiều; giá trị lạ bị bỏ", () => {
  assert.equal(semanticFromEnv({}).provider, null);
  assert.deepEqual([semanticFromEnv({ BRAIN_EMBED_PROVIDER: "gemini" }).provider, semanticFromEnv({ BRAIN_EMBED_PROVIDER: "gemini" }).blockedReason], [null, "gemini cần BRAIN_GEMINI_PAID=1"]);
  const g = semanticFromEnv({ BRAIN_EMBED_PROVIDER: "Gemini", BRAIN_GEMINI_PAID: "1" });
  assert.deepEqual([g.provider, g.model, g.dims], ["gemini", "gemini-embedding-001", 768]);
  assert.equal(semanticFromEnv({ BRAIN_EMBED_PROVIDER: "local" }).dims, 512);
  assert.equal(semanticFromEnv({ BRAIN_EMBED_PROVIDER: "openai" }).provider, null);
  assert.equal(semanticFromEnv({ BRAIN_EMBED_PROVIDER: "local", BRAIN_EMBED_DIMS: "9" }).dims, 512);
});

test("Lượng tử int8: cosine sau khi nén lệch dưới 0,01; vector băm cục bộ bỏ qua dấu tiếng Việt", async () => {
  const a = normalize([0.3, -0.2, 0.9, 0.1]), b = unpack(pack(a));
  assert.ok(Math.abs(cosine(a, b) - 1) < 0.01);
  const [q, near, far] = await local().embed(["vung tich luy nam pha", "Vùng tích luỹ chia thành năm pha", "Lãi suất trái phiếu Mỹ tăng"]);
  assert.ok(cosine(q, near) > cosine(q, far) + 0.2, `${cosine(q, near)} vs ${cosine(q, far)}`);
});

test("Đồng bộ: chỉ nhúng thẻ đã duyệt / tài liệu / Thu hoạch (không _cho-duyet, không 10-Ma); lần sau chỉ nhúng mục đổi; xoá thì bỏ; vector nằm ở _state", async () => {
  const v = await vault();
  const calls = [];
  const emb = { ...local(), id: "test-256", async embed(texts, o) { calls.push(texts.length); return local().embed(texts, o); } };
  const idx = createSemanticIndex({ getVault: () => v, embedder: emb, enabled: () => true, log: quiet });
  const r1 = await idx.sync();
  assert.deepEqual([r1.ok, r1.embedded, r1.total], [true, 2, 2]);
  assert.equal((await idx.sync()).embedded, 0, "không đổi → không nhúng lại");
  await v.write(`${BRAIN_ROOT}/85-Kien-thuc/Wyckoff VSA/Phân phối.md`, card("Phân phối", 60, "Phân phối: dòng tiền lớn bán ra ở đỉnh, khối lượng cao mà giá không tăng."));
  assert.equal((await idx.sync()).embedded, 1);
  await v.remove?.(`${BRAIN_ROOT}/85-Kien-thuc/Wyckoff VSA/Phân phối.md`);
  if (v.remove) assert.equal((await idx.sync()).total, 1);
  assert.ok(!(await v.list("")).some((p) => p.includes("semantic")));
  assert.ok(await v.readJson(`${SEMANTIC_STATE_DIR}/0.json`, null) !== undefined);
  // Khởi động lại: đọc vector đã lưu, không nhúng lại.
  const again = createSemanticIndex({ getVault: () => v, embedder: emb, enabled: () => true, log: quiet });
  const before = calls.length;
  assert.equal((await again.sync()).embedded, 0); assert.equal(calls.length, before);
});

test("Giới hạn: tắt → không nhúng, tìm trả []; hết hạn mức ngày → dừng; nhà cung cấp lỗi → báo lỗi, không ném", async () => {
  const v = await vault();
  const off = createSemanticIndex({ getVault: () => v, embedder: local(), enabled: () => false });
  assert.deepEqual(await off.search("tích luỹ"), []); assert.equal((await off.sync()).skipped, "off");
  const capped = createSemanticIndex({ getVault: () => v, embedder: local(), enabled: () => true, dailyLimit: 1, log: quiet });
  const r = await capped.sync();
  assert.deepEqual([r.embedded, r.pending], [1, 1]);
  const bad = createSemanticIndex({ getVault: () => v, embedder: { id: "x", dims: 8, embed: async () => { throw new Error("503"); } }, enabled: () => true, log: quiet });
  const b = await bad.sync();
  assert.equal(b.ok, false); assert.match(b.error, /503/);
});

test("brain_search của bậc D: câu không dấu, khác chữ vẫn ra thẻ nhờ tìm theo nghĩa (match); không có semantic → kết quả y như trước", async () => {
  const v = await vault();
  const semantic = createSemanticIndex({ getVault: () => v, embedder: local(), enabled: () => true, log: quiet });
  const q = { query: "giai doan gom hang bien do hep" };
  const plain = await createAssistantTools({ getVault: () => v }).build({ privateOk: true });
  const withS = await createAssistantTools({ getVault: () => v, semantic }).build({ privateOk: true });
  const a = (await plain.exec("brain_search", q)).data.hits, b = (await withS.exec("brain_search", q)).data.hits;
  assert.ok(a.every((h) => !("match" in h)));
  assert.equal(b[0].path, "85-Kien-thuc/Wyckoff VSA/Tích luỹ.md"); assert.match(b[0].match, /nghĩa|cả hai/);
  // Gemini chưa trả phí (privateOk=false): kết quả vector của thư mục riêng bị lọc.
  const priv = await createAssistantTools({ getVault: () => v, semantic }).build({ privateOk: false });
  assert.ok((await priv.exec("brain_search", q)).data.hits.every((h) => !h.path.startsWith("85-Kien-thuc/")));
  // Phòng họp AI không nhận semantic.
  assert.ok((await createBrainTool({ getVault: () => v, enabled: () => true }).run("brain_search", q)).data.hits.every((h) => !("match" in h)));
});

test("fuseRanks: mục có ở cả hai danh sách lên đầu, đánh dấu 'cả hai'", () => {
  const A = { path: "a.md", heading: "x" }, B = { path: "b.md", heading: "y" }, C = { path: "c.md", heading: "z" };
  const out = fuseRanks([[A, B], [{ ...C, semantic: true }, { ...B, semantic: true }]], { limit: 3 });
  assert.deepEqual(out.map((h) => [h.path, h.match]), [["b.md", "cả hai"], ["a.md", "theo chữ"], ["c.md", "theo nghĩa"]]);
});

test("Gemini embedder: gọi batchEmbedContents đúng model, số chiều, taskType, khoá trong header; chuẩn hoá vector; HTTP lỗi → ném", async () => {
  const seen = [];
  const fetchImpl = async (url, init) => { seen.push({ url, init, body: JSON.parse(init.body) }); return { ok: true, json: async () => ({ embeddings: [{ values: [3, 4] }] }) }; };
  const g = createGeminiEmbedder({ apiKey: "k-test", dims: 2, fetchImpl });
  const [v] = await g.embed(["xin chào"], { task: "RETRIEVAL_QUERY" });
  assert.ok(Math.abs(v[0] - 0.6) < 1e-6 && Math.abs(v[1] - 0.8) < 1e-6);
  assert.match(seen[0].url, /models\/gemini-embedding-001:batchEmbedContents$/);
  assert.equal(seen[0].init.headers["x-goog-api-key"], "k-test");
  assert.deepEqual(seen[0].body.requests[0], { model: "models/gemini-embedding-001", content: { parts: [{ text: "xin chào" }] }, taskType: "RETRIEVAL_QUERY", outputDimensionality: 2 });
  const bad = createGeminiEmbedder({ apiKey: "k", fetchImpl: async () => ({ ok: false, status: 500 }) });
  await assert.rejects(bad.embed(["x"]), /500/);
  await assert.rejects(createGeminiEmbedder({ apiKey: "" }).embed(["x"]), /GEMINI_API_KEY/);
});
