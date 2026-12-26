// MA-r1. Dùng: node scripts/ma-r1-validate.mjs <gq-research> --check | --run <report.json>
//   --check: chỉ ghép đối chứng và đo độ cân bằng, KHÔNG tính lợi suất hay xác suất.
//   --run:   kiểm định trên bộ phát triển (≤ 2020-12-31). Dữ liệu sau đó không được nạp.
import fs from "node:fs";
import crypto from "node:crypto";
import { P, prepare, zoneScan, featuresAt, dayStats, matchControls, trade, extras, blockBoot, holm, balance, matchingOk } from "../src/market/structure/maR1.js";

const PX_SHA = "40aa60967b8a12b22d2741602946936ea048a30e92461a61f1fe921c97ad1462";
const [root, mode, out] = process.argv.slice(2);
if (!root || !["--check", "--run"].includes(mode) || (mode === "--run" && !out)) throw new Error("Dùng: <gq-research> --check | --run <report.json>");

const sha = (x) => crypto.createHash("sha256").update(x).digest("hex");
const load = () => {
  const stocks = [], hashes = [], rawHashes = [];
  for (const f of fs.readdirSync(`${root}/pit-ohlc/px`).sort()) {
    const a = fs.readFileSync(`${root}/pit-ohlc/px/${f}`), b = fs.readFileSync(`${root}/pa-ohlcv/raw/${f}`);
    hashes.push(sha(a)); rawHashes.push(sha(b));
    const raw = new Map(JSON.parse(b).filter((r) => r[0] <= P.devEnd).map((r) => [r[0], r]));
    const s = prepare(f.replace(/\.json$/, ""), JSON.parse(a), raw);
    if (s.n > P.history) stocks.push(s);
  }
  const data = { px: sha(hashes.join("")), raw: sha(rawHashes.join("")), files: hashes.length, used: stocks.length };
  if (data.px !== PX_SHA) throw new Error(`Dữ liệu px khác bản đã khoá: ${data.px}`);
  return { stocks, data };
};

const { stocks, data } = load();
// Tập đủ điều kiện theo ngày (chung cho mọi vùng)
const days = new Map();
for (const s of stocks) for (let i = P.history; i < s.n; i++) if (s.elig[i]) {
  if (!days.has(s.date[i])) days.set(s.date[i], []);
  days.get(s.date[i]).push({ sym: s.sym, s, i, f: featuresAt(s, i) });
}
const stats = new Map([...days].map(([d, rows]) => [d, dayStats(rows.map((r) => r.f))]));

/** Ghép cặp một vùng. Không đụng tới giá sau ngày t. */
function matchZone(lens, opts) {
  const scans = new Map(stocks.map((s) => [s.sym, zoneScan(s, lens, opts)]));
  const free = new Map([...days].map(([d, rows]) => [d, rows.filter((r) => !scans.get(r.sym).near[r.i])]));
  const events = [];
  for (const s of stocks) {
    const list = scans.get(s.sym).events;
    list.forEach((e, k) => {
      const d = s.date[e.i], ev = { sym: s.sym, s, i: e.i, date: d, level: e.level, f: featuresAt(s, e.i) };
      ev.touchNo = list.slice(0, k).filter((x) => e.i - x.i <= 60).length + 1;
      ev.controls = matchControls(ev, free.get(d), stats.get(d));
      events.push(ev);
    });
  }
  const ok = events.filter((e) => e.controls.length >= P.minControls);
  const matching = {
    events: events.length, matched: ok.length, dropped: events.length ? 1 - ok.length / events.length : 1,
    dates: new Set(ok.map((e) => e.date)).size, stocks: new Set(ok.map((e) => e.sym)).size,
    smd: ok.length ? balance(ok.map((e) => ({ event: e.f, controls: e.controls.map((c) => c.f) }))) : {},
  };
  return { ok, matching };
}

if (mode === "--check") {
  console.log("dữ liệu", data);
  for (const [zone, lens] of Object.entries(P.zones)) {
    const { matching } = matchZone(lens);
    console.log(zone, JSON.stringify(matching), matchingOk(matching) ? "ĐẠT ghép cặp" : "KHÔNG ĐẠT ghép cặp");
  }
  process.exit(0);
}

const benchCache = new Map();
const benchmark = (d) => {
  if (!benchCache.has(d)) {
    let sum = 0, n = 0;
    for (const r of days.get(d)) { const t = trade(r.s, r.i); if (t) { sum += t.ret; n++; } }
    benchCache.set(d, n ? sum / n : null);
  }
  return benchCache.get(d);
};

// Bối cảnh thị trường và hạng trong ngày cho các lát mô tả
const vni = JSON.parse(fs.readFileSync(`${root}/pit-ohlc/VNINDEX.json`)).filter((r) => r[0] <= P.devEnd);
const regime = new Map();
{
  const c = vni.map((r) => r[4]), ma = c.map((_, i) => (i >= 199 ? c.slice(i - 199, i + 1).reduce((a, b) => a + b, 0) / 200 : null));
  vni.forEach((r, i) => { if (ma[i - 20] != null) regime.set(r[0], c[i] > ma[i] && ma[i] > ma[i - 20] ? "tang" : c[i] < ma[i] && ma[i] < ma[i - 20] ? "giam" : "di-ngang"); });
}
const ranks = new Map([...days].map(([d, rows]) => [d, {
  atr: new Map([...rows].sort((a, b) => a.f[5] - b.f[5]).map((r, k) => [r.sym, ["thap", "vua", "cao"][Math.floor((3 * k) / rows.length)]])),
  size: new Map([...rows].sort((a, b) => b.f[6] - a.f[6]).map((r, k) => [r.sym, k < 30 ? "top30" : k < 100 ? "31-100" : "con-lai"])),
}]));

function outcomes(ok) {
  const rows = [], skipped = { eventUnfilled: 0, controlsUnfilled: 0 };
  for (const e of ok) {
    const t = trade(e.s, e.i);
    if (!t) { skipped.eventUnfilled++; continue; }
    const ctrl = e.controls.map((c) => ({ c, t: trade(c.s, c.i) })).filter((x) => x.t);
    if (ctrl.length < P.minControls) { skipped.controlsUnfilled++; continue; }
    const rc = ctrl.reduce((s, x) => s + x.t.ret, 0) / ctrl.length, bench = benchmark(e.date);
    const x = extras(e.s, e.i, e.level), cx = ctrl.map((y) => extras(y.c.s, y.c.i, null));
    const vol = e.s.value[e.i] > 0 ? e.s.value[e.i] / e.s.value20[e.i] : null;
    rows.push({
      date: e.date, sym: e.sym, touchNo: Math.min(e.touchNo, 3), vol,
      x: (t.ret - rc) / (e.s.atr[e.i] / e.s.c[e.i]), pct: (t.ret - rc) * 100, net: (t.ret - bench) * 100 - P.feePct,
      win: x.hit === "thang" ? 100 : 0, lose: x.hit === "thua" ? 100 : 0,
      dWin: ((x.hit === "thang" ? 1 : 0) - cx.filter((y) => y.hit === "thang").length / cx.length) * 100,
      mfe: x.mfe, mae: x.mae, reclaim: x.reclaim ? 100 : 0,
      atrGroup: ranks.get(e.date).atr.get(e.sym), sizeGroup: ranks.get(e.date).size.get(e.sym), regime: regime.get(e.date) ?? "khong-ro",
    });
  }
  return { rows, skipped };
}

const mean = (rows, k) => (rows.length ? rows.reduce((s, r) => s + r[k], 0) / rows.length : null);
const slice = (rows, key) => Object.fromEntries([...new Set(rows.map((r) => r[key]))].sort().map((v) => {
  const g = rows.filter((r) => r[key] === v);
  return [v, { n: g.length, deltaPct: mean(g, "pct"), dWin: mean(g, "dWin") }];
}));

const report = { study: "MA-r1", runAt: new Date().toISOString(), params: P, data, zones: {} };
const raw = {};
for (const [zone, lens] of Object.entries(P.zones)) {
  const { ok, matching } = matchZone(lens);
  const { rows, skipped } = outcomes(ok);
  raw[zone] = rows;
  const years = Object.fromEntries([...new Set(rows.map((r) => r.date.slice(0, 4)))].sort().map((y) => [y, mean(rows.filter((r) => r.date.startsWith(y)), "x")]));
  const shifted = outcomes(matchZone(lens, { shifted: true }).ok).rows;
  report.zones[zone] = {
    matching: { ...matching, ok: matchingOk(matching) }, skipped,
    n: rows.length, dates: new Set(rows.map((r) => r.date)).size, stocks: new Set(rows.map((r) => r.sym)).size,
    delta: blockBoot(rows, "x"), deltaPct: blockBoot(rows, "pct"), net: blockBoot(rows, "net"),
    halves: { first: mean(rows.filter((r) => r.date < P.halfSplit), "x"), second: mean(rows.filter((r) => r.date >= P.halfSplit), "x") }, years,
    probability: { win: mean(rows, "win"), lose: mean(rows, "lose"), winMinusControl: blockBoot(rows, "dWin") },
    mfe: mean(rows, "mfe"), mae: mean(rows, "mae"), reclaimPct: mean(rows, "reclaim"),
    slices: { touchNo: slice(rows, "touchNo"), atr: slice(rows, "atrGroup"), size: slice(rows, "sizeGroup"), regime: slice(rows, "regime") },
    shiftedLine: { n: shifted.length, delta: mean(shifted, "x"), deltaPct: mean(shifted, "pct") },
  };
  console.log(zone, "xong");
}

const names = Object.keys(P.zones), adj = holm(names.map((z) => report.zones[z].delta.p));
names.forEach((z, k) => {
  const r = report.zones[z];
  const checks = {
    delta: r.delta.mean > 0 && r.delta.ci[0] > 0 && adj[k] <= 0.05,
    size: r.deltaPct.mean >= 0.5,
    net: r.net.mean > 0 && r.net.ci[0] > 0,
    stable: r.halves.first > 0 && r.halves.second > 0 && Object.values(r.years).filter((v) => v > 0).length >= 4,
    sample: r.n >= 800 && r.dates >= 150 && r.stocks >= 50,
    matching: r.matching.ok,
  };
  r.holmP = adj[k]; r.checks = checks;
  r.verdict = !checks.sample || !checks.matching ? "CHƯA KẾT LUẬN" : Object.values(checks).every(Boolean) ? "ĐẠT" : "KHÔNG ĐẠT";
});
const passed = names.filter((z) => report.zones[z].verdict === "ĐẠT");
// Phép phụ chỉ chạy khi có vùng đạt: khối lượng cạn trừ khối lượng lớn, trên các vùng đạt.
if (passed.length) {
  const rows = passed.flatMap((z) => raw[z]).filter((r) => r.vol != null);
  const dry = rows.filter((r) => r.vol <= 0.75), big = rows.filter((r) => r.vol >= 1.25);
  const md = mean(dry, "x"), mb = mean(big, "x"), share = dry.length / (dry.length + big.length);
  const signed = [...dry.map((r) => ({ date: r.date, x: r.x / share })), ...big.map((r) => ({ date: r.date, x: -r.x / (1 - share) }))];
  report.volume = { nDry: dry.length, nBig: big.length, diff: md - mb, boot: blockBoot(signed, "x") };
}
report.passed = passed;
fs.writeFileSync(out, JSON.stringify(report, null, 1));
for (const z of names) {
  const r = report.zones[z];
  console.log(z, r.verdict, "n", r.n, "Δ", r.delta.mean.toFixed(3), "Δ%", r.deltaPct.mean.toFixed(3), "net%", r.net.mean.toFixed(3), "holm", r.holmP.toFixed(3));
}
