// Bản đồ khái niệm (T-131, phương án C PR C2, FEATURE_BRAIN_CONCEPTS): gom thẻ ĐÃ DUYỆT theo khái niệm (cả từ đồng nghĩa của Người học),
// nối sách + trang, khái niệm liên quan, chỗ các sách có thể nói khác nhau; bỏ thẻ chờ duyệt; công cụ concept_lookup chỉ khi riêng tư được phép.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { cardMarkdown, SCHOLAR_STATE_FILE } from "../src/market/brain/scholar.js";
import { buildConceptMap, conceptKey, aliasMap, createConceptMap, conceptToolProvider, CONCEPT_STATE } from "../src/market/brain/concepts.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { selectTools } from "../src/market/brain/assistantSelect.js";

const quiet = { warn() {}, info() {}, log() {} };
const A = { id: "aaaaaaaaaaaaaaaa", title: "Wyckoff VSA" }, B = { id: "bbbbbbbbbbbbbbbb", title: "Trading in the Zone Wyckoff" };
const card = (concept, statement, pages, doc, kind = "dinh-nghia") => ({ concept, kind, statement, pages, conditions: null, doc });
async function put(vault, dir, c, status = "da-duyet") {
  const rel = `${dir}/${c.concept}.md`;
  await vault.write(`${BRAIN_ROOT}/${rel}`, cardMarkdown({ card: c, doc: c.doc, status, createdAt: "2026-12-20T00:00:00Z", approvedAt: status === "da-duyet" ? "2026-12-21T00:00:00Z" : null }));
  return rel;
}

test("conceptKey và từ đồng nghĩa", () => {
  assert.equal(conceptKey("Spring (cú lừa giảm)"), "spring");
  assert.equal(conceptKey("Nến No-Supply"), "nen no supply");
  const m = aliasMap({ docs: { x: { terms: [{ term: "Spring", synonyms: ["Cú lừa", "spring"] }] } } });
  assert.equal(m.get("cu lua"), "spring"); assert.equal(m.has("spring"), false);
});

test("buildConceptMap: gom theo khái niệm và từ đồng nghĩa; liên quan theo trang kề và tên được nhắc; số khác nhau / cách nói khác nhau", () => {
  const cards = [
    { rel: "85-Kien-thuc/Wyckoff VSA/Spring.md", ...card("Spring", "Spring là cú phá đáy vùng tích luỹ trong 3 phiên rồi quay lại, khối lượng thấp", [41], A) },
    { rel: "85-Kien-thuc/Wyckoff VSA/Test.md", ...card("Test", "Test kiểm lại đáy Spring với khối lượng thấp hơn", [42], A) },
    { rel: "85-Kien-thuc/Zone/Cú lừa.md", ...card("Cú lừa", "Cú lừa phá đáy kéo dài tới 5 phiên trước khi quay lại vùng giá", [88], B) },
    { rel: "85-Kien-thuc/Zone/Upthrust.md", ...card("Upthrust", "Upthrust đẩy giá vượt đỉnh rồi rơi lại", [10], B) },
    { rel: "85-Kien-thuc/Wyckoff VSA/Upthrust.md", ...card("Upthrust", "Tâm lý đám đông hưng phấn khiến nhà tạo lập xả hàng ở vùng cao", [77], A) },
  ];
  const { concepts } = buildConceptMap(cards, { aliases: new Map([["cu lua", "spring"]]) });
  const sp = concepts.find((c) => c.key === "spring");
  assert.equal(sp.name, "Spring"); assert.equal(sp.books.length, 2);
  assert.deepEqual(sp.related.map((r) => [r.name, r.why]), [["Test", "cùng chỗ trong sách"]]);
  assert.equal(sp.differences[0].kind, "so"); assert.match(sp.differences[0].why, /3 và 5/);
  const test_ = concepts.find((c) => c.key === "test");
  assert.equal(test_.related[0].why, "được nhắc trong định nghĩa", "Test nhắc Spring");
  const up = concepts.find((c) => c.key === "upthrust");
  assert.equal(up.differences[0].kind, "cach-noi");
});

test("createConceptMap: tắt → không dựng; chỉ thẻ đã duyệt; ghi ghi chú 86-Ban-do-khai-niem; xoá ghi chú cũ; tra theo đồng nghĩa; dựng lần đầu khi tra", async () => {
  let on = false;
  const vault = createVault();
  await put(vault, "85-Kien-thuc/Wyckoff VSA", card("Spring", "Spring phá đáy 3 phiên rồi quay lại", [41], A));
  await put(vault, "85-Kien-thuc/_cho-duyet/Wyckoff VSA", card("Shakeout", "Shakeout rũ bỏ mạnh", [50], A), "cho-duyet");
  await vault.writeJson(SCHOLAR_STATE_FILE, { docs: { a: { terms: [{ term: "Spring", synonyms: ["Cú lừa"] }] } } });
  const M = createConceptMap({ getVault: () => vault, enabled: () => on, log: quiet });
  assert.equal(await M.rebuild(), null);
  on = true;
  const hits = await M.lookup("cú lừa");
  assert.deepEqual(hits.map((c) => c.name), ["Spring"], "lần đầu tra thì dựng; chờ duyệt bị bỏ");
  const md = await vault.read(`${BRAIN_ROOT}/86-Ban-do-khai-niem/Spring.md`);
  assert.match(md, /type: "khai-niem"/); assert.match(md, /Wyckoff VSA, tr\. 41 \(Định nghĩa\): Spring phá đáy 3 phiên/); assert.match(md, /\[\[Spring\|thẻ\]\]/);
  await vault.remove(`${BRAIN_ROOT}/85-Kien-thuc/Wyckoff VSA/Spring.md`);
  await put(vault, "85-Kien-thuc/Wyckoff VSA", card("Upthrust", "Upthrust vượt đỉnh rồi rơi", [60], A));
  const r = await M.rebuild();
  assert.equal(r.concepts, 1);
  assert.equal(await vault.read(`${BRAIN_ROOT}/86-Ban-do-khai-niem/Spring.md`), null, "khái niệm không còn thẻ thì xoá ghi chú");
  assert.equal((await vault.readJson(CONCEPT_STATE)).concepts[0].name, "Upthrust");
  assert.deepEqual(await M.lookup("không có"), []);
});

test("concept_lookup trong bậc D: chỉ khi bật và privateOk; công cụ sẵn có thắng khi trùng tên; bộ chọn giữ khi hỏi về sách", async () => {
  let on = true;
  const vault = createVault();
  await put(vault, "85-Kien-thuc/Wyckoff VSA", card("Spring", "Spring phá đáy 3 phiên rồi quay lại", [41], A));
  const M = createConceptMap({ getVault: () => vault, enabled: () => true, log: quiet });
  const T = createAssistantTools({ getVault: () => vault, extra: [conceptToolProvider(M, { enabled: () => on })] });
  const pub = await T.build({ privateOk: false });
  assert.equal(pub.tools.some((t) => t.name === "concept_lookup"), false, "sách là nguồn riêng");
  const own = await T.build({ privateOk: true });
  assert.equal(own.tools.filter((t) => t.name === "concept_lookup").length, 1);
  assert.match(own.guidelines.at(-1), /không tự kết luận sách nào đúng/);
  const r = await own.exec("concept_lookup", { name: "Spring" });
  assert.equal(r.ok, true); assert.equal(r.data.concepts[0].books[0].title, "Wyckoff VSA"); assert.deepEqual(r.data.concepts[0].books[0].cards[0].pages, [41]);
  on = false;
  assert.equal((await T.build({ privateOk: true })).tools.some((t) => t.name === "concept_lookup"), false);
  const many = Array.from({ length: 30 }, (_, i) => ({ name: `x_${i}`, description: "", input_schema: {} }));
  assert.ok(selectTools("Spring khác Shakeout thế nào theo các sách, trang mấy?", [...many, { name: "concept_lookup", description: "", input_schema: {} }]).picked.includes("concept_lookup"));
});
