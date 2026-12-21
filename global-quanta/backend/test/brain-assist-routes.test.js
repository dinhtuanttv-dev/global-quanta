// Sổ công cụ tự sinh của bậc D (T-118, phương án A PR A1, FEATURE_BRAIN_ASSIST_ROUTES): 44 đường dữ liệu chỉ đọc của Gateway thành công cụ;
// tham số kiểm chặt, kết quả rút gọn có trần, công cụ riêng chỉ khi được đọc nguồn riêng và có Authorization; công tắc tắt → y như trước.
// Dữ liệu giả lập tự viết; một test dựng máy chủ HTTP cục bộ (node:http) để kiểm lời gọi nội bộ thật.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createVault } from "../src/market/brain/vault.js";
import { createAssistantTier, assistFromEnv, tabOfTool } from "../src/market/brain/assistant.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { createAuditor } from "../src/market/brain/auditor.js";
import { ROUTE_TOOLS, ROUTE_TOOL_NAMES, ROUTE_GUIDELINES, createRouteTools, buildRouteUrl, compact, fit, asOfOf, roundNum, routeTabOf, needsSymbol } from "../src/market/brain/assistantRouteTools.js";

const quiet = { warn() {}, info() {}, log() {} };
const OWNER = "u-owner";
const spec = (name) => ROUTE_TOOLS.find((t) => t.name === name);

/** fetch giả: ghi lại URL + header, trả theo bảng đường dẫn → { status, body }. */
function fakeFetch(table, seen = []) {
  return async (url, init = {}) => {
    seen.push({ url, headers: init.headers ?? {} });
    const path = new URL(url).pathname;
    const hit = table[path] ?? { status: 404, body: { error: "Không có." } };
    if (hit instanceof Error) throw hit;
    return { ok: hit.status >= 200 && hit.status < 300, status: hit.status, json: async () => hit.body };
  };
}

test("Sổ: 44 công cụ, tên không trùng, mọi đường dẫn là GET /api/..., mỗi công cụ có tab và mô tả; công cụ riêng là my_*", () => {
  assert.ok(ROUTE_TOOLS.length >= 44, `có ${ROUTE_TOOLS.length} công cụ`);
  assert.equal(new Set(ROUTE_TOOL_NAMES).size, ROUTE_TOOLS.length);
  for (const t of ROUTE_TOOLS) {
    assert.match(t.path, /^\/api\//, t.name);
    assert.ok(t.tab && t.labelVi && t.description.length > 30, t.name);
    assert.equal(Boolean(t.private), t.name.startsWith("my_"), `${t.name}: chỉ my_* là riêng`);
    assert.ok(!/force|refresh|rebuild/.test(JSON.stringify(t.query ?? {})), `${t.name}: không có tham số ép chạy lại`);
  }
  for (const g of ["ky-thuat", "dong-tien", "quet", "su-kien", "ca-nhan"]) assert.ok(ROUTE_TOOLS.some((t) => t.group === g), g);
  assert.deepEqual(routeTabOf("cycle3d_ticker"), { tab: "phan-tich-ky-thuat", labelVi: "Kỹ thuật · Cycle3D" });
  assert.deepEqual(tabOfTool("flow_pressure"), { tab: "dong-tien", labelVi: "Dòng tiền · Áp lực" });
  assert.equal(routeTabOf("elite_ticker"), null, "công cụ cũ vẫn theo bảng cũ");
  assert.equal(tabOfTool("elite_ticker").tab, "quyet-dinh");
});

test("buildRouteUrl: mã bắt buộc và kiểm dạng; danh sách mã ≤ 20; ngày YYYY-MM-DD; scope / level / days; hằng số giữ nguyên", () => {
  assert.deepEqual(buildRouteUrl(spec("cycle3d_ticker"), { symbol: "hpg" }), { url: "/api/market/cycle3d/HPG" });
  assert.ok(buildRouteUrl(spec("cycle3d_ticker"), {}).error);
  assert.ok(buildRouteUrl(spec("cycle3d_ticker"), { symbol: "../x" }).error, "không cho đường dẫn lạ");
  assert.deepEqual(buildRouteUrl(spec("elliott_ticker"), { symbol: "FPT" }), { url: "/api/market/elliott/v4/snapshots?symbol=FPT&limit=3" });
  assert.ok(buildRouteUrl(spec("elliott_ticker"), {}).error, "Elliott của một mã cần mã");
  assert.deepEqual(buildRouteUrl(spec("news"), { tickers: "hpg, fpt", days: 3 }), { url: "/api/market/news?tickers=HPG%2CFPT&days=3" });
  assert.deepEqual(buildRouteUrl(spec("news"), {}), { url: "/api/market/news" });
  assert.ok(buildRouteUrl(spec("news"), { days: 40 }).error);
  assert.ok(buildRouteUrl(spec("news"), { tickers: Array.from({ length: 21 }, (_, i) => `M${String(i).padStart(2, "0")}`).join(",") }).error);
  assert.ok(buildRouteUrl(spec("flow_pressure"), { symbol: "HPG", date: "18/12" }).error);
  assert.deepEqual(buildRouteUrl(spec("flow_pressure"), { symbol: "HPG", date: "2026-12-18" }), { url: "/api/market/flow-pressure/HPG?date=2026-12-18" });
  assert.deepEqual(buildRouteUrl(spec("matrix_overview"), { scope: "vn30" }), { url: "/api/market/trading-matrix/overview?scope=VN30" });
  assert.ok(buildRouteUrl(spec("matrix_overview"), { scope: "x" }).error);
  assert.deepEqual(buildRouteUrl(spec("volume_analysis"), { symbol: "HPG" }), { url: "/api/market/scanner/HPG/volume?detail=summary" });
  assert.deepEqual(buildRouteUrl(spec("portfolio_risk"), { tickers: "HPG,FPT" }), { url: "/api/market/portfolio-risk?symbols=HPG%2CFPT" });
  assert.deepEqual(buildRouteUrl(spec("my_ta_alerts"), {}), { url: "/api/market/ta/alerts" }, "cảnh báo riêng: mã tuỳ chọn");
  assert.equal(needsSymbol(spec("my_ta_alerts")), false);
  assert.equal(needsSymbol(spec("elliott_ledger")), true);
});

test("Rút gọn: số làm tròn, chuỗi dài cắt, mảng giữ phần đầu kèm số còn lại, quá trần thì thu nhỏ tới khi vừa", () => {
  assert.deepEqual([roundNum(1234.567), roundNum(123.456), roundNum(12.3456), roundNum(0.012345), roundNum(7)], [1235, 123.5, 12.35, 0.01235, 7]);
  const c = compact({ a: Array.from({ length: 30 }, (_, i) => i + 0.123456), s: "x".repeat(500), f: () => 1, u: undefined });
  assert.equal(c.a.length, 13); assert.equal(c.a[12], "… còn 18 mục"); assert.equal(c.a[0], 0.1235);
  assert.equal(c.s.length, 240); assert.ok(!("f" in c) && !("u" in c));
  const big = { rows: Array.from({ length: 500 }, (_, i) => ({ ticker: `M${i}`, score: i / 7, detail: { a: [1, 2, 3], note: "y".repeat(200) } })) };
  const out = fit(big);
  assert.ok(JSON.stringify(out).length <= 6000, `${JSON.stringify(out).length}`);
  assert.equal(out.rows[0].ticker, "M0");
  assert.equal(asOfOf({ asOf: "2026-12-19", x: 1 }), "2026-12-19");
  assert.equal(asOfOf({ meta: { date: "2026-12-18T09:00:00Z" } }), "2026-12-18T09:00:00Z");
  assert.equal(asOfOf({ date: "hôm nay" }), null);
});

test("createRouteTools: tắt → không công cụ; bật → công cụ chung; my_* chỉ khi privateOk + Authorization; header riêng chỉ gửi cho my_*", async () => {
  let on = false;
  const seen = [];
  const rt = createRouteTools({ enabled: () => on, baseUrl: () => "http://127.0.0.1:9", fetchImpl: fakeFetch({
    "/api/market/cycle3d/HPG": { status: 200, body: { symbol: "HPG", asOf: "2026-12-19", schools: { wyckoff: { phase: "Tích luỹ C" } }, trajectory: [1, 2, 3], history: [4] } },
    "/api/market/watchlists": { status: 200, body: { state: { lists: [{ name: "Chính", tickers: ["HPG"] }] } } },
    "/api/market/flow-pressure/HPG": { status: 503, body: { error: "Chưa có dữ liệu dòng tiền." } },
  }, seen) });
  assert.deepEqual(rt.tools({ privateOk: true, hasAuth: true }), []);
  assert.equal((await rt.exec("cycle3d_ticker", { symbol: "HPG" })).ok, false, "tắt → không chạy");
  on = true;
  const pub = rt.tools({ privateOk: true, hasAuth: false });
  assert.ok(pub.length >= 40 && pub.every((t) => !t.name.startsWith("my_")));
  assert.equal(rt.tools({ privateOk: false, hasAuth: true }).some((t) => t.name.startsWith("my_")), false, "Gemini miễn phí không thấy dữ liệu riêng");
  assert.ok(rt.tools({ privateOk: true, hasAuth: true }).some((t) => t.name === "my_watchlists"));
  assert.deepEqual(pub.find((t) => t.name === "cycle3d_ticker").input_schema.required, ["symbol"]);
  assert.match(pub.find((t) => t.name === "cycle3d_ticker").description, /Chỉ đọc\.$/);

  const r = await rt.exec("cycle3d_ticker", { symbol: "hpg" }, { authorization: "Bearer T", privateOk: true });
  assert.equal(r.ok, true); assert.equal(r.data.asOf, "2026-12-19"); assert.equal(r.data.result.schools.wyckoff.phase, "Tích luỹ C");
  assert.equal(r.data.result.trajectory, undefined, "T-125: bỏ quỹ đạo / lịch sử của Cycle3D"); assert.equal(r.data.result.history, undefined);
  assert.equal(seen[0].url, "http://127.0.0.1:9/api/market/cycle3d/HPG");
  assert.equal(seen[0].headers.authorization, undefined, "công cụ chung không mang Authorization");
  assert.equal(seen[0].headers["x-brain-assist"], "1");

  assert.equal((await rt.exec("my_watchlists", {}, { privateOk: true })).ok, false, "thiếu Authorization");
  assert.equal((await rt.exec("my_watchlists", {}, { authorization: "Bearer T", privateOk: false })).ok, false, "không được đọc nguồn riêng");
  const w = await rt.exec("my_watchlists", {}, { authorization: "Bearer T", privateOk: true });
  assert.equal(w.ok, true); assert.equal(seen.at(-1).headers.authorization, "Bearer T");
  assert.match(w.guidance.join(" "), /Dữ liệu riêng/);

  const e = await rt.exec("flow_pressure", { symbol: "HPG" });
  assert.equal(e.ok, false); assert.match(e.error, /Chưa có dữ liệu dòng tiền/);
  assert.match((await rt.exec("structure_summary", {})).error, /chưa bật hoặc chưa có dữ liệu|Không có/);
  assert.match((await rt.exec("cycle3d_ticker", {})).error, /Cần mã/);
  assert.match((await rt.exec("khong_co", {})).error, /Không có công cụ/);
});

test("createRouteTools: tab trả chậm → lỗi 'quá chậm' sau timeoutMs; lỗi mạng không ném ra ngoài", async () => {
  const slow = (url, init) => new Promise((_, rej) => { init.signal.addEventListener("abort", () => rej(new Error("aborted"))); });
  const rt = createRouteTools({ enabled: () => true, fetchImpl: slow, rules: { timeoutMs: 30, maxChars: 6000, maxArray: 12, maxKeys: 40, maxDepth: 6, maxString: 240 } });
  assert.match((await rt.exec("alpha_top20", {})).error, /quá chậm/);
  const bad = createRouteTools({ enabled: () => true, fetchImpl: async () => { throw new Error("ECONNREFUSED"); } });
  assert.match((await bad.exec("alpha_top20", {})).error, /ECONNREFUSED/);
});

test("Lời gọi nội bộ thật qua HTTP (máy chủ node:http cục bộ): đúng đường dẫn, query, JSON", async (t) => {
  const got = [];
  const srv = http.createServer((req, res) => { got.push(req.url); res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ asOf: "2026-12-19", items: [{ ticker: "HPG", score: 1.23456 }] })); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  t.after(() => srv.close());
  const rt = createRouteTools({ enabled: () => true, baseUrl: () => `http://127.0.0.1:${srv.address().port}` });
  const r = await rt.exec("news", { tickers: "HPG", days: 2 });
  assert.equal(r.ok, true);
  assert.deepEqual(got, ["/api/market/news?tickers=HPG&days=2"]);
  assert.deepEqual(r.data.result.items, [{ ticker: "HPG", score: 1.23 }]);
});

test("createAssistantTools: công tắc tắt → danh sách công cụ y như không có sổ; bật → thêm công cụ + lời dặn; exec đi đúng nhánh", async () => {
  const vault = createVault();
  const base = await createAssistantTools({ getVault: () => vault, today: () => "2026-12-21" }).build({ privateOk: true });
  let on = false;
  const seen = [];
  const routes = createRouteTools({ enabled: () => on, fetchImpl: fakeFetch({ "/api/market/alpha/top20": { status: 200, body: { asOf: "2026-12-19", top: [{ ticker: "HPG" }] } } }, seen) });
  const kit = createAssistantTools({ getVault: () => vault, today: () => "2026-12-21", routes });
  const off = await kit.build({ privateOk: true, authorization: "Bearer T" });
  assert.deepEqual(off.tools.map((x) => x.name), base.tools.map((x) => x.name));
  assert.equal(off.guidelines.includes(ROUTE_GUIDELINES), false);
  on = true;
  const k = await kit.build({ privateOk: true, authorization: "Bearer T" });
  assert.ok(k.tools.length >= base.tools.length + 40);
  assert.ok(k.tools.some((x) => x.name === "my_watchlists"));
  assert.ok(k.guidelines.includes(ROUTE_GUIDELINES));
  const r = await k.exec("alpha_top20", {});
  assert.equal(r.ok, true); assert.equal(seen.length, 1);
  const noAuth = await kit.build({ privateOk: true });
  assert.equal(noAuth.tools.some((x) => x.name.startsWith("my_")), false);
});

test("Bậc D: Claude gọi cycle3d_ticker, câu trả lời trỏ nguồn tab Kỹ thuật kèm ngày; Authorization đi tới công cụ riêng", async () => {
  const vault = createVault();
  const seen = [];
  const routes = createRouteTools({ enabled: () => true, fetchImpl: fakeFetch({
    "/api/market/cycle3d/HPG": { status: 200, body: { symbol: "HPG", asOf: "2026-12-19", consensus: { agree: 3, total: 5 } } },
    "/api/market/watchlists": { status: 200, body: { state: { lists: [{ name: "Chính", tickers: ["HPG", "FPT"] }] } } },
  }, seen) });
  const tools = createAssistantTools({ getVault: () => vault, today: () => "2026-12-21", routes });
  let i = 0;
  const script = [
    { calls: [{ name: "cycle3d_ticker", args: { symbol: "HPG" } }, { name: "my_watchlists", args: {} }] },
    { text: "Cycle3D của HPG có 3 trên 5 trường phái cùng hướng [1]. HPG nằm trong danh sách Chính của bạn [2]." },
  ];
  const claude = { stream(params) {
    const step = script[i++]; let cb = null;
    return { on(ev, f) { if (ev === "text") cb = f; return this; }, async finalMessage() {
      if (step.calls) return { stop_reason: "tool_use", model: "claude-test", content: step.calls.map((c, k) => ({ type: "tool_use", id: `t${i}${k}`, name: c.name, input: c.args })) };
      cb?.(step.text); return { stop_reason: "end_turn", model: "claude-test", content: [{ type: "text", text: step.text }] };
    } };
  } };
  const d = createAssistantTier({ enabled: () => true, owners: () => [OWNER], tools, config: assistFromEnv({ BRAIN_ASSIST_PROVIDERS: "claude" }), auditor: createAuditor(), log: quiet,
    hasClaude: () => true, claudeApi: async () => claude, todayVn: () => "2026-12-21" });
  const r = await d.run({ question: "HPG Cycle3D nói gì, có trong danh sách của tôi không?", userId: OWNER, authorization: "Bearer OWNER" });
  assert.equal(r.provider, "claude");
  assert.match(r.text, /3 trên 5 trường phái cùng hướng \[1\]/);
  assert.equal(r.sources[0].kind, "tab"); assert.equal(r.sources[0].tab, "phan-tich-ky-thuat"); assert.equal(r.sources[0].asOf, "2026-12-19");
  assert.match(r.sources[0].labelVi, /Kỹ thuật · Cycle3D/);
  assert.equal(seen.find((s) => s.url.endsWith("/watchlists")).headers.authorization, "Bearer OWNER");
});
