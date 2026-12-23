import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, writeFile, utimes, open as realOpen } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createEventRadarRepository } from "../src/market/news/eventRadarRepository.js";

// Sự cố 23/12/2026: ổ /data đầy 499/500 MB vì 61 tệp .ledger.json.<pid>.<uuid>.tmp (~16 MB mỗi tệp, 78 MB) mồ côi từ 26/11.
// writeAtomic chỉ xoá tệp tạm khi rename lỗi; ENOSPC ở writeFile/sync hoặc tiến trình bị dừng giữa chừng thì tệp tạm ở lại, và khi ổ đã đầy
// mỗi lần ghi lại đẻ thêm một tệp tạm -> vòng lặp tự làm đầy ổ.
const tmpFiles = async (dir) => (await readdir(dir)).filter((n) => n.endsWith(".tmp"));

test("ghi lỗi giữa chừng (ENOSPC khi writeFile) KHÔNG để lại tệp tạm", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "er-leak-"));
  const failingOpen = async (...args) => {
    const h = await realOpen(...args);
    return { writeFile: async () => { throw Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" }); }, sync: () => h.sync(), close: () => h.close() };
  };
  const repo = createEventRadarRepository({ dataDir: dir, fsOps: { open: failingOpen } });
  await assert.rejects(repo.setHealth({ ok: true }), /ENOSPC/);
  assert.deepEqual(await tmpFiles(dir), []);
});

test("ghi lỗi ở sync() cũng không để lại tệp tạm", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "er-leak-"));
  const open = async (...args) => {
    const h = await realOpen(...args);
    return { writeFile: (c, e) => h.writeFile(c, e), sync: async () => { throw new Error("EIO"); }, close: () => h.close() };
  };
  const repo = createEventRadarRepository({ dataDir: dir, fsOps: { open } });
  await assert.rejects(repo.setHealth({ ok: true }), /EIO/);
  assert.deepEqual(await tmpFiles(dir), []);
});

test("khởi tạo dọn tệp tạm mồ côi CŨ, giữ tệp tạm mới (đang ghi) và mọi tệp khác", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "er-leak-"));
  const uuid = (n) => `${String(n).padStart(8, "0")}-1111-4222-8333-444444444444`;
  const old = [`.ledger.json.1.${uuid(1)}.tmp`, `.health.json.1.${uuid(2)}.tmp`];
  const fresh = `.ledger.json.1.${uuid(3)}.tmp`;
  const keep = ["ledger.json", "health.json", "notes.tmp", ".other.tmp"];
  for (const n of [...old, fresh, ...keep]) await writeFile(path.join(dir, n), "x");
  await writeFile(path.join(dir, "ledger.json"), JSON.stringify({ version: 1, events: [], revisions: [] }));
  await writeFile(path.join(dir, "health.json"), JSON.stringify({ ok: true }));
  const past = new Date(Date.now() - 3600_000);
  for (const n of old) await utimes(path.join(dir, n), past, past);
  const repo = createEventRadarRepository({ dataDir: dir });
  await repo.getHealth();                       // kích hoạt nạp + dọn
  const left = (await readdir(dir)).sort();
  assert.deepEqual(left, [fresh, ...keep].sort());
});
