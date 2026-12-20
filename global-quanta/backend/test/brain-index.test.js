// Bộ não Obsidian T-077 (FEATURE_BRAIN_INDEX): Thủ thư cập nhật chỉ mục theo từng ghi chú đổi — kết quả phải y như dựng lại toàn bộ.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { fullPath } from "../src/market/brain/notes.js";
import { createLibrarian } from "../src/market/brain/librarian.js";

const T = ["VPL", "HPG", "FPT", "MWG", "VCB", "SSI", "DGC", "GMD", "PNJ", "REE"];
const days = Array.from({ length: 20 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);
const sessionMd = (d, i) => `---\ntype: "phien"\ndate: "${d}"\nasOf: "${d}"\n---\n\n# Phiên ${d}\n\nTóm tắt phiên.\n\n## Thị trường\n- VN-Index ${1200 + i} điểm, độ rộng ${40 + i} mã tăng, thanh khoản giảm.\n\n## Danh mục Elite HL (THĂM DÒ)\n- ${T.slice(0, 1 + (i % 5)).map((t) => `[[${t}]]`).join(", ")} trong danh mục, lãi suất liên ngân hàng tăng.\n`;
const tickerMd = (t, i, extra = "") => `---\ntype: "ma"\nticker: "${t}"\nasOf: "2026-12-20"\n---\n\n# ${t}\n\nNgành ngân hàng.\n\n## Phiên gần nhất 20/12/2026 (THĂM DÒ)\n- Giá ${10_000 + i * 100}, vùng mua, cảnh báo thanh khoản thấp.${extra}\n\n## Lịch sử (chỉ thêm)\n| Phiên | Vai trò |\n|---|---|\n| [[Phiên 2026-12-19]] | Elite HL hạng ${i + 1} |\n`;

async function seed() {
  const vault = createVault();
  for (const [i, d] of days.entries()) await vault.write(fullPath(`00-Phien/Phiên ${d}.md`), sessionMd(d, i));
  for (const [i, t] of T.entries()) await vault.write(fullPath(`10-Ma/${t}.md`), tickerMd(t, i));
  await vault.write(fullPath("70-Hoi-dap/Hỏi đáp 2026-12-20.md"), "---\nevidence: \"HỎI ĐÁP\"\n---\n# Hỏi đáp\n\n## 09:00\n- Hỏi: VPL thanh khoản?\n");
  return vault;
}
const Q = [["VPL thanh khoản", { tickers: ["VPL"] }], ["lãi suất liên ngân hàng", {}], ["thị trường 05/12", {}], ["vùng mua cảnh báo", {}]];
const run = async (lib) => Promise.all(Q.map(async ([q, o]) => (await lib.search(q, { today: "2026-12-20", ...o })).hits.map((h) => `${h.path}#${h.heading}:${h.score.toFixed(9)}`)));

test("Tắt công tắc: chỉ mục dựng toàn bộ như main, stats không thêm khoá", async () => {
  const vault = await seed();
  const lib = createLibrarian({ getVault: () => vault });
  await lib.search("VPL", { tickers: ["VPL"], today: "2026-12-20" });
  assert.deepEqual(Object.keys(await lib.stats()).sort(), ["builtAt", "latestSession", "passages", "terms"]);
});

test("Bật: kết quả tìm y như dựng toàn bộ; sau một lần ghi chỉ đọc lại đúng ghi chú đó; Hỏi đáp không vào chỉ mục", async () => {
  const vault = await seed();
  let reads = 0;
  const counting = { ...vault, read: async (rel) => { reads++; return vault.read(rel); } };
  const full = createLibrarian({ getVault: () => vault });
  const inc = createLibrarian({ getVault: () => counting, incremental: () => true });
  assert.deepEqual(await run(inc), await run(full));
  const first = reads;
  assert.equal(first, days.length + T.length); // 70-Hoi-dap không được đọc

  await vault.write(fullPath("10-Ma/HPG.md"), tickerMd("HPG", 1, " Lãi suất liên ngân hàng đè nặng."));
  reads = 0;
  const after = await run(inc);
  assert.equal(reads, 1);
  assert.deepEqual(after, await run(createLibrarian({ getVault: () => vault })));
  assert.ok(after[1].some((h) => h.startsWith("10-Ma/HPG.md")));

  reads = 0; await run(inc); assert.equal(reads, 0); // không đổi → không đọc lại
  const st = await inc.stats();
  assert.equal(st.mode, "incremental"); assert.equal(st.notes, days.length + T.length); assert.equal(st.reads, days.length + T.length + 1);
  assert.equal(st.passages, (await full.stats()).passages);
});

test("Bật: đếm câu tìm trả 0 đoạn / ít hơn k đoạn (căn cứ quyết có cần tìm theo nghĩa)", async () => {
  const vault = await seed();
  const lib = createLibrarian({ getVault: () => vault, incremental: () => true });
  await lib.search("xyzw không có trong kho", { today: "2026-12-20" });
  await lib.search("VPL thanh khoản", { tickers: ["VPL"], today: "2026-12-20", k: 50 });
  const u = (await lib.stats()).usage;
  assert.equal(u.searches, 2); assert.equal(u.empty, 1); assert.equal(u.belowK, 1);
});

test("Bật giữa chừng rồi tắt: hai chế độ dùng chung một Thủ thư không lẫn chỉ mục", async () => {
  const vault = await seed();
  let on = false;
  const lib = createLibrarian({ getVault: () => vault, incremental: () => on });
  const a = await run(lib); on = true;
  const b = await run(lib); on = false;
  await vault.write(fullPath("10-Ma/FPT.md"), tickerMd("FPT", 2, " Lãi suất liên ngân hàng."));
  const c = await run(lib); on = true;
  const d = await run(lib);
  assert.deepEqual(a, b); assert.deepEqual(c, d);
});
