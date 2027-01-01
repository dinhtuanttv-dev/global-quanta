import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { createSupabaseStore } from "../src/market/store/supabaseStore.js";
import { createAuthService } from "../src/auth/authService.js";
import { createScheduler } from "../src/market/scheduler.js";
import { createFinder, finderSchedule } from "../src/market/patternFinder/service.js";
import { mountFinder } from "../src/market/patternFinder/routes.js";
import { sample, templates } from "../src/market/patternFinder/engine.js";
import { isSessionDate } from "../src/market/calendar.js";
import { exchangeClosures } from "../src/market/patternFinder/sessions.js";
const days = [];
for (let i = 0; days.length < 130; i++) {
  const d = new Date(Date.UTC(2025, 2, 3 + i)).toISOString().slice(0, 10);
  if (isSessionDate(d) && !exchangeClosures.includes(d)) days.push(d);
}
const query = {
  preset: "vcp",
  window: 63,
  mode: "advanced",
  where: "now",
  min: 65,
  filters: ["rvol"],
  logic: "all",
};
const quiet = { info() {}, warn() {}, error() {} };
function fixture(end = 128, missing = false) {
  const shape = sample(templates.vcp, 63);
  const bars = days.slice(0, end + 1).map((date, i) => {
    const close = 100 + 30 * (shape[i - end + 62] ?? 0);
    return {
      date,
      open: close,
      close,
      high: close + 1,
      low: close - 1,
      volume: i === end ? (missing ? null : 300) : 100,
    };
  });
  return { universe: [{ ticker: "AAA" }], benchBars: bars, seriesOf: new Map([["AAA", bars]]) };
}
test("HTTP, two authenticated users, worker, persisted KV contract, restart and controls", async (t) => {
  // No remote calls. Only a local PostgREST transport is substituted.
  process.env.SUPABASE_URL = "https://fixture.invalid";
  process.env.SUPABASE_SECRET_KEY = randomUUID();
  const db = new Map();
  const fetchImpl = async (url, { method, body }) => {
    const u = new URL(url);
    assert.equal(u.hostname, "fixture.invalid");
    assert.equal(u.pathname, "/rest/v1/market_kv");
    if (method === "POST") {
      for (const row of JSON.parse(body)) db.set(row.key, row);
      return new Response(null, { status: 204 });
    }
    const k = u.searchParams.get("key");
    if (k.startsWith("like.")) {
      assert.equal(k, "like.pf1:saved:*");
      return Response.json([...db.keys()].map((key) => ({ key })));
    }
    const item = db.get(k.slice(3));
    return Response.json(item ? [item] : []);
  };
  const features = { finderAdvanced: true, finderHistory: true, finderWatch: true };
  const boot = () =>
    createFinder({
      features,
      day: () => days[128],
      load: async () => fixture(),
      store: createSupabaseStore({ fetchImpl, meter: null, log: quiet }),
    });
  const rt = { features, finder: boot() };
  const auth = createAuthService({ store: createMemoryStore(), log: quiet });
  async function login(email) {
    const password = randomUUID() + "A9!";
    await auth.createUser({ email, password });
    return (await auth.login({ email, password, ip: "127.0.0.1" })).access_token;
  }
  const a = await login("a@example.org"),
    b = await login("b@example.org");
  const app = express();
  app.use(express.json());
  mountFinder(
    app,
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
  const server = app.listen(0, "127.0.0.1");
  t.after(() => {
    rt.finder?.close();
    server.close();
  });
  await new Promise((resolve) => server.once("listening", resolve));
  async function call(path, user, body, status = 200) {
    const res = await fetch("http://127.0.0.1:" + server.address().port + "/pattern-finder/" + path, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(user ? { authorization: "Bearer " + user } : {}) },
      body: JSON.stringify(body),
    });
    const value = await res.json();
    assert.equal(res.status, status, path + " " + (value.error ?? ""));
    assert.match(res.headers.get("cache-control"), /no-store/);
    return value;
  }
  await call("search", null, query, 401);
  await call("catalog", null, {}, 401);
  await call("saved", null, undefined, 401);
  await call("search", a, { ...query, window: 3 }, 400);
  assert.equal((await call("catalog", a, {})).groups.length, 15);
  const result = await call("search", a, query);
  assert.equal(result.total, 1);
  assert.ok(!("all" in result));
  const [item] = await call("saved", a, { name: "watch", watch: true, query });
  assert.deepEqual(await call("saved", b), []);
  await call("saved", b, { remove: item.id });
  rt.finder.close();
  rt.finder = boot();
  features.finderAdvanced = false;
  await call("search", a, query, 403);
  assert.equal((await rt.finder.refresh()).updated, 0);
  features.finderAdvanced = true;
  assert.equal((await rt.finder.refresh()).updated, 1);
  const [watched] = await call("saved", a);
  assert.equal(watched.baseline, true);
  assert.deepEqual(watched.events, []);
  assert.equal((await call("saved", a, { toggle: item.id, enabled: false }))[0].watch, false);
  assert.deepEqual(await call("saved", a, { remove: item.id }), []);
  rt.finder.close();
  rt.finder = null;
  await call("status", null, undefined, 404);
});
test("16:35 and 17:20 scheduler, two sessions, delayed volume and no duplicate changes", async (t) => {
  let end = 128,
    missing = false;
  const finder = createFinder({
    store: createMemoryStore(),
    day: () => days[end],
    load: async ({ asOf }) => {
      if (end === 129 && !missing) assert.equal(asOf, days[129]);
      return fixture(end, missing);
    },
  });
  t.after(() => finder.close());
  await finder.save("owner", { name: "sample", watch: true, query });
  let clock, pending;
  const invoke = () => (pending = finder.refresh());
  const scheduler = createScheduler(
    { refreshFinder: invoke, retryFinder: invoke },
    { extraSchedule: finderSchedule, now: () => clock, log: quiet },
  );
  async function tick(time) {
    clock = Date.parse(days[end] + "T" + time + ":00+07:00");
    pending = null;
    scheduler.tick();
    for (let i = 0; !pending && i < 15; i++) await new Promise((r) => setImmediate(r));
    assert.ok(pending);
    await pending;
    return (await finder.saved("owner"))[0];
  }
  assert.equal((await tick("16:35")).matches.length, 1);
  await tick("17:20");
  end++;
  missing = true;
  const delayed = await tick("16:35");
  assert.equal(delayed.pending, 1);
  assert.equal(delayed.asOf, days[128]);
  assert.equal(delayed.matches.length, 1);
  missing = false;
  const recovered = await tick("17:20");
  assert.equal(recovered.pending, 0);
  assert.equal(recovered.asOf, days[129]);
  assert.deepEqual(recovered.events, []);
  assert.equal((await finder.refresh()).updated, 0);
});
