// PF-01: release probes. In-memory market and store, no external requests.
import {
  prepare,
  sample,
  match,
  templates,
  evaluate,
  indicators,
} from "../backend/src/market/patternFinder/engine.js";
import { indexMarket, search } from "../backend/src/market/patternFinder/search.js";
import { createFinder } from "../backend/src/market/patternFinder/service.js";
import { createMemoryStore } from "../backend/src/market/store/memoryStore.js";
import { isSessionDate } from "../backend/src/market/calendar.js";
import { exchangeClosures } from "../backend/src/market/patternFinder/sessions.js";

const dates = [];
for (let i = 0; dates.length < 150; i++) {
  const day = new Date(Date.UTC(2025, 2, 3 + i)).toISOString().slice(0, 10);
  if (isSessionDate(day) && !exchangeClosures.includes(day)) dates.push(day);
}
const query = { window: 63, preset: "vcp", where: "now", mode: "original", filters: [], logic: "all", min: 65 };
const prices = sample(templates.vcp, 63).map((x) => 100 + 30 * x);
function market(values, calendar) {
  const bars = values.map((close, i) => ({
    date: calendar[i],
    close,
    open: close,
    high: close + 1,
    low: close - 1,
    volume: 100,
  }));
  return { universe: [{ ticker: "AAA" }], benchBars: bars, seriesOf: new Map([["AAA", bars]]) };
}
function gate(id, ok, detail) {
  console.log(id, ok ? "PASS" : "BLOCK", JSON.stringify(detail));
  if (!ok) process.exitCode = 1;
}

const spike = [...prices];
for (let j = 47; j <= 53; j++) spike[j] = Math.min(spike[j], 109 + 6 * Math.abs(j - 50));
const hit = match(prepare(templates.vcp), spike, "original", "vcp");
const advanced = match(prepare(templates.vcp), spike, "advanced", "vcp");
gate(
  "VCP",
  [hit, advanced].every((x) => !x || x.reasons.length > 0 || x.score < query.min),
  {
    observed: 1 - spike[50] / spike[45],
    hit,
    advancedScore: advanced?.score,
  },
);

const missing = market(prices, dates);
missing.benchBars.at(-1).volume = null;
const check = evaluate(["rvol"], missing.benchBars, 62, indicators(missing.benchBars));
const store = createMemoryStore();
await store.setKv("pf1:saved:a", [
  { id: "v", name: "probe", query: { ...query, filters: ["rvol"] }, watch: true, matches: [["AAA", 88]] },
]);
const finder = createFinder({ store, day: () => dates[62], load: async () => missing });
try {
  try {
    await finder.refresh();
  } catch (e) {
    if (e.statusCode !== 503) throw e;
  }
  const [row] = await finder.saved("a");
  gate(
    "WATCH",
    row.matches.some(([symbol]) => symbol === "AAA") && !row.events?.some((e) => e.type === "NO_LONGER_MATCHED"),
    { check, events: row.events },
  );
} finally {
  finder.close();
}

const calendar = dates.filter((_, i) => i !== 66);
const history = market([...prices, ...Array(65).fill(130)], calendar);
const r = search(indexMarket(history, calendar[127]), { ...query, where: "history" });
const best = r.rows.find((x) => x.end === dates[62]);
gate("CALENDAR", !!best && !best.future.some(Boolean), {
  end: best?.end,
  missing: dates[66],
  returned: best?.future.map((x) => x?.h),
});

const double = sample(templates.double, 63).map((x) => 100 + 30 * x);
const weak = double.map((x, i) => (i > 31 ? Math.max(111, x) : x));
console.log("INFO quick preset only", {
  low1: Math.min(...weak.slice(0, 31)),
  low2: Math.min(...weak.slice(32)),
  score: match(prepare(templates.double), weak, "original", "double")?.score,
});
