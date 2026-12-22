// Hội đồng phương pháp M4 (FEATURE_BRAIN_COUNCIL_AI): một lượt AI giả (không gọi mạng), mọi ý qua bước kiểm,
// bỏ ý không nguồn / số lệch (kể cả số nhỏ, sai dấu) / tự viết câu trích; luôn có ý "Có hại" từ kiểm định; trần ngày; chưa trả phí = không chạy.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { buildCouncil, createCouncilService, renderCouncilText } from "../src/market/brain/council/council.js";
import { reading } from "../src/market/brain/council/methods.js";
import { createDialectic, mandatoryHarm, parseReply, sourcesOf, strictNumbers, userPrompt, verifySide, DIALECTIC_STATE } from "../src/market/brain/council/dialectic.js";

const quiet = { warn() {}, info() {}, log() {} };
const council = () => buildCouncil({ ticker: "HPG", asOf: "2026-12-22", readings: [
  reading("wyckoff", { frame: "W", state: "TICH_LUY", labelVi: "acc-C", invalidation: 24500 }),
  reading("weinstein", { frame: "W", state: "GIAM", labelVi: "Stage 4" }),
], citations: { wyckoff: [{ book: "Phương pháp Wyckoff VSA", page: 2, quote: "Spring là cú rũ bỏ cuối cùng dưới đáy vùng tích luỹ." }] } });

test("sourcesOf / userPrompt: nguồn đánh số gồm dữ liệu, kiểm định, đoạn sách, mâu thuẫn; lời nhắc chứa đủ nguồn", () => {
  const s = sourcesOf(council());
  assert.deepEqual(s.map((x) => [x.n, x.kind, x.method]), [[1, "data", "wyckoff"], [2, "test", "wyckoff"], [3, "book", "wyckoff"], [4, "data", "weinstein"], [5, "test", "weinstein"], [6, "data", null]]);
  assert.deepEqual(s[2].lines, ["Spring là cú rũ bỏ cuối cùng dưới đáy vùng tích luỹ."]);
  const p = userPrompt(council(), s);
  assert.match(p, /\[3\] Phương pháp Wyckoff VSA — Trang 2/);
  assert.match(p, /Mức làm nhận định sai: 24\.500/);
});

test("strictNumbers: số nhỏ không có trong nguồn bị bỏ; sai chiều phần trăm bị bỏ; số đúng giữ", () => {
  const src = { title: "Kiểm định PA-VOL-r1", heading: "2026-11-26", lines: ["Setup mua theo sách kém rổ cổ phiếu 0,81% sau 10 phiên.", "Lợi suất +5,3% sau 20 phiên", "Mức làm nhận định sai: 24.500"] };
  assert.deepEqual(strictNumbers("Kém rổ 0,81% sau 10 phiên.", src), []);
  assert.deepEqual(strictNumbers("Sau 3 phiên giá có thể đổi.", src), ["3"]);
  assert.deepEqual(strictNumbers("Lợi suất giảm 5,3% sau 20 phiên.", src), ["5,3%"]);
  assert.deepEqual(strictNumbers("Tăng 0,81% sau 10 phiên.", src), ["0,81%"]);
  assert.deepEqual(strictNumbers("Sai nếu giảm dưới 24.500.", src), []);
});

test("parseReply / verifySide / mandatoryHarm: giữ ý đúng nguồn, bỏ ý sai, mã tự điền ý Có hại từ kiểm định", () => {
  const s = sourcesOf(council());
  const p = parseReply(JSON.stringify({ loi: [{ y: "Wyckoff mô tả tích luỹ pha C ở khung tuần.", nguon: 1 }, { y: "Sách viết \"Spring là cú rũ bỏ cuối cùng dưới đáy\" nên chắc tăng.", nguon: 3 },
    { y: "Mức sai của Wyckoff là 25.000.", nguon: 1 }, { y: "Không có nguồn.", nguon: 99 }], hai: [{ y: "Weinstein mô tả giai đoạn 4 ở cùng khung.", nguon: 4 }] }));
  assert.equal(p.loi.length, 4);
  const loi = verifySide(p.loi, s);
  assert.deepEqual(loi.kept.map((x) => x.src), [1]);
  assert.deepEqual(loi.dropped.map((x) => x.why).sort(), ["không nguồn", "số lệch: 25.000", "tự viết câu trích"].sort());
  const hai = verifySide(p.hai, s);
  const must = mandatoryHarm(s, hai.kept);
  assert.equal(must.src, 2); assert.equal(must.byCode, true); assert.match(must.text, /^WY-r1: không đạt\./);
  assert.equal(mandatoryHarm(s, [{ src: 5, text: "x" }]), null);
  assert.deepEqual(parseReply("không phải JSON"), { loi: [], hai: [] });
});

test("createDialectic: chưa trả phí hoặc tắt → null; một lượt / bảng; trần ngày; ghi token; lỗi AI → null", async () => {
  const vault = createVault();
  let paid = false, calls = 0, fail = false;
  const generate = async ({ systemPrompt, user }) => {
    calls++;
    assert.match(systemPrompt, /Không chép câu sách trong ngoặc kép/);
    assert.match(user, /NGUỒN:/);
    if (fail) throw new Error("503");
    return { json: { loi: [{ y: "Wyckoff mô tả tích luỹ ở khung tuần.", nguon: 1 }], hai: [] }, model: "gemini-test", usage: { promptTokenCount: 5000, candidatesTokenCount: 300, thoughtsTokenCount: 200 } };
  };
  const d = createDialectic({ enabled: () => true, paid: () => paid, generate, getVault: () => vault, now: () => Date.UTC(2026, 11, 22, 9), log: quiet, limits: { daily: 2 } });
  assert.equal(await d.run(council()), null); assert.equal(calls, 0);
  paid = true;
  const r = await d.run(council());
  assert.equal(calls, 1);
  assert.deepEqual(r.loi, [{ text: "Wyckoff mô tả tích luỹ ở khung tuần.", src: 1 }]);
  assert.equal(r.hai.length, 1); assert.equal(r.hai[0].byCode, true);
  assert.equal(r.model, "gemini-test");
  fail = true;
  assert.equal(await d.run(council()), null);
  assert.equal(await d.run(council()), null); assert.equal(calls, 2); // trần 2 lượt / ngày
  const u = await d.usage();
  assert.deepEqual([u.used, u.limit, u.tokensIn, u.tokensOut], [2, 2, 5000, 500]);
  assert.ok(await vault.readJson(DIALECTIC_STATE, null));
  assert.equal(await createDialectic({ enabled: () => false, paid: () => true, generate, getVault: () => vault }).run(council()), null);
});

test("Nối vào Hội đồng: lookup({ ai }) thêm phần biện chứng và chữ Có lợi / Có hại; không có ai thì không gọi AI", async () => {
  const vault = createVault();
  let calls = 0;
  const dialectic = createDialectic({ enabled: () => true, paid: () => true, getVault: () => vault, log: quiet,
    generate: async () => { calls++; return { json: { loi: [], hai: [{ y: "Weinstein mô tả giai đoạn 4.", nguon: 3 }] } }; } });
  const svc = createCouncilService({ enabled: () => true, getVault: () => vault, log: quiet, dialectic,
    sources: { cycle3d: async () => ({ views: { W: [{ school: "wyckoff", nativeLabel: "acc-C", state: "TICH_LUY", barDate: "2026-12-15" }, { school: "weinstein", nativeLabel: "Stage 4", state: "GIAM", barDate: "2026-12-15" }] } }) } });
  const plain = await svc.lookup("HPG");
  assert.equal(plain.dialectic, undefined); assert.equal(calls, 0);
  const c = await svc.lookup("HPG", { ai: true });
  assert.equal(calls, 1);
  const text = renderCouncilText(c);
  assert.match(text, /Có lợi:\n- Không có ý nào qua được bước kiểm\.\nCó hại:\n- Weinstein mô tả giai đoạn 4\. \(Weinstein \(khung tuần\), phiên 2026-12-15\)\n- .*mã điền\)/);
  assert.equal(svc.status().ai, true);
});
