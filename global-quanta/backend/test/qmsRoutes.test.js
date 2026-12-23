import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createQmsRoutes, loadQmsBundle } from "../src/routes/qmsRoutes.js";
import { ROUTES } from "../scripts/qms-routes-list.mjs";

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

test("gói thật không chứa CSDL/KV/Supabase/next", async () => {
  const { readFileSync } = await import("node:fs");
  const code = readFileSync(new URL("../src/market/vendor/qmsRoutes.mjs", import.meta.url), "utf8");
  for (const bad of ["@prisma", "@supabase", "@vercel/kv", "@upstash", "from \"next/"]) assert.equal(code.includes(bad), false, bad);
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
