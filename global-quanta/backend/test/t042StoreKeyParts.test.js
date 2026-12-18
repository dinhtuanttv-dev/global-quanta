// T-042 L1d: market_adjusted_series tách một đoạn / mã sau FEATURE_STORE_KEY_PARTS — đọc một mã không còn nạp cả bảng.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createLocalStore } from "../src/market/store/localStore.js";

const T = "market_adjusted_series";
const SYMS = Array.from({ length: 40 }, (_, i) => `M${String(i).padStart(2, "0")}`);
const row = (s, v = 1) => ({ symbol: s, closes: Array.from({ length: 300 }, (_, i) => i * v), checked_at: "2026-12-01T00:00:00Z" });
const quiet = { warn() {}, info() {} };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "t042kp-"));
const files = (dir) => fs.readdirSync(path.join(dir, "tbl", T)).sort();
afterEach(() => { delete process.env.FEATURE_STORE_KEY_PARTS; });

async function legacy(dir) {
  const st = createLocalStore({ dir, log: quiet });
  await st.upsertRows(T, SYMS.map((s) => row(s)), "symbol");
  st.flush();
  return st;
}

test("cờ tắt, dữ liệu cũ: vẫn một đoạn all, kết quả như cũ", async () => {
  const dir = tmp();
  try {
    await legacy(dir);
    const st = createLocalStore({ dir, log: quiet });
    const [r] = await st.selectRows(T, { eq: { symbol: "M07" }, limit: 1 });
    assert.deepEqual(r, row("M07"));
    await st.upsertRows(T, [row("M07", 2)], "symbol"); st.flush();
    assert.deepEqual(files(dir), ["all.json.gz"]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("cờ bật: tách theo mã, mọi dòng giữ nguyên; đọc một mã chỉ đọc đĩa đoạn của mã đó", async () => {
  const dir = tmp();
  try {
    const before = await (await legacy(dir)).selectRows(T, {});
    process.env.FEATURE_STORE_KEY_PARTS = "1";
    const st = createLocalStore({ dir, log: quiet });
    const after = await st.selectRows(T, {});
    assert.deepEqual([...after].sort((a, b) => a.symbol.localeCompare(b.symbol)), [...before].sort((a, b) => a.symbol.localeCompare(b.symbol)));
    st.flush();
    assert.equal(files(dir).length, SYMS.length);
    assert.ok(!files(dir).includes("all.json.gz"));
    assert.ok(fs.existsSync(path.join(dir, "bak", T, "all-t042.json.gz")), "giữ bản sao lưu đoạn cũ");
    // Tiến trình mới (RAM trống): đọc 1 mã -> đúng 1 lần đọc đĩa (mã cũ: đọc cả bảng).
    const cold = createLocalStore({ dir, log: quiet });
    const r0 = cold.info().diskReads;
    const [r] = await cold.selectRows(T, { eq: { symbol: "M33" }, limit: 1 });
    assert.deepEqual(r, row("M33"));
    assert.equal(cold.info().diskReads - r0, 1);
    assert.deepEqual(await cold.selectRows(T, { in: { symbol: ["M01", "M02"] } }).then((x) => x.map((y) => y.symbol).sort()), ["M01", "M02"]);
    // Ghi tiếp theo mã, rồi tắt cờ: vẫn đọc/ghi theo đoạn mã (không quay về all, không mất dữ liệu).
    await cold.upsertRows(T, [row("M33", 5), row("NEW", 3)], "symbol"); cold.flush();
    delete process.env.FEATURE_STORE_KEY_PARTS;
    const off = createLocalStore({ dir, log: quiet });
    assert.deepEqual((await off.selectRows(T, { eq: { symbol: "M33" } }))[0], row("M33", 5));
    assert.deepEqual((await off.selectRows(T, { eq: { symbol: "NEW" } }))[0], row("NEW", 3));
    assert.equal((await off.selectRows(T, {})).length, SYMS.length + 1);
    assert.equal(await off.deleteRows(T, { eq: { symbol: "NEW" } }), 1);
    assert.equal((await off.selectRows(T, {})).length, SYMS.length);
    off.flush();
    assert.ok(!files(dir).includes("all.json.gz"));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("chết giữa lúc tách (all + đoạn mã cùng tồn tại): lần sau gộp lại, bản all thắng, không trùng dòng", async () => {
  const dir = tmp();
  try {
    await legacy(dir);
    // Giả lập: một đoạn mã cũ hơn đã ghi, all vẫn còn (bản mới nhất).
    const gz = fs.readFileSync(path.join(dir, "tbl", T, "all.json.gz"));
    process.env.FEATURE_STORE_KEY_PARTS = "1";
    await createLocalStore({ dir, log: quiet }).selectRows(T, {});
    fs.writeFileSync(path.join(dir, "tbl", T, "all.json.gz"), gz);
    const st = createLocalStore({ dir, log: quiet });
    const rows = await st.selectRows(T, {});
    assert.equal(rows.length, SYMS.length);
    st.flush();
    assert.ok(!files(dir).includes("all.json.gz"));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("T-043: tệp all hỏng (đọc lỗi, khác không có tệp) -> HUỶ tách, giữ nguyên tệp all", async () => {
  const dir = tmp();
  try {
    await legacy(dir);
    const f = path.join(dir, "tbl", T, "all.json.gz");
    fs.writeFileSync(f, "không phải gzip");
    process.env.FEATURE_STORE_KEY_PARTS = "1";
    const st = createLocalStore({ dir, log: quiet });
    assert.deepEqual(await st.selectRows(T, { eq: { symbol: "M01" } }), []);
    st.flush();
    assert.deepEqual(files(dir), ["all.json.gz"], "không xoá all, không tạo đoạn k-");
    assert.equal(fs.readFileSync(f, "utf8"), "không phải gzip");
    assert.ok(!fs.existsSync(path.join(dir, "bak", T, "all-t042.json.gz")), "không ghi bản sao lưu rỗng");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("T-043: ghi một đoạn k- thất bại -> HUỶ tách, all còn nguyên, đọc vẫn đủ dòng", async () => {
  const dir = tmp();
  try {
    await legacy(dir);
    fs.mkdirSync(path.join(dir, "tbl", T, "k-M05.json.gz")); // thư mục chắn chỗ -> rename lỗi
    process.env.FEATURE_STORE_KEY_PARTS = "1";
    const st = createLocalStore({ dir, log: quiet });
    const rows = await st.selectRows(T, {});
    assert.equal(rows.length, SYMS.length);
    assert.ok(files(dir).includes("all.json.gz"), "all còn");
    const again = createLocalStore({ dir, log: quiet }); // khởi động lại: dữ liệu vẫn đủ
    assert.equal((await again.selectRows(T, {})).length, SYMS.length);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("T-043: còn đoạn all + đoạn k- dở dang, cờ TẮT -> chỉ đọc all (không trùng dòng)", async () => {
  const dir = tmp();
  try {
    await legacy(dir);
    const gz = fs.readFileSync(path.join(dir, "tbl", T, "all.json.gz"));
    process.env.FEATURE_STORE_KEY_PARTS = "1";
    await createLocalStore({ dir, log: quiet }).selectRows(T, {});
    fs.writeFileSync(path.join(dir, "tbl", T, "all.json.gz"), gz); // như chết trước khi xoá all
    delete process.env.FEATURE_STORE_KEY_PARTS;
    const st = createLocalStore({ dir, log: quiet });
    assert.equal((await st.selectRows(T, { eq: { symbol: "M03" } })).length, 1);
    assert.equal((await st.selectRows(T, {})).length, SYMS.length);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("T-043: deleteRows có limit trên bảng đã tách -> xoá đúng limit dòng (không phải limit / đoạn)", async () => {
  const dir = tmp();
  try {
    await legacy(dir);
    process.env.FEATURE_STORE_KEY_PARTS = "1";
    const st = createLocalStore({ dir, log: quiet });
    assert.equal(await st.deleteRows(T, { limit: 1 }), 1);
    assert.equal((await st.selectRows(T, {})).length, SYMS.length - 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
