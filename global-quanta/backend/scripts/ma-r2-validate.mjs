// MA-r2. Dùng: node scripts/ma-r2-validate.mjs <gq-research> --check | --run <report.json>
//   --check: chỉ số sự kiện và cổng cân bằng, KHÔNG tính lợi suất.
//   --run:   chạy kiểm định đã khoá trên bộ phát triển (≤ 2020-12-31). Vùng trượt cổng không được tính lợi suất.
import fs from "node:fs";
import crypto from "node:crypto";
import { P, prepare, extras, blockBoot, holm, weekKey } from "../src/market/structure/maR1.js";
import { P2, linesOf, fakeFactors, touches, zoneEvents, smd, balanced, tradeOf, bootDiff, romanoWolf, weekly, weekIndexes } from "../src/market/structure/maR2.js";

const PX_SHA = "40aa60967b8a12b22d2741602946936ea048a30e92461a61f1fe921c97ad1462";
const RAW_SHA = "72ec9022ee3ad9fbff44ec730af8dff3724ac20300055d7856370568e250b9be";
const [root, mode, out] = process.argv.slice(2);
if (!root || !["--check", "--run"].includes(mode) || (mode === "--run" && !out)) throw new Error("Dùng: <gq-research> --check | --run <report.json>");

const sha = (x) => crypto.createHash("sha256").update(x).digest("hex");
const stocks = [], hashes = [], rawHashes = [];
for (const f of fs.readdirSync(`${root}/pit-ohlc/px`).sort()) {
  const a = fs.readFileSync(`${root}/pit-ohlc/px/${f}`), b = fs.readFileSync(`${root}/pa-ohlcv/raw/${f}`);
  hashes.push(sha(a)); rawHashes.push(sha(b));
  const rows = JSON.parse(b).filter((r) => r[0] <= P.devEnd);
  const s = prepare(f.replace(/\.json$/, ""), JSON.parse(a), new Map(rows.map((r) => [r[0], r])));
  if (s.n <= P.history) continue;
  const vol = new Map(rows.map((r) => [r[0], r[8] || 0]));
  s.shares = s.date.map((d) => vol.get(d) ?? 0);
  stocks.push(s);
}
const data = { px: sha(hashes.join("")), raw: sha(rawHashes.join("")), files: hashes.length, used: stocks.length };
if (data.px !== PX_SHA || data.raw !== RAW_SHA) throw new Error(`Dữ liệu khác bản đã khoá: ${data.px} ${data.raw}`);

const zones = {};
for (const [name, z] of Object.entries(P2.zones)) {
  const factors = fakeFactors(stocks.length, z.u), ev = zoneEvents(stocks, z.lens, factors), m = smd(ev.real, ev.fake);
  zones[name] = { ...z, factors, ...ev, smd: m, balanced: balanced(m) };
}
if (mode === "--check") {
  console.log("dữ liệu", data);
  for (const [name, z] of Object.entries(zones)) console.log(name, "thật", z.real.length, "giả", z.fake.length, "trùng bỏ", z.overlap, "SMD", JSON.stringify(z.smd), z.balanced ? "CÂN BẰNG" : "LỆCH");
  process.exit(0);
}

// ---------------------------------------------------------------- kết quả
const eligible = new Map();
for (const s of stocks) for (let i = P.history; i < s.n; i++) if (s.elig[i]) {
  if (!eligible.has(s.date[i])) eligible.set(s.date[i], []);
  eligible.get(s.date[i]).push([s, i]);
}
const benchCache = new Map();
const bench = (d) => {
  if (!benchCache.has(d)) {
    let sum = 0, n = 0;
    for (const [s, i] of eligible.get(d)) { const t = tradeOf(s, i); if (t) { sum += t.ret; n++; } }
    benchCache.set(d, sum / n);
  }
  return benchCache.get(d);
};
function rowsOf(events, withExtras = false) {
  const rows = [];
  for (const e of events) {
    const t = tradeOf(e.s, e.i);
    if (!t) continue;
    const excess = t.ret - bench(e.date), shares = e.s.shares;
    let avg = 0;
    for (let k = e.i - 20; k < e.i; k++) avg += shares[k] / 20;
    const row = { date: e.date, sym: e.sym, y: excess / (e.s.atr[e.i] / e.s.c[e.i]), pct: excess * 100, net: excess * 100 - P2.feePct, vol: avg > 0 ? shares[e.i] / avg : null, side: e.side };
    if (withExtras) {
      const x = extras(e.s, e.i, null);
      Object.assign(row, { win: x.hit === "thang" ? 100 : 0, lose: x.hit === "thua" ? 100 : 0, mfe: x.mfe, mae: x.mae });
    }
    rows.push(row);
  }
  return rows;
}
const mean = (rows, k) => (rows.length ? rows.reduce((s, r) => s + r[k], 0) / rows.length : null);
const diff = (a, b, k) => (a.length && b.length ? mean(a, k) - mean(b, k) : null);

const report = { study: "MA-r2", runAt: new Date().toISOString(), data, zones: {} };
const kept = {};
for (const [name, z] of Object.entries(zones)) {
  const base = { confirm: z.confirm, events: { real: z.real.length, fake: z.fake.length, overlapDropped: z.overlap }, smd: z.smd, balanced: z.balanced };
  // Vùng trượt cổng (kể cả 8–21): không tính lợi suất.
  if (!z.balanced) { report.zones[name] = { ...base, verdict: z.confirm ? "CHƯA KẾT LUẬN" : "MÔ TẢ" }; continue; }
  const real = rowsOf(z.real, true), fake = rowsOf(z.fake, true);
  kept[name] = { real, fake, z };
  const years = Object.fromEntries([...new Set(real.map((r) => r.date.slice(0, 4)))].sort().map((y) => [y, diff(real.filter((r) => r.date.startsWith(y)), fake.filter((r) => r.date.startsWith(y)), "y")]));
  const half = (f) => diff(real.filter(f), fake.filter(f), "y");
  const withDup = [...fake, ...rowsOf(z.dup)];
  const sensitivity = P2.sensitivitySeeds.map((seed) => {
    const ev = zoneEvents(stocks, z.lens, fakeFactors(stocks.length, z.u, seed));
    return diff(real, rowsOf(ev.fake), "y");
  }).sort((a, b) => a - b);
  report.zones[name] = {
    ...base,
    n: { real: real.length, fake: fake.length, dates: new Set(real.map((r) => r.date)).size, stocks: new Set(real.map((r) => r.sym)).size },
    delta: bootDiff(real, fake, "y"), deltaPct: bootDiff(real, fake, "pct"), net: blockBoot(real, "net"),
    realExcessPct: mean(real, "pct"), fakeExcessPct: mean(fake, "pct"),
    halves: { first: half((r) => r.date < P2.halfSplit), second: half((r) => r.date >= P2.halfSplit) }, years,
    probability: { winReal: mean(real, "win"), winFake: mean(fake, "win"), loseReal: mean(real, "lose"), loseFake: mean(fake, "lose"), winDiff: bootDiff(real, fake, "win") },
    mfe: { real: mean(real, "mfe"), fake: mean(fake, "mfe") }, mae: { real: mean(real, "mae"), fake: mean(fake, "mae") },
    keepOverlapDelta: diff(real, withDup, "y"),
    bySide: { above: diff(real, fake.filter((r) => r.side === "tren"), "y"), below: diff(real, fake.filter((r) => r.side === "duoi"), "y") },
    factors: Object.fromEntries(stocks.map((s, i) => [s.sym, z.factors[i]])),
    sensitivity: { seeds: sensitivity.length, min: sensitivity[0], median: (sensitivity[9] + sensitivity[10]) / 2, max: sensitivity.at(-1), positive: sensitivity.filter((x) => x > 0).length },
  };
  console.log(name, "xong");
}

const confirm = Object.keys(kept).filter((n) => kept[n].z.confirm);
const allConfirm = Object.keys(P2.zones).filter((n) => P2.zones[n].confirm);
const adj = holm(allConfirm.map((n) => report.zones[n].delta?.p ?? 1));
for (const name of confirm) {
  const r = report.zones[name];
  const checks = {
    delta: r.delta.mean > 0 && r.delta.ci[0] > 0 && adj[allConfirm.indexOf(name)] <= 0.05,
    size: r.deltaPct.mean >= 0.5,
    net: r.net.mean > 0 && r.net.ci[0] > 0,
    stable: r.halves.first > 0 && r.halves.second > 0 && Object.values(r.years).filter((v) => v > 0).length >= 4,
    sample: r.n.real >= 800 && r.n.dates >= 150 && r.n.stocks >= 50,
    balance: r.balanced,
  };
  r.holmP = adj[allConfirm.indexOf(name)]; r.checks = checks;
  r.verdict = !checks.sample ? "CHƯA KẾT LUẬN" : Object.values(checks).every(Boolean) ? "ĐẠT" : "KHÔNG ĐẠT";
}
const passed = confirm.filter((n) => report.zones[n].verdict === "ĐẠT");
report.passed = passed;

if (passed.length) {
  // Chọn đường: mỗi đường so đường giả của chính nó.
  const tests = [];
  for (const name of passed) {
    const z = kept[name].z;
    for (const type of ["SMA", "EMA"]) for (const len of z.lens) {
      const ev = zoneEvents(stocks, z.lens, z.factors, (l) => l.type === type && l.len === len);
      tests.push({ zone: name, line: `${type}${len}`, a: rowsOf(ev.real), b: rowsOf(ev.fake) });
    }
  }
  const rw = romanoWolf(tests, "y");
  report.lines = tests.map((t, i) => ({ zone: t.zone, line: t.line, nReal: t.a.length, nFake: t.b.length, delta: rw[i].mean, deltaPct: diff(t.a, t.b, "pct"), pRW: rw[i].p }));
  // Phép phụ: khối lượng cạn trừ lớn (chỉ sự kiện thật của vùng đạt).
  const rows = passed.flatMap((n) => kept[n].real).filter((r) => r.vol != null);
  const dry = rows.filter((r) => r.vol <= 0.75), big = rows.filter((r) => r.vol >= 1.25);
  report.volume = { nDry: dry.length, nBig: big.length, ...bootDiff(dry, big, "y") };
}

fs.writeFileSync(out, JSON.stringify(report, null, 1));
for (const [name, r] of Object.entries(report.zones)) {
  console.log(name, r.verdict ?? "MÔ TẢ", r.delta ? `Δ ${r.delta.mean.toFixed(3)} Δ% ${r.deltaPct.mean.toFixed(3)} net% ${r.net.mean.toFixed(3)} holm ${r.holmP?.toFixed(3) ?? "-"}` : "");
}
