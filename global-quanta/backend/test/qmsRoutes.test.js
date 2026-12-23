import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createQmsRoutes, loadQmsBundle, loadQmsDbBundle, qmsDbReady } from "../src/routes/qmsRoutes.js";
import { ROUTES, DB_ROUTES } from "../scripts/qms-routes-list.mjs";

function mount(opts) {
  const app = express();
  app.use("/api", createQmsRoutes(opts));
  app.use((req, res) => res.status(404).json({ error: "404 chung" }));
  return app;
}
async function get(app, path, method = "GET") {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const r = await fetch(`http://127.0.0.1:${port}${path}`, { method });
    return { status: r.status, headers: r.headers, body: await r.text() };
  } finally { server.close(); }
}
const fake = (extra = {}) => ({ routes: {
  "/api/ohlcv": { GET: async (req) => Response.json({ q: new URL(req.url).searchParams.get("ticker") }, { status: 201, headers: { "cache-control": "s-maxage=60" } }) },
  "/api/boom": { GET: async () => { throw new Error("hỏng"); } },
  ...extra,
} });

test("cờ tắt: mọi đường trôi xuống 404 chung, không nạp gói", async () => {
  let loaded = 0;
  const app = mount({ gate: () => ({ status: 404 }), load: async () => { loaded++; return fake(); } });
  const r = await get(app, "/api/ohlcv?ticker=FPT");
  assert.equal(r.status, 404);
  assert.match(r.body, /404 chung/);
  assert.equal(loaded, 0);
});

test("cờ bật: gọi đúng hàm GET, giữ trạng thái + tiêu đề + chuỗi truy vấn, gắn X-QMS-Route", async () => {
  const app = mount({ gate: () => null, load: async () => fake() });
  const r = await get(app, "/api/ohlcv?ticker=FPT");
  assert.equal(r.status, 201);
  assert.equal(JSON.parse(r.body).q, "FPT");
  assert.equal(r.headers.get("cache-control"), "s-maxage=60");
  assert.equal(r.headers.get("x-qms-route"), "gateway");
});

test("đường lạ, phương thức khác GET: để trôi xuống 404 chung", async () => {
  const app = mount({ gate: () => null, load: async () => fake() });
  assert.equal((await get(app, "/api/khong-co")).status, 404);
  assert.equal((await get(app, "/api/ohlcv", "POST")).status, 404);
});

test("QMS_ROUTES_ALLOW: chỉ chạy các đường được liệt kê", async () => {
  const app = mount({ gate: () => null, load: async () => fake(), env: { QMS_ROUTES_ALLOW: "/api/boom" } });
  assert.equal((await get(app, "/api/ohlcv?ticker=FPT")).status, 404);
  assert.equal((await get(app, "/api/boom")).status, 502);
});

test("route ném lỗi -> 502 có chi tiết; nạp gói lỗi -> 503 và thử lại được", async () => {
  const app = mount({ gate: () => null, load: async () => fake() });
  const r = await get(app, "/api/boom");
  assert.equal(r.status, 502);
  assert.match(JSON.parse(r.body).detail, /hỏng/);
  let n = 0;
  const app2 = mount({ gate: () => null, load: async () => { if (++n === 1) throw new Error("chưa có tệp"); return fake(); } });
  assert.equal((await get(app2, "/api/ohlcv?ticker=A")).status, 503);
  assert.equal((await get(app2, "/api/ohlcv?ticker=A")).status, 201);
});

test("quá thời gian -> 504", async () => {
  const app = mount({ gate: () => null, timeoutMs: 20, load: async () => fake({ "/api/cham": { GET: () => new Promise(() => {}) } }) });
  assert.equal((await get(app, "/api/cham")).status, 504);
});

// Gói thật (không gọi mạng: chỉ các nhánh kiểm tham số).
test("gói thật vendor/qmsRoutes.mjs: đủ route, thiếu tham số trả 400 đúng như Project A", async () => {
  const mod = await import("../src/market/vendor/qmsRoutes.mjs");
  assert.deepEqual(Object.keys(mod.routes).sort(), [...ROUTES].sort());
  for (const [p, h] of Object.entries(mod.routes)) assert.equal(typeof h.GET, "function", p);
  const app = mount({ gate: () => null, load: async () => mod });
  const r = await get(app, "/api/ohlcv");
  assert.equal(r.status, 400);
  assert.equal(JSON.parse(r.body).error, "Thieu tham so ticker.");
});

test("gói thật không chứa Prisma/Supabase/@vercel/kv/next (Upstash và Gemini được phép từ đợt 2a)", async () => {
  const { readFileSync } = await import("node:fs");
  const code = readFileSync(new URL("../src/market/vendor/qmsRoutes.mjs", import.meta.url), "utf8");
  for (const bad of ["@prisma", "@supabase", "@vercel/kv", "from \"next/"]) assert.equal(code.includes(bad), false, bad);
});

test("loadQmsBundle: trỏ về chính Gateway, dùng PROJECT_A_CRON_SECRET, trả lại MARKET_GATEWAY_URL, không ghi đè biến có sẵn", async () => {
  const env = { PROJECT_A_CRON_SECRET: "s3" };
  let seen;
  const m = await loadQmsBundle({ env, port: 4321, importer: async () => { seen = env.MARKET_GATEWAY_URL; return { routes: {} }; } });
  assert.deepEqual(m, { routes: {} });
  assert.equal(seen, "http://127.0.0.1:4321");            // có hiệu lực trong lúc nạp
  assert.equal("MARKET_GATEWAY_URL" in env, false);        // rồi trả lại
  assert.equal(env.COTUC_STORE_URL, "http://127.0.0.1:4321");
  assert.equal(env.CRON_SECRET, "s3");
  const env2 = { MARKET_GATEWAY_URL: "https://gw.example", COTUC_STORE_URL: "http://x", CRON_SECRET: "keep", PROJECT_A_CRON_SECRET: "other" };
  await loadQmsBundle({ env: env2, port: 1, importer: async () => ({}) });
  assert.deepEqual(env2, { MARKET_GATEWAY_URL: "https://gw.example", COTUC_STORE_URL: "http://x", CRON_SECRET: "keep", PROJECT_A_CRON_SECRET: "other" });
});

test("loadQmsBundle: lỗi nạp vẫn trả lại MARKET_GATEWAY_URL", async () => {
  const env = {};
  await assert.rejects(loadQmsBundle({ env, importer: async () => { throw new Error("x"); } }), /x/);
  assert.equal("MARKET_GATEWAY_URL" in env, false);
});

// Lỗi đối chiếu 23/12: mã Project A kiểm `kết quả instanceof NextResponse` (parseTickerQuarter...). Bản giả lập là đối tượng thường -> TypeError -> 502.
test("gói thật: route dùng instanceof NextResponse trả 400 (không 502) khi thiếu tham số", async () => {
  const mod = await import("../src/market/vendor/qmsRoutes.mjs");
  const app = mount({ gate: () => null, load: async () => mod });
  for (const p of ["/api/cotuc/earnings-cycle-stats", "/api/cotuc/earnings-cycle-paths"]) {
    const r = await get(app, p);
    assert.equal(r.status, 400, `${p} -> ${r.status} ${r.body}`);
  }
});

test("shim next/server: NextResponse là class, json() trả thể hiện của nó", async () => {
  const { NextResponse } = await import("../qms-src/_shim/next-server.js");
  const r = NextResponse.json({ a: 1 }, { status: 202, headers: { "x-k": "v" } });
  assert.equal(r instanceof NextResponse, true);
  assert.equal(r instanceof Response, true);
  assert.equal(r.status, 202);
  assert.equal(r.headers.get("x-k"), "v");
  assert.deepEqual(await r.json(), { a: 1 });
});

// ---- Bộ đệm theo s-maxage (thay CDN của Vercel). Lỗi đo 23/12: không đệm -> fundamentals 7,6 s, earnings 5 s mỗi lượt.
const cached = (calls, seconds = 60, extra = "") => ({ routes: { "/api/slow": { GET: async (req) => {
  calls.n++;
  return Response.json({ n: calls.n, q: new URL(req.url).search }, { headers: { "Vercel-CDN-Cache-Control": `public, s-maxage=${seconds}${extra}` } });
} } } });

test("đệm: lượt gọi lặp lại trong s-maxage không chạy lại route; X-QMS-Cache HIT", async () => {
  const calls = { n: 0 };
  const app = mount({ gate: () => null, load: async () => cached(calls) });
  const a = await get(app, "/api/slow?x=1");
  const b = await get(app, "/api/slow?x=1");
  assert.equal(calls.n, 1);
  assert.equal(a.body, b.body);
  assert.equal(a.headers.get("x-qms-cache"), "MISS");
  assert.equal(b.headers.get("x-qms-cache"), "HIT");
});

test("đệm: khác chuỗi truy vấn là khác khoá; phản hồi lỗi và route không đặt s-maxage không bị đệm", async () => {
  const calls = { n: 0 };
  const app = mount({ gate: () => null, load: async () => ({ routes: { ...cached(calls).routes,
    "/api/err": { GET: async () => { calls.n++; return Response.json({ e: 1 }, { status: 500, headers: { "Vercel-CDN-Cache-Control": "public, s-maxage=60" } }); } },
    "/api/nocache": { GET: async () => { calls.n++; return Response.json({ ok: 1 }); } } } }) });
  await get(app, "/api/slow?x=1"); await get(app, "/api/slow?x=2");
  assert.equal(calls.n, 2);
  calls.n = 0;
  await get(app, "/api/err"); await get(app, "/api/err");
  await get(app, "/api/nocache"); await get(app, "/api/nocache");
  assert.equal(calls.n, 4);
});

test("đệm: hết hạn -> trả bản cũ ngay (STALE) rồi làm mới ngầm; lượt sau thấy bản mới", async () => {
  const calls = { n: 0 };
  let t = 1_000_000;
  const app = mount({ gate: () => null, now: () => t, load: async () => cached(calls, 10, ", stale-while-revalidate=100") });
  assert.equal(JSON.parse((await get(app, "/api/slow")).body).n, 1);
  t += 11_000;
  const s = await get(app, "/api/slow");
  assert.equal(s.headers.get("x-qms-cache"), "STALE");
  assert.equal(JSON.parse(s.body).n, 1);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(calls.n, 2);
  assert.equal(JSON.parse((await get(app, "/api/slow")).body).n, 2);
  t += 200_000;                                   // quá cả cửa sổ stale -> tính lại đồng bộ
  const m = await get(app, "/api/slow");
  assert.equal(m.headers.get("x-qms-cache"), "MISS");
});

test("đệm: nhiều yêu cầu đồng thời cùng URL chỉ chạy route một lần", async () => {
  const calls = { n: 0 };
  const app = mount({ gate: () => null, load: async () => ({ routes: { "/api/slow": { GET: async () => {
    calls.n++; await new Promise((r) => setTimeout(r, 60));
    return Response.json({ n: calls.n }, { headers: { "Vercel-CDN-Cache-Control": "public, s-maxage=60" } });
  } } } }) });
  const server = app.listen(0); const { port } = server.address();
  const rs = await Promise.all([1, 2, 3, 4].map(() => fetch(`http://127.0.0.1:${port}/api/slow`).then((r) => r.text())));
  server.close();
  assert.equal(calls.n, 1);
  assert.equal(new Set(rs).size, 1);
});

test("đệm: giới hạn dung lượng — vượt trần thì đẩy mục cũ nhất", async () => {
  const calls = { n: 0 };
  const big = "x".repeat(400);
  const app = mount({ gate: () => null, cacheMaxBytes: 1000, load: async () => ({ routes: { "/api/slow": { GET: async (req) => {
    calls.n++; return Response.json({ big, q: new URL(req.url).search }, { headers: { "Vercel-CDN-Cache-Control": "public, s-maxage=600" } });
  } } } }) });
  for (const q of ["a", "b", "c"]) await get(app, `/api/slow?${q}=1`);   // 3 x ~430 B > 1000 B
  assert.equal(calls.n, 3);
  await get(app, "/api/slow?c=1");                                        // mới nhất còn
  assert.equal(calls.n, 3);
  await get(app, "/api/slow?a=1");                                        // cũ nhất đã bị đẩy
  assert.equal(calls.n, 4);
});

test("loadQmsBundle: KV lấy từ LEDGER_BACKUP_REDIS_* khi chưa có KV_REST_API_*, không ghi đè khi đã có", async () => {
  const env = { LEDGER_BACKUP_REDIS_URL: "https://x.upstash.io", LEDGER_BACKUP_REDIS_TOKEN: "tk" };
  await loadQmsBundle({ env, importer: async () => ({}) });
  assert.equal(env.KV_REST_API_URL, "https://x.upstash.io");
  assert.equal(env.KV_REST_API_TOKEN, "tk");
  const env2 = { KV_REST_API_URL: "https://own", KV_REST_API_TOKEN: "own", LEDGER_BACKUP_REDIS_URL: "https://x", LEDGER_BACKUP_REDIS_TOKEN: "tk" };
  await loadQmsBundle({ env: env2, importer: async () => ({}) });
  assert.equal(env2.KV_REST_API_URL, "https://own");
  const env3 = {};
  await loadQmsBundle({ env: env3, importer: async () => ({}) });
  assert.equal("KV_REST_API_URL" in env3, false);
});

// ---- Gói CSDL (đợt 2b): nạp lười, không nạp khi thiếu QMS_DATABASE_URL.
const dbRoutes = (calls) => ({ routes: { "/api/dbroute": { GET: async () => { calls.n++; return Response.json({ db: true }); } } } });

test("gói CSDL: thiếu cấu hình -> 503, KHÔNG nạp Prisma; route thường vẫn chạy và không nạp gói CSDL", async () => {
  let loaded = 0; const calls = { n: 0 };
  const app = mount({ gate: () => null, load: async () => fake(),
    extra: [{ paths: ["/api/dbroute"], ready: () => qmsDbReady({}), load: async () => { loaded++; return dbRoutes(calls); } }] });
  const r = await get(app, "/api/dbroute");
  assert.equal(r.status, 503);
  assert.match(r.body, /QMS_DATABASE_URL/);
  assert.equal(loaded, 0);
  assert.equal((await get(app, "/api/ohlcv?ticker=A")).status, 201);
  assert.equal(loaded, 0);
});

test("gói CSDL: có cấu hình -> nạp đúng một lần, gọi route; cờ tắt vẫn 404", async () => {
  let loaded = 0; const calls = { n: 0 };
  const extra = [{ paths: ["/api/dbroute"], ready: () => qmsDbReady({ QMS_DATABASE_URL: "x" }), load: async () => { loaded++; return dbRoutes(calls); } }];
  const app = mount({ gate: () => null, load: async () => fake(), extra });
  assert.equal((await get(app, "/api/dbroute")).status, 200);
  assert.equal((await get(app, "/api/dbroute")).status, 200);
  assert.equal(loaded, 1);
  const off = mount({ gate: () => ({ status: 404 }), load: async () => fake(), extra });
  assert.equal((await get(off, "/api/dbroute")).status, 404);
});

test("loadQmsDbBundle: ánh xạ QMS_DATABASE_URL -> DATABASE_URL, không ghi đè DATABASE_URL có sẵn", async () => {
  const env = { QMS_DATABASE_URL: "postgresql://ro" };
  await loadQmsDbBundle({ env, importer: async () => ({}) });
  assert.equal(env.DATABASE_URL, "postgresql://ro");
  const env2 = { DATABASE_URL: "postgresql://own", QMS_DATABASE_URL: "postgresql://ro" };
  await loadQmsDbBundle({ env: env2, importer: async () => ({}) });
  assert.equal(env2.DATABASE_URL, "postgresql://own");
  assert.equal(qmsDbReady({}) !== null, true);
  assert.equal(qmsDbReady({ QMS_DATABASE_URL: "x" }), null);
});

test("gói CSDL thật: đủ 5 route; nạp được khi có DATABASE_URL (chưa kết nối); gói thường KHÔNG chứa Prisma", async () => {
  const { readFileSync } = await import("node:fs");
  const base = readFileSync(new URL("../src/market/vendor/qmsRoutes.mjs", import.meta.url), "utf8");
  assert.equal(base.includes("PrismaClient"), false);
  const env = { DATABASE_URL: "postgresql://u:p@127.0.0.1:1/x" };
  const mod = await loadQmsDbBundle({ env, importer: () => import("../src/market/vendor/qmsRoutesDb.mjs") });
  assert.deepEqual(Object.keys(mod.routes).sort(), [...DB_ROUTES].sort());
  for (const [p, h] of Object.entries(mod.routes)) assert.equal(typeof h.GET, "function", p);
});
