// EW-51 — đường đi thật: HTTP -> router /api/market -> sổ -> kho cục bộ trên đĩa -> khởi động lại. Không gọi mạng ngoài.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "ew51http-"));
Object.assign(process.env, { FEATURE_ELLIOTT_MAP: "1", FEATURE_ELLIOTT_STUDY: "1", DATA_DIR: root, MARKET_DATA_DIR: root, RAILWAY_VOLUME_MOUNT_PATH: root });
const { default: router } = await import("../src/routes/market.js");
const { getMarketRuntime, stopMarketRuntime } = await import("../src/market/runtime.js");
const { createElliottStudy } = await import("../src/market/elliott/studyStore.js");
const { createLocalStore } = await import("../src/market/store/localStore.js");

const D = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 2, 2) + i * 864e5)).filter((d) => d.getUTCDay() % 6).map((d) => d.toISOString().slice(0, 10));
let day = 10;
const close = (i) => (i === 12 ? 57 : 50);
const history = { get: async ({ symbol }) => ({ symbol, stale: false, closeOnlyUntil: null, rows: D.slice(0, day + 1).map((d, i) => [d, close(i), close(i) + 1, close(i) - 1, close(i), 100]) }) };
const rt = getMarketRuntime();
assert.ok(rt.elliottStudy, "cờ bật thì runtime có sổ");
assert.ok(rt.jobs.elliottStudy, "và có job 16:45");
const mount = () => { const store = createLocalStore({ dir: path.join(root, "tables") }); return { store, study: createElliottStudy({ store, history, dir: path.join(root, "study"), now: () => Date.parse(`${D[day]}T17:00:00+07:00`), log: { warn() {} }, freeMb: () => 500 }) }; };
let live = mount(); rt.elliottStudy = live.study;
rt.auth = { ...rt.auth, verifyAccess: async (h) => { const m = /^Bearer (u\d)$/.exec(h ?? ""); if (!m) throw Object.assign(new Error("Cần đăng nhập."), { statusCode: 401 }); return { userId: m[1] }; } };

const app = express(); app.use(express.json()); app.use("/api/market", router);
const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
const url = `http://127.0.0.1:${server.address().port}/api/market/elliott/study`;
after(() => { server.close(); stopMarketRuntime(); setTimeout(() => process.exit(process.exitCode ?? 0), 50).unref(); });
const call = async (p, user, body) => { const r = await fetch(url + p, { method: body ? "POST" : "GET", headers: { ...(user && { authorization: `Bearer ${user}` }), "content-type": "application/json" }, ...(body && { body: JSON.stringify(body) }) }); return { status: r.status, body: await r.json() }; };
const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const draft = { id: id(1), parentId: null, symbol: "FPT", frame: "D", side: 1, level: 56, invalid: null, expires: 10, branch: "b", reason: "thử", policy: "{}", changeReason: "first" };

test("HTTP: đăng nhập, ghi, gửi lại, xung đột, tách tài khoản, chấm, bản dữ liệu, còn nguyên sau khởi động lại", async () => {
  assert.equal((await call("/journal?symbol=FPT")).status, 401);
  assert.equal((await call("/journal", null, draft)).status, 401);
  assert.equal((await call("/journal", "u1", draft)).status, 201);
  assert.equal((await call("/journal", "u1", draft)).status, 200);
  assert.equal((await call("/journal", "u1", { ...draft, level: 60 })).status, 409);
  assert.equal((await call("/journal", "u1", { ...draft, id: id(2), level: -1 })).status, 400);
  assert.equal((await call("/journal?symbol=FPT", "u2")).body.revisions.length, 0);
  day = 13;
  assert.equal((await call("/journal?symbol=FPT", "u1")).body.revisions[0].result.state, "CROSSED");
  const v = await call("/snapshots?symbol=FPT");
  assert.equal(v.status, 200); assert.ok(v.body.versions.length >= 1);
  const s = await call(`/snapshot?symbol=FPT&at=${encodeURIComponent(v.body.versions[0].receivedAt)}`);
  assert.equal(s.body.rows.at(-1)[0], D[10]);
  assert.equal((await call("/snapshot?symbol=FPT&at=x")).status, 400);

  await (live.store.flush?.() ?? new Promise((r) => setTimeout(r, 2500)));
  live = mount(); rt.elliottStudy = live.study;
  const again = await call("/journal?symbol=FPT", "u1");
  assert.equal(again.body.revisions.length, 1); assert.equal(again.body.revisions[0].result.state, "CROSSED");
});

test("HTTP: tắt cờ -> 404 cả bốn đường", async () => {
  const keep = rt.features; rt.features = { ...keep, elliottStudy: false };
  for (const p of ["/snapshots?symbol=FPT", "/snapshot?symbol=FPT&at=2026-03-20", "/journal?symbol=FPT"]) assert.equal((await call(p, "u1")).status, 404);
  assert.equal((await call("/journal", "u1", draft)).status, 404);
  rt.features = keep;
});
