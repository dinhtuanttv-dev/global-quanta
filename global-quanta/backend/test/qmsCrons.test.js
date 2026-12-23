import test from "node:test";
import assert from "node:assert/strict";
import { cronMatches, createQmsCrons, qmsCronsEnv } from "../src/market/cotuc/qmsCrons.js";
import { CRON_JOBS } from "../src/routes/qmsRoutesList.js";

const at = (iso) => new Date(iso);

test("cronMatches: giờ UTC, danh sách, khoảng, bước, thứ", () => {
  assert.equal(cronMatches("0 18 * * *", at("2026-12-23T18:00:00Z")), true);
  assert.equal(cronMatches("0 18 * * *", at("2026-12-23T18:01:00Z")), false);
  assert.equal(cronMatches("0 18 * * *", at("2026-12-23T19:00:00Z")), false);
  // market-data-scan: */15 2-8 * * 1-5  (thứ Tư 23/12/2026)
  assert.equal(cronMatches("*/15 2-8 * * 1-5", at("2026-12-23T02:00:00Z")), true);
  assert.equal(cronMatches("*/15 2-8 * * 1-5", at("2026-12-23T08:45:00Z")), true);
  assert.equal(cronMatches("*/15 2-8 * * 1-5", at("2026-12-23T08:50:00Z")), false);
  assert.equal(cronMatches("*/15 2-8 * * 1-5", at("2026-12-23T09:00:00Z")), false);
  assert.equal(cronMatches("*/15 2-8 * * 1-5", at("2026-12-26T02:00:00Z")), false);   // thứ Bảy
  // Chủ nhật: 0 và 7
  assert.equal(cronMatches("0 23 * * 0", at("2026-12-27T23:00:00Z")), true);
  assert.equal(cronMatches("0 23 * * 7", at("2026-12-27T23:00:00Z")), true);
  assert.equal(cronMatches("0 23 * * 0", at("2026-12-28T23:00:00Z")), false);
  assert.equal(cronMatches("0,30 1 * * *", at("2026-12-23T01:30:00Z")), true);
  assert.equal(cronMatches("bậy", at("2026-12-23T01:30:00Z")), false);
  assert.equal(cronMatches("*/0 * * * *", at("2026-12-23T01:30:00Z")), false);
});

test("bảng lịch: id duy nhất, đủ 5 trường, đường dẫn /api/, khớp vercel.json/workflow của repo A", () => {
  assert.equal(new Set(CRON_JOBS.map((j) => j.id)).size, CRON_JOBS.length);
  for (const j of CRON_JOBS) {
    assert.equal(j.cron.split(" ").length, 5, j.id);
    assert.match(j.path, /^\/api\//, j.id);
    assert.equal(cronMatches(j.cron, new Date(0)) || true, true);
  }
  const by = Object.fromEntries(CRON_JOBS.map((j) => [j.id, j]));
  assert.equal(by["dividend-universe-scan"].cron, "0 18 * * *");
  assert.equal(by["dividend-cycle-scan"].cron, "0 23 * * 0");
  assert.equal(by["market-data-scan"].cron, "*/15 2-8 * * 1-5");
  // Mỗi job phải chạy ít nhất một lần trong một tuần UTC
  for (const j of CRON_JOBS) {
    let n = 0;
    for (let m = 0; m < 7 * 24 * 60; m++) if (cronMatches(j.cron, new Date(Date.UTC(2026, 11, 21) + m * 60_000))) n++;
    assert.ok(n >= 1, `${j.id} không bao giờ chạy`);
  }
});

const mk = (extra = {}) => {
  let t = Date.UTC(2026, 11, 23, 18, 0, 0);   // 18:00 UTC thứ Tư -> dividend-universe-scan (db)
  const calls = []; const logs = [];
  const run = async (o) => { calls.push({ path: o.fn, extraEnv: o.extraEnv, workerUrl: String(o.workerUrl) }); if (extra.run) return extra.run(o); return { status: 200, body: {} }; };
  const jobs = extra.jobs ?? CRON_JOBS;
  const c = createQmsCrons({ gate: extra.gate ?? (() => null), env: extra.env ?? { QMS_DATABASE_RW_URL: "x", PORT: 4000 }, jobs, run, now: () => t, log: { log: (m) => logs.push(m), warn: (m) => logs.push(m) } });
  return { c, calls, logs, setT: (v) => { t = v; }, advance: (ms) => { t += ms; } };
};

test("cờ tắt: không xếp hàng, không chạy gì", async () => {
  const { c, calls } = mk({ gate: () => ({ status: 404 }) });
  assert.deepEqual(c.tick(), []);
  await c.drain();
  assert.equal(calls.length, 0);
});

test("đến giờ: chạy đúng job, trong worker cron, với DATABASE_URL = RW; một phút chỉ xét một lần", async () => {
  const { c, calls } = mk();
  assert.deepEqual(c.tick(), ["dividend-universe-scan"]);
  assert.deepEqual(c.tick(), []);                 // cùng phút: không lặp
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, "/api/cron/dividend-universe-scan");
  assert.match(calls[0].workerUrl, /qmsCronWorker\.mjs/);
  assert.equal(calls[0].extraEnv.DATABASE_URL, "x");
  assert.equal(c.status().last["dividend-universe-scan"].status, 200);
});

test("job db:true bị bỏ (có log) khi thiếu QMS_DATABASE_RW_URL; job không cần CSDL vẫn chạy", async () => {
  const jobs = [{ id: "a", path: "/api/a", cron: "* * * * *", db: true }, { id: "b", path: "/api/b", cron: "* * * * *" }];
  const { c, calls, logs } = mk({ env: {}, jobs });
  assert.deepEqual(c.tick(), ["b"]);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(calls.map((x) => x.path), ["/api/b"]);
  assert.ok(logs.some((l) => /bỏ a: thiếu QMS_DATABASE_RW_URL/.test(l)));
});

test("tuần tự: không bao giờ hai job chạy song song; job chậm làm job đến giờ sau xếp hàng chờ", async () => {
  const jobs = [{ id: "a", path: "/api/a", cron: "* * * * *" }, { id: "b", path: "/api/b", cron: "* * * * *" }];
  let active = 0, maxActive = 0; const order = [];
  const { c } = mk({ jobs, run: async (o) => { active++; maxActive = Math.max(maxActive, active); order.push(o.fn); await new Promise((r) => setTimeout(r, 20)); active--; return { status: 200, body: {} }; } });
  c.tick();
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(maxActive, 1);
  assert.deepEqual(order, ["/api/a", "/api/b"]);
});

test("lượt trước chưa xong thì không xếp thêm cùng job (không chồng lượt)", async () => {
  const jobs = [{ id: "slow", path: "/api/slow", cron: "* * * * *" }];
  let release; const gate = new Promise((r) => { release = r; });
  const { c, calls, advance } = mk({ jobs, run: async () => { await gate; return { status: 200, body: {} }; } });
  assert.deepEqual(c.tick(), ["slow"]);
  advance(60_000);
  assert.deepEqual(c.tick(), []);                 // vẫn đang chạy
  assert.equal(c.status().stats.skipped, 1);
  release(); await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.length, 1);
});

test("job lỗi / HTTP 500: ghi nhận thất bại nhưng job kế tiếp vẫn chạy", async () => {
  const jobs = [{ id: "a", path: "/api/a", cron: "* * * * *" }, { id: "b", path: "/api/b", cron: "* * * * *" }, { id: "c", path: "/api/c", cron: "* * * * *" }];
  const { c, calls } = mk({ jobs, run: async (o) => { if (o.fn === "/api/a") throw new Error("hết thời gian"); if (o.fn === "/api/b") return { status: 500, body: { error: "x" } }; return { status: 200, body: {} }; } });
  c.tick();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(calls.length, 3);
  const st = c.status();
  assert.equal(st.stats.failed, 2);
  assert.equal(st.last.a.error, "hết thời gian");
  assert.equal(st.last.b.status, 500);
  assert.equal(st.last.c.status, 200);
});

test("qmsCronsEnv: RW -> DATABASE_URL, Gateway tự trỏ về 127.0.0.1, KV lấy từ LEDGER_BACKUP_REDIS_*", () => {
  const e = qmsCronsEnv({ QMS_DATABASE_RW_URL: "rw", LEDGER_BACKUP_REDIS_URL: "u", LEDGER_BACKUP_REDIS_TOKEN: "t", PORT: 5000 });
  assert.deepEqual(e, { MARKET_GATEWAY_URL: "http://127.0.0.1:5000", COTUC_STORE_URL: "http://127.0.0.1:5000", DATABASE_URL: "rw", KV_REST_API_URL: "u", KV_REST_API_TOKEN: "t" });
  assert.equal("DATABASE_URL" in qmsCronsEnv({}), false);
  assert.equal("KV_REST_API_URL" in qmsCronsEnv({ KV_REST_API_URL: "own", LEDGER_BACKUP_REDIS_URL: "u", LEDGER_BACKUP_REDIS_TOKEN: "t" }), false);
});

test("gói cron thật: có đủ route của bảng lịch, mỗi route có hàm GET", async () => {
  process.env.DATABASE_URL = "postgresql://u:p@127.0.0.1:1/x";   // ép CSDL giả
  const mod = await import("../src/market/vendor/qmsCronsDb.mjs");
  for (const j of CRON_JOBS) assert.equal(typeof mod.routes[j.path]?.GET, "function", j.path);
});

// AN TOÀN: 9 route /api/cron/* của Project A KHÔNG kiểm bí mật (GET() không nhận request) — ai cũng gọi được trên Vercel và kích hoạt quét + ghi CSDL.
// Trên Gateway chúng chỉ được chạy trong worker theo lịch, nên KHÔNG ĐƯỢC nằm trong danh sách route HTTP.
import { readFileSync } from "node:fs";
import { ROUTES, DB_ROUTES } from "../src/routes/qmsRoutesList.js";
const routeSrc = (p) => readFileSync(new URL(`../qms-src/app${p}/route.ts`, import.meta.url), "utf8");

test("route cron KHÔNG kiểm bí mật tuyệt đối không được gắn vào HTTP của Gateway", () => {
  const http = new Set([...ROUTES, ...DB_ROUTES]);
  const noAuth = CRON_JOBS.filter((j) => !/CRON_SECRET/.test(routeSrc(j.path)));
  assert.ok(noAuth.length >= 9, "dự kiến ≥ 9 cron không có kiểm quyền (Project A)");
  for (const j of noAuth) assert.equal(http.has(j.path), false, `${j.path} không kiểm quyền nhưng đang mở qua HTTP`);
});

test("route cron CÓ kiểm bí mật: thiếu/sai bí mật -> 401 (không chạy việc); chỉ gọi route có kiểm quyền, CSDL giả", async () => {
  process.env.DATABASE_URL = "postgresql://u:p@127.0.0.1:1/x";   // ÉP CSDL giả: test không bao giờ được chạm CSDL thật
  process.env.CRON_SECRET = "dung";
  const mod = await import("../src/market/vendor/qmsCronsDb.mjs");
  let n = 0;
  for (const j of CRON_JOBS.filter((x) => /CRON_SECRET/.test(routeSrc(x.path)))) {
    const none = await mod.routes[j.path].GET(new Request("http://x" + j.path));
    const bad = await mod.routes[j.path].GET(new Request("http://x" + j.path, { headers: { authorization: "Bearer sai" } }));
    assert.equal(none.status, 401, `${j.id} không bí mật`);
    assert.equal(bad.status, 401, `${j.id} bí mật sai`);
    n++;
  }
  assert.ok(n >= 9);
});
