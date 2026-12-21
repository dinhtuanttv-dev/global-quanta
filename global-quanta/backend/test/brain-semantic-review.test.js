// T-115 — sửa các phát hiện của rà soát sau khi gộp #696 (tìm theo nghĩa). Mỗi bài trượt trên mã của #696. Không gọi mạng.
import test from "node:test";
import assert from "node:assert/strict";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { createVault } from "../src/market/brain/vault.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { createSemanticIndex, createLocalEmbedder, semanticFromEnv, SEMANTIC } from "../src/market/brain/semantic.js";

const quiet = { warn() {}, info() {}, log() {} };
const harvest = (asOf, text) => `---\ntype: "thu-hoach"\nasOf: "${asOf}"\nevidence: "MÔ TẢ"\n---\n\n# Thu hoạch ${asOf}\n\n## Trả lời\n- ${text}\n`;
async function vault() {
  const v = createVault();
  await v.write(`${BRAIN_ROOT}/80-Thu-hoach/2026-11-12.md`, harvest("2026-11-12", "Dòng tiền lớn gom hàng trong biên độ hẹp, vùng tích luỹ."));
  await v.write(`${BRAIN_ROOT}/80-Thu-hoach/2026-12-01.md`, harvest("2026-12-01", "Dòng tiền lớn gom hàng trong biên độ hẹp, tích luỹ kéo dài."));
  return v;
}
const counting = (calls = []) => ({ ...createLocalEmbedder({ dims: 128 }), id: "t-128", calls, async embed(texts, o) { calls.push(o?.task ?? null); return createLocalEmbedder({ dims: 128 }).embed(texts, o); } });

test("T-115: câu hỏi nêu ngày → kết quả theo nghĩa cũng chỉ lấy ghi chú đúng ngày (R38); câu hỏi có mã → không gộp vector", async () => {
  const v = await vault();
  const semantic = createSemanticIndex({ getVault: () => v, embedder: counting(), enabled: () => true, log: quiet });
  await semantic.sync();
  const kit = await createAssistantTools({ getVault: () => v, semantic, today: () => "2026-12-21" }).build({ privateOk: true });
  const hits = (await kit.exec("brain_search", { query: "ngày 12/11 gom hang bien do hep" })).data.hits;
  assert.ok(hits.length, "phải có kết quả");
  assert.ok(hits.every((h) => h.path !== "80-Thu-hoach/2026-12-01.md"), `trước T-115: thu hoạch ngày khác lọt vào qua tìm theo nghĩa: ${hits.map((h) => h.path)}`);
  const withTicker = (await kit.exec("brain_search", { query: "gom hang bien do hep", ticker: "VPL" })).data.hits;
  assert.ok(withTicker.every((h) => !("match" in h)), "trước T-115: kết quả vector gộp vào câu có mã");
});

test("T-115: nhúng câu hỏi tính vào hạn mức ngày; hạn mức lưu ra tệp nên khởi động lại không đặt lại", async () => {
  const v = await vault();
  const calls = [];
  const idx = createSemanticIndex({ getVault: () => v, embedder: counting(calls), enabled: () => true, log: quiet, dailyLimit: 3 });
  assert.equal((await idx.sync()).embedded, 2);
  assert.ok((await idx.search("gom hang tich luy")).length);
  const before = calls.length;
  assert.deepEqual(await idx.search("cau hoi khac hoan toan"), [], "hết hạn mức → không nhúng thêm");
  assert.equal(calls.length, before, "trước T-115: câu hỏi vẫn gọi nhúng dù đã hết hạn mức");
  const again = createSemanticIndex({ getVault: () => v, embedder: counting(), enabled: () => true, log: quiet, dailyLimit: 3 });
  await again.sync();
  assert.equal(again.status().today, 3, "trước T-115: khởi động lại → đếm từ 0");
});

test("T-115: lượt tìm không chờ đồng bộ chậm quá waitMs (đồng bộ chạy nền, xong thì có kết quả)", async () => {
  const v = await vault();
  let release;
  const gate = new Promise((r) => { release = r; });
  const slow = { ...createLocalEmbedder({ dims: 128 }), id: "slow", async embed(texts, o) { if (o?.task === "RETRIEVAL_DOCUMENT") await gate; return createLocalEmbedder({ dims: 128 }).embed(texts, o); } };
  const idx = createSemanticIndex({ getVault: () => v, embedder: slow, enabled: () => true, log: quiet, rules: { ...SEMANTIC, waitMs: 30 } });
  const t0 = Date.now();
  const first = await Promise.race([idx.search("dong tien lon gom hang trong bien do hep"), new Promise((r) => setTimeout(() => r("chặn"), 1000))]);
  assert.notEqual(first, "chặn", "trước T-115: lượt tìm chờ đến khi nhúng xong");
  assert.deepEqual(first, []); assert.ok(Date.now() - t0 < 900);
  release();
  await new Promise((r) => setTimeout(r, 200));
  assert.ok((await idx.search("dong tien lon gom hang trong bien do hep")).length, "đồng bộ nền xong → có kết quả");
});

test("T-115: một mảnh ghi lỗi không chặn mốc đồng bộ; Gemini dưới 128 chiều → mặc định 768", async () => {
  const v = await vault();
  const write = v.writeJson.bind(v);
  let failOnce = true;
  v.writeJson = async (p, d) => { if (failOnce && /_state\/semantic\/\d+\.json$/.test(p)) { failOnce = false; throw new Error("vượt trần"); } return write(p, d); };
  const idx = createSemanticIndex({ getVault: () => v, embedder: counting(), enabled: () => true, log: quiet });
  const r = await idx.sync();
  assert.equal(r.ok, false); assert.match(r.error, /mảnh/);
  assert.ok(idx.status().lastSync, "trước T-115: lỗi ghi ném ra, không đặt lastSync");
  assert.equal(semanticFromEnv({ BRAIN_EMBED_PROVIDER: "gemini", BRAIN_GEMINI_PAID: "1", BRAIN_EMBED_DIMS: "64" }).dims, 768);
  assert.equal(semanticFromEnv({ BRAIN_EMBED_PROVIDER: "local", BRAIN_EMBED_DIMS: "64" }).dims, 64);
});
