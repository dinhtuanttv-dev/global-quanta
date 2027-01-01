import { recoverMarket } from "../backend/src/market/patternFinder/recovery.js";
// PF-01. Replay a read-only capture through the PF worker and an isolated loopback Gateway.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createFinder } from "../backend/src/market/patternFinder/service.js";
import { mountFinder } from "../backend/src/market/patternFinder/routes.js";
import { createAuthService } from "../backend/src/auth/authService.js";
import { createMemoryStore } from "../backend/src/market/store/memoryStore.js";
import { sessions } from "../backend/src/market/patternFinder/sessions.js";
import { templates, rules } from "../backend/src/market/patternFinder/engine.js";
const express = createRequire(new URL("../backend/package.json", import.meta.url))("express");
const file = process.argv[2];
assert.match(file, /^tests\/pf-market-\d{4}-\d{2}-\d{2}-\d+\.log$/);
const [header, bench, ...rows] = (await readFile(file, "utf8")).trim().split("\n").map(JSON.parse);
const { day } = header,
  preview = process.argv.includes("--preview");
const end = rows.at(-1)?.finished ? rows.pop() : {};
if (preview) rows.splice(0, rows.length, ...rows.filter((r) => !r.error));
const universe = preview ? header.universe.filter((u) => rows.some((x) => x.ticker === u.ticker)) : header.universe;
if (!preview) assert.ok(end.finished);
assert.equal(bench.basis, "INDEX_POINTS");
assert.equal(bench.ticker, "VNINDEX");
assert.equal(bench.stale, false);
assert.deepEqual(
  rows.map((r) => r.ticker),
  universe.map((x) => x.ticker),
);
const dates = bench.bars.filter((b) => b.date <= day && !b.partial).map((b) => b.date);
const calendar = sessions(dates, day);
const gaps = calendar.filter((d) => !dates.includes(d));
const tradable = rows.filter((r) => !r.error && !r.stale && r.asOf === day && r.basis === "ADJUSTED_CUMULATIVE");
let seriesOf = new Map(tradable.map((r) => [r.ticker, r.bars.filter((b) => !b.partial && b.date <= day)]));
const stale = universe.filter((u) => seriesOf.get(u.ticker)?.at(-1)?.date !== day).map((u) => u.ticker);
const countBy = (a, key) =>
  a.reduce((o, x) => {
    const k = x[key] ?? "n/a";
    o[k] = (o[k] ?? 0) + 1;
    return o;
  }, {});
console.log(
  "INPUT",
  JSON.stringify({
    day,
    universe: universe.length,
    exchanges: countBy(universe, "exchange"),
    basis: countBy(rows, "basis"),
    source: countBy(rows, "source"),
    adjusted: seriesOf.size,
    stale,
    gaps,
    warningSymbols: tradable.filter((r) => r.warnings).length,
    repairSymbols: tradable.filter((r) => r.repairs).length,
    controls: end.controls?.length,
  }),
);
for (const c of end.controls ?? []) {
  const last = seriesOf.get(c.ticker)?.at(-1);
  assert.ok(last, c.ticker);
  assert.equal(c.date, last.date);
  assert.equal(c.close, last.close, c.ticker);
  assert.equal(c.volume, last.volume, c.ticker);
}
const store = createMemoryStore(),
  auth = createAuthService({ store, log: { info() {}, warn() {}, error() {} } });
async function login(email) {
  const password = randomUUID() + "P9!";
  await auth.createUser({ email, password });
  return (await auth.login({ email, password, ip: "127.0.0.1" })).access_token;
}
const owner = await login("market-check@example.org"),
  other = await login("second-check@example.org");
const raw = { universe, benchBars: bench.bars, seriesOf };
const load = async () => raw;
const controls = JSON.parse(await readFile("tests/pf-controls-" + day + ".log", "utf8"));
const sourceMap = new Map(controls.checks.map((x) => [x.code, x.other]));
const recovery = async (symbol) => sourceMap.get(symbol) ?? [];
const old = new Map(controls.before.map((x) => [x.code, x.floor])),
  current = new Map(controls.after.map((x) => [x.code, x.floor]));
const moved = new Set(
  universe.filter((x) => old.get(x.ticker) === "HNX" && current.get(x.ticker) === "HOSE").map((x) => x.ticker),
);
assert.equal(moved.size, 33);
for (const u of universe) assert.equal(u.exchange, current.get(u.ticker));
const forTicker = (s) =>
  moved.has(s) ? calendar.filter((t) => t !== "2026-12-24" && t !== "2026-12-25") : calendar;
const fixed = await recoverMarket(raw, day, recovery);
seriesOf = fixed.seriesOf;
console.log(
  "EXCHANGES",
  universe.length,
  moved.size,
  "RECOVERY",
  fixed.audit.added.length,
  fixed.audit.zero.length,
  fixed.audit.unconfirmed.length,
  fixed.audit.unavailable.length,
);
assert.equal(fixed.audit.unavailable.length, 0);
assert.ok(fixed.audit.zero.includes("TIN@2026-11-19")); // 12 cổ phiếu: lô lẻ, không tạo nến sàn
assert.ok(fixed.audit.added.includes("VGR@2026-10-12"));
const features = {
  finderWatch: true,
  finderHistory: true,
  finderAdvanced: true,
  finderImage: true,
  patternFinder: true,
};
let cutoff = day;
const boot = () => createFinder({ store, features, load, recovery, day: () => cutoff });
const rt = { features, finder: boot() };
const app = express();
app.use(express.json());
const router = express.Router();
mountFinder(
  router,
  () => rt,
  (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (e) {
      res.status(e.statusCode ?? 500).json({ error: e.message });
    }
  },
  async (h) => (await auth.verifyAccess(h)).userId,
);
app.use("/api/market", router);
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
async function api(path, body, user = owner) {
  const r = await fetch(origin + "/api/market/pattern-finder/" + path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", authorization: "Bearer " + user },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
  const value = await r.json();
  assert.equal(r.status, 200, path + " " + (value.error ?? ""));
  return value;
}
const q = { window: 63, logic: "all", where: "now", filters: [], preset: "vcp", mode: "original", min: 65 };
const verified = new Set();
function verify(r, n, history = false) {
  assert.equal(r.asOf, day);
  assert.equal(r.scanned + r.skipped, universe.length);
  let prev = 101;
  for (const row of r.rows) {
    const bars = seriesOf.get(row.symbol),
      i = bars.findIndex((b) => b.date === row.end);
    assert.ok(i >= n - 1);
    assert.equal(row.start, bars[i - n + 1].date);
    if (!history) assert.equal(row.end, day);
    assert.equal(row.price, bars[i].close);
    assert.equal(row.bars.length, n);
    assert.ok(row.score <= prev && row.score >= 0 && row.score <= 100);
    prev = row.score;
    if (!r.near) assert.ok(!row.reasons.length && row.score >= q.min);
    for (const f of row.future.filter(Boolean)) {
      const cal = forTicker(row.symbol);
      const date = cal[cal.indexOf(row.end) + f.h];
      const next = bars.find((b) => b.date === date);
      assert.ok(next);
      assert.ok(Math.abs(next.close / row.price - 1 - f.ret) < 1e-10);
      verified.add(row.symbol + date);
    }
  }
}
try {
  const t = performance.now(),
    lib = await api("catalog", { scope: null });
  assert.equal(lib.groups.length, 15);
  assert.equal(lib.asOf, day);
  console.log(
    "CATALOG",
    Math.round(performance.now() - t),
    lib.groups.map((g) => g.id + "=" + g.rows.length + "/" + g.eligible).join(" "),
  );
  for (const g of lib.groups)
    for (const x of g.rows) {
      assert.ok(x.trace.length >= g.n);
      assert.equal(x.trace.at(-1), seriesOf.get(x.symbol).at(-1).close);
    }
  const t1 = performance.now(),
    hits = {};
  for (const preset of Object.keys(templates)) {
    const r = await api("search", { ...q, preset });
    verify(r, 63);
    hits[preset] = r.total;
    if (preset === "vcp")
      for (const x of r.rows.filter((x) => !x.reasons.length))
        assert.ok(x.depths.every((d, i) => d > 0 && (!i || d < x.depths[i - 1])));
  }
  console.log("PRESETS", Math.round(performance.now() - t1), JSON.stringify(hits));
  for (const window of [21, 63, 126, 252]) {
    const r = await api("search", { ...q, window, preset: "up", mode: "advanced" });
    verify(r, window);
    const eligible = [];
    for (const [symbol, bars] of seriesOf) {
      const needed = forTicker(symbol).slice(-window),
        sequence = bars.slice(-window);
      if (
        sequence.length === window &&
        sequence.every(
          (b, i) =>
            b.date === needed[i] &&
            b.high >= Math.max(b.close, b.open) &&
            b.low <= Math.min(b.close, b.open) &&
            b.low > 0,
        )
      )
        eligible.push(symbol);
    }
    assert.equal(r.recovery.added, fixed.audit.added.length);
    assert.equal(eligible.length, r.scanned, "independent coverage " + window);
    if (window === 63)
      console.log(
        "EXCLUDED",
        universe
          .filter((u) => !eligible.includes(u.ticker))
          .map((u) => u.ticker)
          .join(","),
      );
    console.log("WINDOW", window, r.scanned, r.skipped, r.total, r.pending.length);
  }
  for (const id of rules) {
    const r = await api("search", { ...q, preset: "up", filters: [id] });
    verify(r, 63);
    for (const x of r.rows) assert.equal(x.checks[id], "PASS");
  }
  const source = await api("search", { ...q, preset: undefined, symbol: "FPT" });
  assert.equal(source.sourceEnd, day);
  assert.ok(!source.rows.some((x) => x.symbol === "FPT"));
  const hist = { ...q, where: "history", mode: "advanced", preset: "up" };
  const t2 = performance.now(),
    h = await api("search", hist),
    t3 = performance.now(),
    cached = await api("search", hist),
    t4 = performance.now();
  verify(h, 63, true);
  assert.deepEqual(cached, h);
  assert.ok(verified.size > 0);
  console.log(
    "HISTORY",
    h.windows,
    h.total,
    verified.size,
    Math.round(t3 - t2),
    Math.round(t4 - t3),
    "ms",
    Math.round(process.memoryUsage().rss / 1048576),
    "MiB RSS",
  );
  if (process.argv.includes("--pro")) {
    const enhanced = await api("search", { ...hist, proOptions: {} });
    assert.deepEqual(enhanced.rows.map(x => [x.symbol,x.score,x.end]), h.rows.map(x => [x.symbol,x.score,x.end]));
    const benchmark = new Map(bench.bars.map(x => [x.date, x.close]));
    let comparisons = 0;
    for (const x of enhanced.rows) {
      const candles = seriesOf.get(x.symbol);
      const i = candles.findIndex(b => b.date === x.end);
      for (const [j,n] of [5,10,20,60].entries()) {
        if (!x.future[j]) { assert.equal(x["excess"+n],null); continue; }
        const end = candles[i+n], start = candles[i];
        const diff = end.close / start.close - benchmark.get(end.date) / benchmark.get(start.date);
        assert.ok(Math.abs(diff-x["excess"+n])<1e-10);
        comparisons++;
      }
    }
    assert.ok(comparisons>0);
    for (const x of enhanced.rows) assert.equal(!!x.fan, x.end === day && enhanced.fanFound >= enhanced.fanNeed);
    let fans = 0;
    for (const preset of Object.keys(templates)) {
      const live = await api("search", { ...q, preset, mode: "advanced", proOptions: { multiScale: true } });
      if (live.near) continue;
      for (const x of live.rows) {
        assert.equal(x.end, day);
        if (!x.fan) continue;
        fans++;
        assert.ok(x.fan.count >= 8 && x.fan.horizons.length === 20 && x.fan.p25.every((v, i) => v <= x.fan.p50[i] && x.fan.p50[i] <= x.fan.p75[i]));
      }
    }
    assert.ok(fans > 0);
    const multi = await api("search", {...hist, preset:"vcp", proOptions:{multiScale:true,volumeWeight:.2}});
    assert.ok(multi.windows>h.windows);
    for(const x of multi.rows) {
      assert.ok([47,63,79].includes(x.matchedWindow));
      assert.equal(x.bars.length,x.matchedWindow);
      if(x.volScore!=null) assert.ok(Math.abs(x.score-.8*x.priceScore-.2*x.volScore)<1e-9);
    }
    console.log("PRO",comparisons,"paired excess returns",fans,"live fans",multi.windows,"windows");
  }
  const name = Object.keys(hits).sort((a, b) => hits[b] - hits[a])[0];
  assert.ok(hits[name] > 0);
  cutoff = calendar.at(-2);
  const [item] = await api("saved", { query: { ...q, preset: name }, watch: true, name: "P3" });
  assert.deepEqual(await api("saved", undefined, other), []);
  assert.equal((await rt.finder.refresh()).updated, 1);
  const [prior] = await api("saved");
  assert.equal(prior.asOf, cutoff);
  cutoff = day;
  const status = await rt.finder.refresh();
  const [tracked] = await api("saved");
  console.log(
    "WATCH",
    name,
    prior.asOf,
    prior.matches.length,
    tracked.attempt,
    tracked.matches.length,
    tracked.pending,
    tracked.events.length,
  );
  if (tracked.pending) {
    assert.equal(tracked.asOf, prior.asOf);
    assert.equal(status.updated, 0);
  } else {
    assert.equal(tracked.asOf, day);
    assert.equal(tracked.matches.length, hits[name]);
  }
  rt.finder.close();
  rt.finder = boot();
  assert.equal((await api("saved"))[0].id, item.id);
  assert.equal((await rt.finder.refresh()).updated, 0);
  await api("saved", { remove: item.id });
  if(process.argv.includes("--full-app")){
    const {fullApp}=await import("./patternFinderFullApp.mjs");
    await fullApp({app,origin,express,features,auth,day,bench,seriesOf});
  }
  if (process.argv.includes("--browser")) {
    const { runBrowser } = await import("./patternFinderMarketUI.mjs");
    await runBrowser(app, origin, owner, day, hits, lib, name);
  }
  assert.equal(gaps.length, 0);
  if (!preview) {
    assert.equal(end.errors, 0);
    assert.equal(end.controls?.length, 4);
  }
  assert.equal(seriesOf.size, universe.length);
  console.log(
    preview ? "PREVIEW ONLY" : "PASS",
    day,
    rules.length,
    "filters, account isolation, refresh and service restart",
  );
} finally {
  rt.finder.close();
  server.close();
}
