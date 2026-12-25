// SN-PIN: mô hình Smart Note đã ghim theo tài khoản (1 mô hình / mã, chỉ trường đã biết, phiên bản máy chủ, cờ FEATURE_SN_PIN).
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { isLocalOnlyTable } from "../src/market/store/localFirstStore.js";
import { featureGate, readFeatureFlags } from "../src/market/featureFlags.js";
import { NOTE_PINS_TABLE, getUserNotePins, sanitizeNotePins, sanitizePin, saveUserNotePins } from "../src/market/watchlists/userNotePins.js";

const PIN = { id: "patterns:W:SYM_TRIANGLE:2026-03-27", source: "patterns", timeframe: "W", title: "Tam giác đối xứng", pinnedAt: "2026-12-25T08:00:00Z" };

test("sanitizePin: chỉ nhận nguồn / khung đã biết, cắt tên, bỏ ký tự điều khiển, ngày lỗi -> null", () => {
  assert.deepEqual(sanitizePin({ ...PIN, evil: 1 }), { ...PIN, pinnedAt: "2026-12-25T08:00:00.000Z" });
  assert.equal(sanitizePin({ ...PIN, source: "hack" }), null);
  assert.equal(sanitizePin({ ...PIN, timeframe: "M" }), null);
  assert.equal(sanitizePin({ ...PIN, id: "" }), null);
  assert.equal(sanitizePin("x"), null);
  const p = sanitizePin({ ...PIN, title: "A\nB".padEnd(200, "x"), pinnedAt: "hôm qua" });
  assert.equal(p.title.length, 80);
  assert.doesNotMatch(p.title, /\n/);
  assert.equal(p.pinnedAt, null);
  assert.equal(sanitizePin({ ...PIN, title: "" }).title, PIN.id, "thiếu tên -> dùng id");
});

test("sanitizeNotePins: mã viết hoa, bỏ mã sai dạng / ghim hỏng, mỗi mã một ghim", () => {
  const d = sanitizeNotePins({ pins: { vre: PIN, "B@D": PIN, FPT: { ...PIN, source: "x" }, HPG: { ...PIN, timeframe: "D" } }, extra: 1 });
  assert.deepEqual(Object.keys(d.pins).sort(), ["HPG", "VRE"]);
  assert.equal(d.schemaVersion, 1);
  assert.throws(() => sanitizeNotePins(null), /Thiếu/);
  assert.deepEqual(sanitizeNotePins({}).pins, {});
});

test("sanitizeNotePins: tối đa 300 mã", () => {
  const pins = {};
  for (let i = 0; i < 400; i++) pins[`M${String(i).padStart(3, "0")}`] = PIN;
  assert.equal(Object.keys(sanitizeNotePins({ pins }).pins).length, 300);
});

test("lưu / đọc theo tài khoản, 409 khi phiên bản gốc lệch, bảng chỉ ở kho cục bộ", async () => {
  const store = createMemoryStore();
  assert.deepEqual(await getUserNotePins(store, "u1"), { pins: {}, updatedAt: null });
  const a = await saveUserNotePins(store, "u1", { pins: { VRE: PIN }, baseUpdatedAt: null }, new Date("2026-12-25T08:00:00Z"));
  assert.equal(a.updatedAt, "2026-12-25T08:00:00.000Z");
  assert.equal((await getUserNotePins(store, "u1")).pins.VRE.id, PIN.id);
  assert.deepEqual((await getUserNotePins(store, "u2")).pins, {}, "tài khoản khác không thấy");
  await assert.rejects(saveUserNotePins(store, "u1", { pins: {}, baseUpdatedAt: null }), (e) => e.statusCode === 409 && e.current.pins.VRE.id === PIN.id);
  const b = await saveUserNotePins(store, "u1", { pins: {}, baseUpdatedAt: a.updatedAt }, new Date("2026-12-25T08:00:00Z"));
  assert.ok(b.updatedAt > a.updatedAt, "cùng mili-giây vẫn tăng phiên bản");
  assert.deepEqual((await getUserNotePins(store, "u1")).pins, {}, "bỏ ghim");
  assert.equal(isLocalOnlyTable(NOTE_PINS_TABLE), true);
});

test("cờ snPin tắt -> route chặn 404; bật -> mở", () => {
  const g = featureGate(readFeatureFlags({}), "snPin");
  assert.equal(g.status, 404);
  assert.match(g.body.error, /FEATURE_SN_PIN/);
  assert.equal(featureGate(readFeatureFlags({ FEATURE_SN_PIN: "1" }), "snPin"), null);
});
