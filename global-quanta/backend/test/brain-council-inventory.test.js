// Hội đồng phương pháp M0: kiểm kê kho sách chỉ đọc (sách, trang, đọc từ ảnh, phương pháp khớp, thẻ nháp / đã duyệt).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createVault } from "../src/market/brain/vault.js";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { buildDocNotes } from "../src/market/brain/docs/docNotes.js";
import { inventoryMarkdown, inventoryOf } from "../src/market/brain/council/inventory.js";

const quiet = { warn() {}, info() {}, log() {} };
const note = (title, pages, id, needsOcr = false) => buildDocNotes({ id, title, fileName: `${title}.pdf`, kind: "pdf", uploadedAt: "2026-12-22T08:00:00.000Z", bytes: 10, sha256: "s", storage: "volume" },
  { kind: "pdf", sections: pages.map((text, i) => ({ heading: `Trang ${i + 1}`, text })), stats: { pages: pages.length }, needsOcr, warnings: [] });

async function seed(vault) {
  for (const n of note("Phương pháp Wyckoff VSA", ["Trang một có chữ.", "Spring là cú rũ bỏ cuối cùng."], "aaaaaa1")) await vault.write(n.rel, n.text);
  for (const n of note("Sóng Elliott", ["Sóng 3 dài nhất."], "bbbbbb2", true)) await vault.write(n.rel, n.text);
  for (const n of note("Nhà đầu tư thông minh", ["Biên an toàn."], "cccccc3")) await vault.write(n.rel, n.text);
  await vault.write(`${BRAIN_ROOT}/85-Kien-thuc/_cho-duyet/Phương pháp Wyckoff VSA/Spring.md`, "# Spring");
  await vault.write(`${BRAIN_ROOT}/85-Kien-thuc/_cho-duyet/Phương pháp Wyckoff VSA/Upthrust.md`, "# Upthrust");
  await vault.write(`${BRAIN_ROOT}/85-Kien-thuc/Phương pháp Wyckoff VSA/Tích luỹ.md`, "# Tích luỹ");
}

test("inventoryOf: đếm sách, trang, sách đọc từ ảnh, thẻ theo sách và phương pháp; sách ngoài sổ phương pháp được liệt kê riêng", async () => {
  const vault = createVault();
  await seed(vault);
  const inv = await inventoryOf({ vault, now: () => Date.UTC(2026, 11, 22), log: quiet });
  assert.deepEqual(inv.totals, { books: 3, pages: 4, ocrBooks: 1, draftCards: 2, approvedCards: 1, scholarDocs: null });
  const wy = inv.books.find((b) => b.title === "Phương pháp Wyckoff VSA");
  assert.deepEqual([wy.pages, wy.methods, wy.draftCards, wy.approvedCards], [2, ["wyckoff"], 2, 1]);
  assert.deepEqual(inv.unmatchedBooks, ["Nhà đầu tư thông minh"]);
  const m = Object.fromEntries(inv.methods.map((x) => [x.id, x]));
  assert.deepEqual([m.wyckoff.books, m.wyckoff.approvedCards, m.elliott.books, m["price-action"].books], [1, 1, 1, 0]);
  const md = inventoryMarkdown(inv);
  assert.match(md, /3 sách, 4 trang có chữ, 1 sách đọc từ ảnh/);
  assert.match(md, /\| Wyckoff \| A \| 1 \| 2 \| 1 \| fail \|/);
});

test("Kịch bản council-inventory.mjs: đọc thư mục kho thật trên đĩa, không ghi gì", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "council-inv-"));
  const disk = createVault({ dir });
  await seed(disk);
  const before = (await fs.readdir(dir, { recursive: true })).sort();
  const script = fileURLToPath(new URL("../scripts/council-inventory.mjs", import.meta.url));
  const r = spawnSync(process.execPath, [script, "--dir", dir, "--json"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const inv = JSON.parse(r.stdout);
  assert.equal(inv.totals.books, 3);
  assert.deepEqual((await fs.readdir(dir, { recursive: true })).sort(), before);
  const none = spawnSync(process.execPath, [script], { encoding: "utf8", env: { PATH: process.env.PATH, BRAIN_STORE: "off" } });
  assert.equal(none.status, 2);
  await fs.rm(dir, { recursive: true, force: true });
});
