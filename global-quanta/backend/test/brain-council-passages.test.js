// Hội đồng phương pháp M2: trích nguyên văn từ chữ gốc của trang sách (60-Tai-lieu), gắn sách với phương pháp, không trích sai sách.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { buildDocNotes } from "../src/market/brain/docs/docNotes.js";
import { bookMatches, createPassageIndex, pagesOfNote, quoteOnPage, searchPages, sentenceWith } from "../src/market/brain/council/passages.js";

const quiet = { warn() {}, info() {}, log() {} };
const PAGES_WY = [
  "Lời nói đầu của tác giả.",
  "Giai đoạn tích luỹ là lúc dòng tiền lớn gom hàng trong một vùng giá đi ngang.\nSự kiện Spring là cú rũ bỏ cuối cùng dưới đáy vùng tích luỹ, thường đi kèm khối lượng thấp.",
  "Phân phối là giai đoạn ngược lại: tay to bán ra cho đám đông.",
];
const PAGES_BUFFETT = ["Spring trong đời đầu tư: mùa xuân của cổ phiếu giá trị là khi thị trường tích luỹ sợ hãi."];

function docNotes(title, pages, id) {
  return buildDocNotes({ id, title, fileName: `${title}.pdf`, kind: "pdf", uploadedAt: "2026-12-22T08:00:00.000Z", bytes: 1000, sha256: "x", storage: "volume" },
    { kind: "pdf", sections: pages.map((text, i) => ({ heading: `Trang ${i + 1}`, text })), stats: { pages: pages.length }, needsOcr: false, warnings: [] });
}

test("pagesOfNote: đọc đúng số trang từ thẻ 60-Tai-lieu thật (buildDocNotes), gộp mục tiếp, bỏ trang trống", () => {
  const [n] = docNotes("Phương pháp Wyckoff VSA", PAGES_WY, "abcdef123");
  const ps = pagesOfNote(n.rel, n.text);
  assert.deepEqual(ps.map((p) => p.page), [1, 2, 3]);
  assert.equal(ps[1].title, "Phương pháp Wyckoff VSA");
  const merged = pagesOfNote("x.md", "---\ntitle: \"Sách\"\n---\n\n# Sách\n\n## Trang 7\n\nphần một\n\n## Trang 7 (tiếp 2)\n\nphần hai\n\n## Trang 8\n\n(Trang không có chữ.)\n\n## Sheet A\n\nbảng");
  assert.deepEqual(merged.map((p) => [p.page, p.text]), [[7, "phần một\nphần hai"]]);
});

test("bookMatches: theo tên sách đã bỏ dấu; sách Buffett không thuộc Wyckoff", () => {
  assert.equal(bookMatches("wyckoff", "Phương pháp WYCKOFF VSA"), true);
  assert.equal(bookMatches("wyckoff", "Giao dịch dưới sự ẩn nấp của đồng tiền thông minh"), true);
  assert.equal(bookMatches("wyckoff", "Phương pháp đầu tư Warren Buffett"), false);
  assert.equal(bookMatches("khong-co", "Wyckoff"), false);
});

test("sentenceWith / quoteOnPage: câu trích là đoạn liền nguyên văn; câu quá dài cắt theo từ, vẫn nằm trong trang", () => {
  const text = PAGES_WY[1];
  const s = sentenceWith(text, "spring");
  assert.equal(s, "Sự kiện Spring là cú rũ bỏ cuối cùng dưới đáy vùng tích luỹ, thường đi kèm khối lượng thấp.");
  assert.equal(quoteOnPage({ text }, s), true);
  assert.equal(quoteOnPage({ text }, "Spring là tín hiệu mua chắc chắn."), false);
  const long = `${"chữ ".repeat(200)}spring ${"đuôi ".repeat(200)}`;
  const cut = sentenceWith(long, "spring");
  assert.ok(cut.length <= 320 && cut.includes("spring"));
  assert.equal(quoteOnPage({ text: long }, cut), true);
  assert.equal(sentenceWith("ngắn spring", "spring"), null);
});

test("searchPages: chỉ sách của đúng phương pháp, trang khớp nhiều từ khoá đứng trước, mỗi sách một đoạn, trang và chữ do mã lấy", () => {
  const pages = [
    ...docNotes("Phương pháp Wyckoff VSA", PAGES_WY, "aaaaaa1").flatMap((n) => pagesOfNote(n.rel, n.text)),
    ...docNotes("Phong cách Warren Buffett", PAGES_BUFFETT, "bbbbbb2").flatMap((n) => pagesOfNote(n.rel, n.text)),
  ];
  const hits = searchPages(pages, "wyckoff", ["tích luỹ", "spring"]);
  assert.equal(hits.length, 1);
  assert.deepEqual([hits[0].book, hits[0].page], ["Phương pháp Wyckoff VSA", 2]);
  assert.ok(hits[0].quote.startsWith("Giai đoạn tích luỹ"));
  assert.ok(quoteOnPage(pages.find((p) => p.title === hits[0].book && p.page === hits[0].page), hits[0].quote));
  assert.deepEqual(searchPages(pages, "elliott", ["sóng"]), []);
  assert.deepEqual(searchPages(pages, "wyckoff", []), []);
});

test("createPassageIndex: đọc kho, đệm theo thời gian, liệt kê sách và phương pháp khớp", async () => {
  const vault = createVault();
  for (const n of docNotes("Phương pháp Wyckoff VSA", PAGES_WY, "cccccc3")) await vault.write(n.rel, n.text);
  await vault.write(`${BRAIN_ROOT}/10-Ma/HPG.md`, "# HPG\n\n## Trang 1\n\nkhông phải sách");
  let t = 0;
  const idx = createPassageIndex({ getVault: () => vault, now: () => t, log: quiet });
  assert.equal((await idx.pages()).length, 3);
  const [hit] = await idx.search("wyckoff", ["spring"]);
  assert.equal(hit.page, 2);
  assert.deepEqual(await idx.books(), [{ title: "Phương pháp Wyckoff VSA", pages: 3, ocr: false, methods: ["wyckoff"] }]);
  for (const n of docNotes("Sóng Elliott", ["Sóng 3 thường là sóng dài nhất trong năm sóng đẩy của Elliott."], "dddddd4")) await vault.write(n.rel, n.text);
  assert.equal((await idx.search("elliott", ["sóng 3"])).length, 0); // còn trong đệm
  t += 11 * 60_000;
  assert.equal((await idx.search("elliott", ["sóng 3"]))[0].page, 1);
});
