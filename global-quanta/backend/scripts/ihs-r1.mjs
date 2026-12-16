#!/usr/bin/env node
// IHS-r1 — CLI chụp dữ liệu + chạy theo docs/ihs/05_PREREG_IHS-r1.md. Lõi tính toán thuần: ./ihs-r1/lib.mjs.
//
//   node scripts/ihs-r1.mjs snapshot --universe <universe.json> --as-of 2026-12-15 --out <thư mục MỚI ngoài repo> [--gateway <url>]
//   node scripts/ihs-r1.mjs verify   --data <thư mục chụp>
//   node scripts/ihs-r1.mjs run      --phase dev --config A1 --data <dir> --out <dir>
//   node scripts/ihs-r1.mjs select   --out <dir> --state <dir> [--commit]
//   node scripts/ihs-r1.mjs run      --phase check  --data <dir> --state <dir> --expect <mã băm bộ dữ liệu ghi ở prereg §11>
//   node scripts/ihs-r1.mjs run      --phase locked --data <dir> --state <dir> --expect <mã băm> --permission "<câu cho phép của chủ dự án>"
//
// Chạy một lần (§11): giai đoạn check / locked tạo dấu "đã bắt đầu" độc quyền trong --state (không xoá); kết quả ghi độc quyền.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { R1, phaseRange, prepareR1, runPhase, selectConfig, checkVerdict, lockedVerdict, validateRows } from "./ihs-r1/lib.mjs";
import { IHS_ENGINE } from "../src/market/strategies/ihsV1.js";

const HERE = fileURLToPath(import.meta.url);
const VND_STOCK_URL = "https://api-finfo.vndirect.com.vn/v4/stock_prices"; // cùng URL fetchVndStockAdjusted (elliott/history.js)
const UA = { "user-agent": "Mozilla/5.0 (compatible; GlobalQuanta/1.0)", accept: "application/json" };
const DEFAULT_GATEWAY = "https://gateway-production-1da0.up.railway.app";

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) { const k = a.slice(2); const v = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true; out[k] = v; } else out._.push(a);
  }
  return out;
}
const die = (msg) => { console.error(`LỖI: ${msg}`); process.exit(2); };
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const writeExclusive = (file, data) => fs.writeFileSync(file, typeof data === "string" ? data : JSON.stringify(data, null, 1), { flag: "wx" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Mã băm bao đóng import tương đối của script (tự động). */
export function codeClosure(entry = HERE) {
  const seen = new Map(), stack = [entry];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    const src = fs.readFileSync(f);
    seen.set(f, sha256(src));
    for (const m of src.toString("utf8").matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)) stack.push(path.resolve(path.dirname(f), m[1]));
  }
  const root = path.resolve(path.dirname(HERE), "..");
  const files = [...seen.entries()].map(([f, h]) => [path.relative(root, f).replace(/\\/g, "/"), h]).sort((a, b) => a[0].localeCompare(b[0]));
  return { hash: sha256(files.map(([f, h]) => `${f}:${h}`).join("\n")), files };
}

// ------------------------------------------------------------------ chụp dữ liệu

async function getJson(url, tries = 3) {
  let last;
  for (let a = 0; a < tries; a++) {
    try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30_000) }); if (r.ok) return await r.json(); last = new Error(`HTTP ${r.status}`); } catch (e) { last = e; }
    await sleep(1000 * (a + 1));
  }
  throw last;
}
const r4 = (v) => Math.round(v * 1e4) / 1e4;

/** Như fetchVndStockAdjusted (cùng URL, cùng làm sạch giá điều chỉnh), giữ thêm nmValue, floor, giá đóng cửa danh nghĩa. */
async function fetchStock(symbol, from, to) {
  const raw = [];
  let pages = 1;
  for (let p = 1; p <= 20; p++) {
    const j = await getJson(`${VND_STOCK_URL}?sort=date:asc&size=1000&page=${p}&q=code:${encodeURIComponent(symbol)}~date:gte:${from}~date:lte:${to}`);
    const rows = Array.isArray(j?.data) ? j.data : [];
    raw.push(...rows);
    if (p === 1) pages = Number(j?.totalPages) || 1;
    if (p >= pages || rows.length < 1000) break;
  }
  const m = new Map();
  for (const r of raw) {
    const date = String(r.date).slice(0, 10), o = +r.adOpen, h = +r.adHigh, l = +r.adLow, c = +r.adClose;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || ![o, h, l, c].every((v) => Number.isFinite(v) && v > 0)) continue;
    m.set(date, { date, open: r4(o), high: r4(Math.max(h, o, c)), low: r4(Math.min(l, o, c)), close: r4(c), volume: +r.nmVolume > 0 ? Math.round(+r.nmVolume) : 0,
      value: Number.isFinite(+r.nmValue) ? +r.nmValue : null, floor: r.floor ?? null, closeNominal: Number.isFinite(+r.close) ? +r.close : null });
  }
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
}

async function snapshot(o) {
  if (!o.universe || !o["as-of"] || !o.out) die("cần --universe, --as-of, --out");
  if (fs.existsSync(o.out)) die(`thư mục đích đã tồn tại: ${o.out} (chụp một lần, không ghi đè)`);
  const asOf = String(o["as-of"]), gateway = String(o.gateway ?? DEFAULT_GATEWAY);
  const tickers = JSON.parse(fs.readFileSync(o.universe, "utf8")).tickers.map((x) => x.ticker).sort();
  fs.mkdirSync(path.join(o.out, "stocks"), { recursive: true });
  writeExclusive(path.join(o.out, "universe.json"), { tickers });
  const ix = await getJson(`${gateway}/api/market/elliott/history?symbol=VNINDEX&tf=D&limit=6500`);
  const ci = ix.cols.indexOf("date"), cc = ix.cols.indexOf("close");
  const vn = ix.rows.map((r) => ({ date: r[ci], close: r[cc] })).filter((r) => r.date >= "2012-01-01" && r.date <= asOf);
  writeExclusive(path.join(o.out, "vnindex.json"), { source: `${gateway}/api/market/elliott/history?symbol=VNINDEX&tf=D`, sources: ix.sources, gaps: ix.gaps, rows: vn });
  const fails = [];
  for (const [k, t] of tickers.entries()) {
    try {
      const rows = await fetchStock(t, "2013-01-01", asOf);
      writeExclusive(path.join(o.out, "stocks", `${t}.json`), { ticker: t, rows });
    } catch (e) { fails.push({ ticker: t, error: String(e?.message ?? e) }); }
    if ((k + 1) % 25 === 0) console.log(`${k + 1}/${tickers.length}`);
    await sleep(300);
  }
  const man = manifestOf(o.out);
  writeExclusive(path.join(o.out, "manifest.json"), { ...man, asOf, createdAt: new Date().toISOString(), fails, engine: IHS_ENGINE });
  console.log(JSON.stringify({ datasetHash: man.datasetHash, files: Object.keys(man.files).length, fails }, null, 1));
}

function manifestOf(dir) {
  const files = {};
  const add = (rel) => { files[rel] = sha256(fs.readFileSync(path.join(dir, rel))); };
  add("universe.json"); add("vnindex.json");
  for (const f of fs.readdirSync(path.join(dir, "stocks")).sort()) add(`stocks/${f}`);
  const datasetHash = sha256(Object.entries(files).sort((a, b) => a[0].localeCompare(b[0])).map(([f, h]) => `${f}:${h}`).join("\n"));
  return { files, datasetHash };
}

function verifyData(dir) {
  const man = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  const now = manifestOf(dir);
  const bad = Object.keys({ ...man.files, ...now.files }).filter((f) => man.files[f] !== now.files[f]);
  if (bad.length || now.datasetHash !== man.datasetHash) die(`dữ liệu chụp bị đổi: ${bad.slice(0, 5).join(", ")}`);
  return man;
}

// ------------------------------------------------------------------ chạy

function loadSeries(dir, toDate) {
  const vn = JSON.parse(fs.readFileSync(path.join(dir, "vnindex.json"), "utf8")).rows;
  const idx = new Map(vn.filter((r) => !toDate || r.date <= toDate).map((r) => [r.date, r.close]));
  const { tickers } = JSON.parse(fs.readFileSync(path.join(dir, "universe.json"), "utf8"));
  const series = [], quality = { missing: [], dropped: 0, short: [] };
  for (const t of tickers) {
    const f = path.join(dir, "stocks", `${t}.json`);
    if (!fs.existsSync(f)) { quality.missing.push(t); continue; }
    const { rows, dropped } = validateRows(JSON.parse(fs.readFileSync(f, "utf8")).rows);
    quality.dropped += dropped;
    const S = prepareR1(rows, toDate);
    if (S.n < 60) { quality.short.push(t); continue; }
    series.push({ ticker: t, S, idx });
  }
  return { series, quality, lastDate: vn.at(-1)?.date ?? null };
}

function meta(o, man) {
  return { prereg: "docs/ihs/05_PREREG_IHS-r1.md", engine: IHS_ENGINE, datasetHash: man.datasetHash, asOf: man.asOf, code: codeClosure(), node: process.version, ranAt: new Date().toISOString() };
}

async function run(o) {
  const phase = String(o.phase ?? "");
  if (!R1.phases[phase]) die("--phase dev|check|locked");
  if (!o.data) die("cần --data");
  const man = verifyData(o.data);
  const lastDate = man.asOf;
  const { to } = phaseRange(phase, lastDate);

  if (phase === "dev") {
    const cfgId = String(o.config ?? "");
    if (!R1.grid[cfgId]) die(`--config ${Object.keys(R1.grid).join("|")}`);
    if (!o.out) die("cần --out");
    fs.mkdirSync(o.out, { recursive: true });
    const { series, quality } = loadSeries(o.data, to);
    const res = runPhase(series, { phase, lastDate, cfgId, full: true });
    const file = path.join(o.out, `dev-${cfgId}-${Date.now()}.json`);
    writeExclusive(file, { meta: meta(o, man), quality, result: res });
    console.log(JSON.stringify({ file, config: cfgId, n: res.n, meanXs: res.meanXs, pf: res.pf }, null, 1));
    return;
  }

  if (!o.state) die("cần --state (ngoài repo)");
  if (!o.expect || o.expect !== man.datasetHash) die(`--expect phải bằng mã băm bộ dữ liệu ghi ở prereg §11 (${man.datasetHash})`);
  const sel = JSON.parse(fs.readFileSync(path.join(o.state, "dev-selection.json"), "utf8"));
  if (!sel.selected || sel.stop) die(`bộ phát triển đã dừng sớm: ${sel.stop}`);
  if (sel.datasetHash !== man.datasetHash) die("lựa chọn ở bộ phát triển dùng bộ dữ liệu khác");
  if (phase === "locked") {
    const chk = JSON.parse(fs.readFileSync(path.join(o.state, "check-result.json"), "utf8"));
    if (chk.verdict?.verdict !== "ĐẠT") die(`bộ kiểm tra chưa ĐẠT (${chk.verdict?.verdict}) — không chạy bộ khoá (prereg §9)`);
    if (typeof o.permission !== "string" || o.permission.length < 8) die("bộ khoá cần --permission \"<câu cho phép đích danh của chủ dự án>\"");
  }
  const marker = path.join(o.state, `started-${phase}.json`);
  try { writeExclusive(marker, { phase, at: new Date().toISOString(), datasetHash: man.datasetHash, config: sel.selected, permission: o.permission ?? null }); }
  catch { die(`giai đoạn ${phase} đã bắt đầu trước đó (${marker}) — chạy một lần (prereg §11)`); }
  const { series, quality } = loadSeries(o.data, to);
  const res = runPhase(series, { phase, lastDate, cfgId: sel.selected, full: true });
  const verdict = phase === "check" ? checkVerdict(res) : lockedVerdict(res);
  writeExclusive(path.join(o.state, `${phase}-result.json`), { meta: meta(o, man), quality, verdict, result: res });
  console.log(JSON.stringify({ phase, config: sel.selected, verdict, n: res.n, meanXs: res.meanXs, calendar: res.calendar, placebo: res.placebo, pf: res.pf }, null, 1));
}

function select(o) {
  if (!o.out || !o.state) die("cần --out và --state");
  const latest = {};
  for (const f of fs.readdirSync(o.out).filter((x) => /^dev-[A-B][1-3]-\d+\.json$/.test(x)).sort()) {
    const j = JSON.parse(fs.readFileSync(path.join(o.out, f), "utf8"));
    latest[j.result.config] = { file: f, meta: j.meta, n: j.result.n, meanXs: j.result.meanXs, pf: j.result.pf };
  }
  const ids = Object.keys(R1.grid);
  const missing = ids.filter((id) => !latest[id]);
  if (missing.length) die(`thiếu kết quả bộ phát triển: ${missing.join(", ")}`);
  const hashes = new Set(ids.map((id) => latest[id].meta.datasetHash)), codes = new Set(ids.map((id) => latest[id].meta.code.hash));
  if (hashes.size !== 1 || codes.size !== 1) die("6 tổ hợp phải cùng bộ dữ liệu và cùng mã nguồn (chạy lại tổ hợp cũ)");
  const pick = selectConfig(Object.fromEntries(ids.map((id) => [id, latest[id]])));
  const doc = { ...pick, trials: ids.length, datasetHash: [...hashes][0], codeHash: [...codes][0], results: Object.fromEntries(ids.map((id) => [id, { n: latest[id].n, meanXs: latest[id].meanXs, pf: latest[id].pf, file: latest[id].file }])), at: new Date().toISOString() };
  console.log(JSON.stringify(doc, null, 1));
  if (o.commit) { fs.mkdirSync(o.state, { recursive: true }); writeExclusive(path.join(o.state, "dev-selection.json"), doc); console.log("đã ghi dev-selection.json"); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === HERE) {
  const o = args(process.argv.slice(2));
  const cmd = o._[0];
  if (cmd === "snapshot") await snapshot(o);
  else if (cmd === "verify") { const m = verifyData(o.data); console.log(JSON.stringify({ datasetHash: m.datasetHash, asOf: m.asOf, files: Object.keys(m.files).length, fails: m.fails }, null, 1)); }
  else if (cmd === "run") await run(o);
  else if (cmd === "select") select(o);
  else if (cmd === "code-hash") console.log(JSON.stringify(codeClosure(), null, 1));
  else die("lệnh: snapshot | verify | run | select | code-hash");
}
