// Bộ não Obsidian P0 (T-076, 20/12/2026): FEATURE_BRAIN_STATE_V2 (trần tệp trạng thái), FEATURE_BRAIN_ALERTS (/api/brain/health),
// FEATURE_BRAIN_PRIVATE (đọc kho cần đăng nhập, không lộ 70-Hoi-dap). Mỗi công tắc tắt = y như main.
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { createVault, BRAIN_STATE_FILE, MAX_STATE_BYTES_V2 } from "../src/market/brain/vault.js";
import { SYNC_STATE_FILE } from "../src/market/brain/syncer.js";
import { brainHealth, createHealthWatch, HEALTH_RULES } from "../src/market/brain/health.js";
import { createBrainRouter } from "../src/routes/brain.js";

const KB = 1024;
const big = (bytes) => JSON.stringify({ pad: "x".repeat(bytes) });
const T0 = Date.parse("2026-12-20T00:00:00Z");

test("STATE_V2: tắt → tệp trạng thái > 256 KB bị từ chối như main; bật → nhận tới 8 MB; ghi chú .md vẫn trần 256 KB", async () => {
  const off = createVault();
  await assert.rejects(off.write(BRAIN_STATE_FILE, big(300 * KB)), /quá lớn/);
  let on = false;
  const v = createVault({ largeState: () => on });
  await assert.rejects(v.write(BRAIN_STATE_FILE, big(300 * KB)), /quá lớn/);
  on = true;
  assert.equal(await v.write(BRAIN_STATE_FILE, big(300 * KB)), true);
  assert.equal(await v.write(SYNC_STATE_FILE, big(2 * 1024 * KB)), true);
  await assert.rejects(v.write(BRAIN_STATE_FILE, big(MAX_STATE_BYTES_V2)), /quá lớn/);
  await assert.rejects(v.write(`${BRAIN_ROOT}/10-Ma/VPL.md`, "x".repeat(300 * KB)), /quá lớn/);
  assert.equal(v.stateLimit(), MAX_STATE_BYTES_V2);
  const sizes = await v.stateSizes([BRAIN_STATE_FILE, SYNC_STATE_FILE, "_state/khong-co.json"]);
  assert.ok(sizes[BRAIN_STATE_FILE] > 300 * KB);
  assert.equal(sizes["_state/khong-co.json"], null);
});

const okScribe = { vault: { persistent: true, notes: 189, lastWriteAt: "2026-12-19T22:34:03Z" }, lastRun: { ok: true } };
const okSync = { enabled: true, repo: "o/brain", fails: 0, lastPushAt: "2026-12-19T23:00:00Z", lastError: null };
const late = T0 + HEALTH_RULES.bootGraceMs + 1;

test("Sức khoẻ: đúng tình trạng production 20/12 (đồng bộ tắt) → fail; mọi thứ chạy → ok", () => {
  const h = brainHealth({ scribe: okScribe, sync: { ...okSync, enabled: false, lastPushAt: null }, now: late, bootAt: T0 });
  assert.equal(h.level, "fail");
  assert.deepEqual(h.reasons.map((r) => r.code), ["sync-disabled"]);
  assert.match(h.reasons[0].vi, /BRAIN_GIT_TOKEN/);
  assert.equal(brainHealth({ scribe: okScribe, sync: okSync, now: late, bootAt: T0 }).level, "ok");
});

test("Sức khoẻ: lỗi ≥ 3 lần, chưa đẩy > 24 giờ khi có ghi chú mới, chưa đẩy lần nào sau thời gian ân hạn, không volume, Ghi chép lỗi", () => {
  const codes = (args) => brainHealth({ now: late, bootAt: T0, ...args }).reasons.map((r) => r.code);
  assert.deepEqual(codes({ scribe: okScribe, sync: { ...okSync, fails: 3, lastError: "GitHub 401" } }), ["sync-failing"]);
  assert.deepEqual(codes({ scribe: okScribe, sync: { ...okSync, fails: 2 } }), []);
  const stale = { ...okSync, lastPushAt: "2026-12-18T00:00:00Z" };
  assert.deepEqual(codes({ scribe: okScribe, sync: stale }), ["push-stale"]);
  // Không có ghi chú mới sau lần đẩy → không báo dù đã lâu.
  assert.deepEqual(codes({ scribe: { ...okScribe, vault: { ...okScribe.vault, lastWriteAt: "2026-12-17T00:00:00Z" } }, sync: stale }), []);
  assert.deepEqual(codes({ scribe: okScribe, sync: { ...okSync, lastPushAt: null } }), ["never-pushed"]);
  // Trong 20 phút đầu sau khởi động: lượt đồng bộ đầu chưa tới hạn → chưa báo.
  assert.deepEqual(brainHealth({ scribe: { ...okScribe, lastRun: null }, sync: { ...okSync, lastPushAt: null }, now: T0 + 60_000, bootAt: T0 }).reasons, []);
  assert.deepEqual(codes({ scribe: { vault: { ...okScribe.vault, persistent: false }, lastRun: { ok: false, reasonVi: "ghi chú quá lớn: _state/brain-state.json" } }, sync: okSync }), ["no-volume", "scribe-failed"]);
  assert.equal(brainHealth({ scribe: okScribe, sync: null, now: late, bootAt: T0 }).level, "fail");
});

test("Sức khoẻ: tệp trạng thái ≥ 75% trần → warn (gợi ý bật STATE_V2), vượt trần → fail", () => {
  const warn = brainHealth({ scribe: okScribe, sync: okSync, stateSizes: { [BRAIN_STATE_FILE]: 200 * KB }, stateLimit: 256 * KB, now: late, bootAt: T0 });
  assert.equal(warn.level, "warn"); assert.match(warn.reasons[0].vi, /FEATURE_BRAIN_STATE_V2/);
  assert.equal(brainHealth({ scribe: okScribe, sync: okSync, stateSizes: { [BRAIN_STATE_FILE]: 256 * KB }, stateLimit: 256 * KB, now: late, bootAt: T0 }).level, "fail");
  assert.equal(brainHealth({ scribe: okScribe, sync: okSync, stateSizes: { [BRAIN_STATE_FILE]: 200 * KB }, stateLimit: MAX_STATE_BYTES_V2, now: late, bootAt: T0 }).level, "ok");
});

test("Theo dõi sức khoẻ chỉ ghi log khi mức đổi", async () => {
  const lines = [];
  const log = { warn: (m) => lines.push(["warn", m]), info: (m) => lines.push(["info", m]) };
  let sync = { ...okSync, enabled: false };
  const w = createHealthWatch({ log, now: () => late, bootAt: T0 });
  const deps = { scribe: { status: async () => okScribe }, syncer: { status: async () => sync }, vault: createVault() };
  await w.check(deps); await w.check(deps);
  sync = okSync; await w.check(deps);
  assert.equal(lines.length, 2);
  assert.equal(lines[0][0], "warn"); assert.match(lines[0][1], /— → fail/);
  assert.equal(lines[1][0], "info"); assert.match(lines[1][1], /fail → ok/);
});

async function serve(features, { verifyUser = async (a) => (a === "Bearer tot" ? "u1" : null), sync = { ...okSync, enabled: false } } = {}) {
  const vault = createVault({ largeState: () => features.brainStateV2 === true }); // server.js nối cùng công tắc vào kho
  await vault.write(`${BRAIN_ROOT}/10-Ma/VPL.md`, "# VPL\n");
  await vault.write(`${BRAIN_ROOT}/70-Hoi-dap/Hỏi đáp 2026-12-19.md`, "# Hỏi đáp\n");
  const app = express();
  app.use("/api/brain", createBrainRouter({
    getScribe: () => ({ status: async () => okScribe }), getVault: () => vault, getSyncer: () => ({ status: async () => sync }),
    getFeatures: () => features, verifyUser, bootAt: T0, now: () => late,
  }));
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  return { base: `http://127.0.0.1:${server.address().port}/api/brain`, close: () => server.close() };
}
const qa = encodeURIComponent("70-Hoi-dap/Hỏi đáp 2026-12-19.md");

test("Route khi mọi công tắc tắt: y như main (không /health, status không thêm khoá, đọc công khai kể cả hỏi đáp)", async () => {
  const s = await serve({});
  try {
    assert.equal((await fetch(`${s.base}/health`)).status, 404);
    assert.deepEqual(Object.keys(await (await fetch(`${s.base}/status`)).json()).sort(), ["lastRun", "sync", "vault"]);
    const n = await fetch(`${s.base}/note?path=${encodeURIComponent("10-Ma/VPL.md")}`);
    assert.equal(n.status, 200); assert.equal(n.headers.get("cache-control"), "public, max-age=60");
    assert.equal((await fetch(`${s.base}/note?path=${qa}`)).status, 200);
    assert.equal((await (await fetch(`${s.base}/list`)).json()).notes.length, 2);
  } finally { s.close(); }
});

test("FEATURE_BRAIN_ALERTS: /health 503 khi đồng bộ tắt, 200 khi chạy; status có health; STATE_V2 thêm stateFiles", async () => {
  const s = await serve({ brainAlerts: true, brainStateV2: true });
  try {
    const r = await fetch(`${s.base}/health`);
    assert.equal(r.status, 503);
    const h = await r.json();
    assert.equal(h.level, "fail"); assert.equal(h.reasons[0].code, "sync-disabled");
    const st = await (await fetch(`${s.base}/status`)).json();
    assert.equal(st.health.level, "fail");
    assert.ok(st.stateFiles.limit > 256 * KB);
  } finally { s.close(); }
  const ok = await serve({ brainAlerts: true }, { sync: okSync });
  try {
    const r = await fetch(`${ok.base}/health`);
    assert.equal(r.status, 200); assert.equal((await r.json()).level, "ok");
    assert.equal((await (await fetch(`${ok.base}/status`)).json()).stateFiles, undefined);
  } finally { ok.close(); }
});

test("FEATURE_BRAIN_PRIVATE: cần đăng nhập; hỏi đáp 404 kể cả đã đăng nhập; danh sách bỏ 70-Hoi-dap; không cache công khai", async () => {
  const s = await serve({ brainPrivate: true });
  try {
    const anon = await fetch(`${s.base}/note?path=${encodeURIComponent("10-Ma/VPL.md")}`);
    assert.equal(anon.status, 401);
    assert.equal((await fetch(`${s.base}/list`)).status, 401);
    const auth = { headers: { authorization: "Bearer tot" } };
    const n = await fetch(`${s.base}/note?path=${encodeURIComponent("10-Ma/VPL.md")}`, auth);
    assert.equal(n.status, 200); assert.equal(n.headers.get("cache-control"), "private, no-store");
    assert.equal((await fetch(`${s.base}/note?path=${qa}`, auth)).status, 404);
    assert.equal((await fetch(`${s.base}/note?path=${encodeURIComponent("Global Quanta/70-Hoi-dap/Hỏi đáp 2026-12-19.md")}`, auth)).status, 404);
    assert.deepEqual((await (await fetch(`${s.base}/list`, auth)).json()).notes, [`${BRAIN_ROOT}/10-Ma/VPL.md`]);
    assert.equal((await fetch(`${s.base}/status`)).status, 200); // status không chứa nội dung, vẫn công khai
  } finally { s.close(); }
});
