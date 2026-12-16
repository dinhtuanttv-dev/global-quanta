#!/usr/bin/env node
// IHS-r1 — CLI chụp dữ liệu + chạy theo docs/ihs/05_PREREG_IHS-r1.md (+ Phụ lục A). Lõi tính toán thuần: ./ihs-r1/lib.mjs.
//
//   node scripts/ihs-r1.mjs snapshot --universe <universe.json> --as-of 2026-12-15 --out <thư mục MỚI ngoài repo> [--gateway <url>]
//   node scripts/ihs-r1.mjs verify   --data <thư mục chụp>
//   node scripts/ihs-r1.mjs run      --phase dev --config A1 --data <dir> --out <thư mục kết quả bộ phát triển>
//   node scripts/ihs-r1.mjs select   --out <thư mục kết quả bộ phát triển> --state <STATE> [--commit]
//   node scripts/ihs-r1.mjs run      --phase check  --data <dir> --dev <thư mục kết quả bộ phát triển> --state <STATE>
//   node scripts/ihs-r1.mjs run      --phase locked --data <dir> --dev <dir> --state <STATE> --permission "<câu cho phép của chủ dự án>"
//
// STATE bắt buộc là thư mục chuẩn ~/ihs-r1-state (Phụ lục A11). Chạy một lần (§11): check / locked tạo dấu "đã bắt đầu" độc quyền
// sau khi mọi kiểm tra kỹ thuật đã qua; kết quả ghi độc quyền. Mã băm dữ liệu phải khớp mã băm đã commit trong prereg §11.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { R1, cmp, isConfig, isPhase, phaseRange, prepareR1, runPhase, selectConfig, checkVerdict, lockedVerdict, validateIndexRows, validateRows, valueOrNull } from "./ihs-r1/lib.mjs";
import { IHS_ENGINE } from "../src/market/strategies/ihsV1.js";

const HERE = fileURLToPath(import.meta.url);
const PREREG = path.resolve(path.dirname(HERE), "../../docs/ihs/05_PREREG_IHS-r1.md");
export const CANONICAL_STATE = path.join(os.homedir(), "ihs-r1-state");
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
class Abort extends Error {}
const die = (msg) => { throw new Abort(msg); };
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
/** JSON giữ được Infinity / NaN dưới dạng chuỗi. */
export const toJson = (data) => JSON.stringify(data, (_k, v) => (typeof v === "number" && !Number.isFinite(v) ? String(v) : v), 1);
const writeExclusive = (file, data) => fs.writeFileSync(file, typeof data === "string" ? data : toJson(data), { flag: "wx" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

/** Mã băm bao đóng import tương đối của script (tự động). */
export function codeClosure(entry = HERE) {
  const seen = new Map(), stack = [entry];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    const src = fs.readFileSync(f);
    seen.set(f, sha256(src.toString("utf8").replace(/\r\n/g, "\n"))); // bỏ khác biệt CRLF/LF của git
    for (const m of src.toString("utf8").matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)) stack.push(path.resolve(path.dirname(f), m[1]));
  }
  const root = path.resolve(path.dirname(HERE), "..");
  const files = [...seen.entries()].map(([f, h]) => [path.relative(root, f).replace(/\\/g, "/"), h]).sort((a, b) => cmp(a[0], b[0]));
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
const rawNum = (v) => (v == null || v === "" ? null : Number.isFinite(+v) ? +v : null);

/** Như fetchVndStockAdjusted (cùng URL, cùng làm sạch giá điều chỉnh), giữ thêm nmValue (null nếu thiếu), floor, giá danh nghĩa. */
export function cleanStockRows(raw) {
  const stats = { raw: raw.length, badRow: 0, dupDate: 0, hlFixed: 0, valueMissing: 0, kept: 0 };
  const m = new Map();
  for (const r of raw) {
    const date = String(r?.date).slice(0, 10), o = +r?.adOpen, h = +r?.adHigh, l = +r?.adLow, c = +r?.adClose;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || ![o, h, l, c].every((v) => Number.isFinite(v) && v > 0)) { stats.badRow++; continue; }
    if (m.has(date)) stats.dupDate++;
    if (h < Math.max(o, c) || l > Math.min(o, c)) stats.hlFixed++;
    const value = valueOrNull(rawNum(r.nmValue));
    if (value == null) stats.valueMissing++;
    m.set(date, { date, open: r4(o), high: r4(Math.max(h, o, c)), low: r4(Math.min(l, o, c)), close: r4(c), volume: +r.nmVolume > 0 ? Math.round(+r.nmVolume) : 0,
      value, floor: r.floor == null ? null : String(r.floor).trim(), closeNominal: rawNum(r.close) });
  }
  const rows = [...m.values()].sort((a, b) => cmp(a.date, b.date));
  stats.kept = rows.length;
  return { rows, stats };
}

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
  return cleanStockRows(raw);
}

/** Universe đúng 267 mã duy nhất, dạng mã hợp lệ (prereg §4). */
export function checkUniverse(tickers) {
  if (!Array.isArray(tickers)) die("universe không phải danh sách");
  if (tickers.length !== R1.universeSize) die(`universe phải có đúng ${R1.universeSize} mã (có ${tickers.length})`);
  if (new Set(tickers).size !== tickers.length) die("universe có mã trùng");
  const bad = tickers.filter((t) => typeof t !== "string" || !/^[A-Z0-9]{3,6}$/.test(t));
  if (bad.length) die(`mã lạ trong universe: ${bad.slice(0, 5).join(", ")}`);
}

async function snapshot(o) {
  if (!o.universe || !o["as-of"] || !o.out) die("cần --universe, --as-of, --out");
  if (fs.existsSync(o.out)) die(`thư mục đích đã tồn tại: ${o.out} (chụp một lần, không ghi đè)`);
  const asOf = String(o["as-of"]), gateway = String(o.gateway ?? DEFAULT_GATEWAY);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || asOf >= new Date().toISOString().slice(0, 10)) die("--as-of phải là ngày đã đóng phiên, trước hôm nay");
  const tickers = readJson(o.universe).tickers.map((x) => x.ticker).sort(cmp);
  checkUniverse(tickers);
  const ix = await getJson(`${gateway}/api/market/elliott/history?symbol=VNINDEX&tf=D&limit=6500`);
  const ci = ix.cols?.indexOf("date"), cc = ix.cols?.indexOf("close");
  if (!(ci >= 0 && cc >= 0)) die("VN-Index thiếu cột date/close");
  const vn = ix.rows.map((r) => ({ date: r[ci], close: r[cc] })).filter((r) => r.date >= "2012-12-01" && r.date <= asOf);
  const badIx = validateIndexRows(vn);
  if (badIx.length) die(`VN-Index không hợp lệ: ${badIx.slice(0, 5).join("; ")}`);
  if (vn.at(-1)?.date !== asOf) die(`VN-Index chưa có phiên ${asOf} (cuối: ${vn.at(-1)?.date})`);
  fs.mkdirSync(path.join(o.out, "stocks"), { recursive: true });
  writeExclusive(path.join(o.out, "universe.json"), { tickers });
  writeExclusive(path.join(o.out, "vnindex.json"), { source: `${gateway}/api/market/elliott/history?symbol=VNINDEX&tf=D`, sources: ix.sources, gaps: ix.gaps, rows: vn });
  const fails = [];
  for (const [k, t] of tickers.entries()) {
    try {
      const { rows, stats } = await fetchStock(t, "2013-01-01", asOf);
      if (!rows.length) throw new Error("không có dòng nào");
      writeExclusive(path.join(o.out, "stocks", `${t}.json`), { ticker: t, stats, rows });
    } catch (e) { fails.push({ ticker: t, error: String(e?.message ?? e) }); }
    if ((k + 1) % 25 === 0) console.log(`${k + 1}/${tickers.length}`);
    await sleep(300);
  }
  if (fails.length) die(`tải thất bại ${fails.length} mã: ${fails.slice(0, 5).map((f) => `${f.ticker} (${f.error})`).join(", ")} — KHÔNG đóng dấu bộ chụp này`);
  const man = manifestOf(o.out, asOf);
  writeExclusive(path.join(o.out, "manifest.json"), { ...man, asOf, createdAt: new Date().toISOString(), engine: IHS_ENGINE });
  console.log(toJson({ datasetHash: man.datasetHash, universeHash: man.universeHash, files: Object.keys(man.files).length }));
}

/** Băm từng tệp + cả bộ; asOf nằm trong mã băm bộ dữ liệu. bytes: Map rel -> Buffer (nếu đã đọc). */
function manifestOf(dir, asOf, bytes = null) {
  const files = {};
  const read = (rel) => bytes?.get(rel) ?? fs.readFileSync(path.join(dir, rel));
  const rels = ["universe.json", "vnindex.json", ...fs.readdirSync(path.join(dir, "stocks")).sort(cmp).map((f) => `stocks/${f}`)];
  for (const rel of rels) files[rel] = sha256(read(rel));
  const datasetHash = sha256([`asOf:${asOf}`, ...Object.entries(files).sort((a, b) => cmp(a[0], b[0])).map(([f, h]) => `${f}:${h}`)].join("\n"));
  return { files, datasetHash, universeHash: files["universe.json"] };
}

/**
 * Đọc bộ chụp MỘT lần: băm đúng các byte được dùng, so với manifest, kiểm universe, tệp đủ, asOf = phiên cuối VN-Index.
 * toDate: cắt giai đoạn TRƯỚC khi kiểm chất lượng (§4). Trả {man, series, quality}.
 */
export function loadVerified(dir, toDate = null) {
  const man = readJson(path.join(dir, "manifest.json"));
  const bytes = new Map();
  const rels = ["universe.json", "vnindex.json", ...fs.readdirSync(path.join(dir, "stocks")).sort(cmp).map((f) => `stocks/${f}`)];
  for (const rel of rels) bytes.set(rel, fs.readFileSync(path.join(dir, rel)));
  const now = manifestOf(dir, man.asOf, bytes);
  const bad = Object.keys({ ...man.files, ...now.files }).filter((f) => man.files[f] !== now.files[f]);
  if (bad.length || now.datasetHash !== man.datasetHash) die(`dữ liệu chụp bị đổi hoặc manifest sai: ${bad.slice(0, 5).join(", ") || "datasetHash"}`);
  const { tickers } = JSON.parse(bytes.get("universe.json"));
  checkUniverse(tickers);
  const stockFiles = rels.filter((r) => r.startsWith("stocks/"));
  const expected = tickers.map((t) => `stocks/${t}.json`);
  if (stockFiles.length !== expected.length || expected.some((f) => !bytes.has(f))) die("tệp cổ phiếu không khớp universe (thiếu hoặc thừa)");
  const vnAll = JSON.parse(bytes.get("vnindex.json")).rows;
  const badIx = validateIndexRows(vnAll);
  if (badIx.length) die(`VN-Index không hợp lệ: ${badIx.slice(0, 3).join("; ")}`);
  if (vnAll.at(-1)?.date !== man.asOf) die(`asOf ${man.asOf} khác phiên cuối VN-Index ${vnAll.at(-1)?.date}`);
  const vn = vnAll.filter((r) => !toDate || r.date <= toDate);
  const idx = new Map(vn.map((r) => [r.date, r.close]));
  const series = [], quality = { dropped: 0, empty: [], stockDatesWithoutIndex: 0, sourceStats: { raw: 0, badRow: 0, dupDate: 0, hlFixed: 0, valueMissing: 0, kept: 0 } };
  for (const t of tickers) {
    const j = JSON.parse(bytes.get(`stocks/${t}.json`));
    if (j.ticker !== t) die(`tệp ${t} chứa mã ${j.ticker}`);
    if (j.stats) for (const k of Object.keys(quality.sourceStats)) quality.sourceStats[k] += j.stats[k] ?? 0;
    const cut = toDate ? j.rows.filter((r) => typeof r?.date === "string" && r.date <= toDate) : j.rows;
    const { rows, dropped } = validateRows(cut);
    quality.dropped += dropped;
    quality.stockDatesWithoutIndex += rows.filter((r) => r.date >= "2013-01-01" && !idx.has(r.date)).length;
    const S = prepareR1(rows, toDate);
    if (!S.n) { quality.empty.push(t); continue; }
    series.push({ ticker: t, S, idx });
  }
  return { man, series, quality };
}

// ------------------------------------------------------------------ chạy

function meta(man, code) {
  return { prereg: "docs/ihs/05_PREREG_IHS-r1.md", engine: IHS_ENGINE, datasetHash: man.datasetHash, universeHash: man.universeHash, asOf: man.asOf, code, node: process.version, ranAt: new Date().toISOString() };
}

/** Mã băm dữ liệu đã COMMIT trong prereg §11 (tệp không có thay đổi chưa commit). */
export function committedDatasetHash() {
  const dirty = execFileSync("git", ["status", "--porcelain", "--", PREREG], { cwd: path.dirname(PREREG), encoding: "utf8" }).trim();
  if (dirty) die("prereg có thay đổi chưa commit — commit riêng mã băm trước khi chạy");
  const m = fs.readFileSync(PREREG, "utf8").match(/\*\*Mã băm dữ liệu chụp:\*\*\s*`([0-9a-f]{64})`/);
  if (!m) die("prereg §11 chưa ghi mã băm dữ liệu chụp");
  return m[1];
}

/** Kết quả bộ phát triển hợp lệ trong thư mục: đúng 1 tệp mỗi tổ hợp cho (mã nguồn, bộ dữ liệu) hiện tại. */
export function devResults(dir, { codeHash, datasetHash }) {
  const by = {};
  for (const f of fs.readdirSync(dir).filter((x) => /^dev-[AB][1-3]-\d+\.json$/.test(x)).sort(cmp)) {
    const buf = fs.readFileSync(path.join(dir, f)), j = JSON.parse(buf);
    const cfgInName = f.slice(4, 6);
    if (j.result?.phase !== "dev" || j.result?.config !== cfgInName || !isConfig(cfgInName)) die(`tệp bộ phát triển lạ: ${f}`);
    if (j.meta?.code?.hash !== codeHash || j.meta?.datasetHash !== datasetHash) continue; // lần chạy cũ (mã nguồn khác) — giữ trong nhật ký, không dùng
    if (by[cfgInName]) die(`có hơn một kết quả ${cfgInName} cho cùng mã nguồn và dữ liệu (${by[cfgInName].file}, ${f})`);
    by[cfgInName] = { file: f, sha256: sha256(buf), n: j.result.n, meanXs: j.result.meanXs, pf: j.result.pf };
  }
  const missing = Object.keys(R1.grid).filter((id) => !by[id]);
  if (missing.length) die(`thiếu kết quả bộ phát triển cho mã nguồn hiện tại: ${missing.join(", ")}`);
  return by;
}

function requireState(state) {
  if (!state || path.resolve(String(state)) !== path.resolve(CANONICAL_STATE)) die(`--state phải là thư mục chuẩn ${CANONICAL_STATE}`);
  return path.resolve(String(state));
}

async function run(o) {
  const phase = String(o.phase ?? "");
  if (!isPhase(phase)) die("--phase dev|check|locked");
  if (!o.data) die("cần --data");
  const code = codeClosure();
  const man0 = readJson(path.join(o.data, "manifest.json"));
  const { to } = phaseRange(phase, man0.asOf);

  if (phase === "dev") {
    const cfgId = String(o.config ?? "");
    if (!isConfig(cfgId)) die(`--config ${Object.keys(R1.grid).join("|")}`);
    if (!o.out) die("cần --out");
    const { man, series, quality } = loadVerified(o.data, to);
    fs.mkdirSync(o.out, { recursive: true });
    const res = runPhase(series, { phase, lastDate: man.asOf, cfgId, full: true });
    if (codeClosure().hash !== code.hash) die("mã nguồn đổi trong lúc chạy");
    const file = path.join(o.out, `dev-${cfgId}-${Date.now()}.json`);
    writeExclusive(file, { meta: meta(man, code), quality, result: res, complete: true });
    console.log(toJson({ file, config: cfgId, n: res.n, meanXs: res.meanXs, pf: res.pf }));
    return;
  }

  // ---- check / locked: mọi kiểm tra kỹ thuật TRƯỚC khi tạo dấu
  const state = requireState(o.state);
  if (!o.dev) die("cần --dev <thư mục kết quả bộ phát triển>");
  const committed = committedDatasetHash();
  const { man, series, quality } = loadVerified(o.data, to);
  if (man.datasetHash !== committed) die(`mã băm bộ chụp ${man.datasetHash} khác mã băm đã commit ở prereg §11 (${committed})`);
  const sel = readJson(path.join(state, "dev-selection.json"));
  if (sel.datasetHash !== man.datasetHash || sel.universeHash !== man.universeHash) die("lựa chọn ở bộ phát triển dùng bộ dữ liệu khác");
  if (sel.codeHash !== code.hash) die(`mã nguồn hiện tại (${code.hash.slice(0, 12)}) khác mã nguồn lúc chọn tổ hợp (${String(sel.codeHash).slice(0, 12)})`);
  const dev = devResults(o.dev, { codeHash: code.hash, datasetHash: man.datasetHash });
  for (const id of Object.keys(R1.grid)) if (sel.results?.[id]?.sha256 !== dev[id].sha256) die(`kết quả bộ phát triển ${id} khác tệp đã chọn`);
  const re = selectConfig(dev);
  if (re.selected !== sel.selected || re.stop !== sel.stop) die("tính lại §7 không ra cùng lựa chọn");
  if (!sel.selected || sel.stop) die(`bộ phát triển đã dừng sớm: ${sel.stop}`);
  let permission = null;
  if (phase === "locked") {
    const chk = readJson(path.join(state, "check-result.json"));
    if (!fs.existsSync(path.join(state, "started-check.json"))) die("không có dấu bắt đầu của bộ kiểm tra");
    if (chk.meta?.datasetHash !== man.datasetHash || chk.meta?.code?.hash !== code.hash || chk.result?.config !== sel.selected || chk.result?.phase !== "check") die("kết quả bộ kiểm tra không khớp dữ liệu / mã nguồn / tổ hợp");
    if (chk.verdict?.verdict !== "ĐẠT") die(`bộ kiểm tra chưa ĐẠT (${chk.verdict?.verdict}) — không chạy bộ khoá (prereg §9)`);
    if (typeof o.permission !== "string" || !o.permission.trim()) die("bộ khoá cần --permission \"<câu cho phép đích danh của chủ dự án, nguyên văn>\"");
    permission = o.permission;
  }
  const marker = path.join(state, `started-${phase}.json`);
  try { writeExclusive(marker, { phase, at: new Date().toISOString(), datasetHash: man.datasetHash, universeHash: man.universeHash, codeHash: code.hash, config: sel.selected, permission }); }
  catch { die(`giai đoạn ${phase} đã bắt đầu trước đó (${marker}) — chạy một lần (prereg §11)`); }
  let res;
  try {
    res = runPhase(series, { phase, lastDate: man.asOf, cfgId: sel.selected, full: true, secondary: phase === "check" });
    if (codeClosure().hash !== code.hash) throw new Error("mã nguồn đổi trong lúc chạy");
  } catch (e) {
    writeExclusive(path.join(state, `interrupted-${phase}-${Date.now()}.json`), { phase, at: new Date().toISOString(), error: String(e?.stack ?? e) });
    throw e;
  }
  const verdict = phase === "check" ? checkVerdict(res) : lockedVerdict(res);
  writeExclusive(path.join(state, `${phase}-result.json`), { meta: meta(man, code), quality, verdict, result: res, complete: true });
  console.log(toJson({ phase, config: sel.selected, verdict, n: res.n, meanXs: res.meanXs, calendar: res.calendar, placebo: res.placebo, pf: res.pf }));
}

function select(o) {
  if (!o.out) die("cần --out");
  const state = requireState(o.state);
  if (!o.data) die("cần --data (để lấy mã băm bộ chụp)");
  const man = readJson(path.join(o.data, "manifest.json"));
  const code = codeClosure();
  const dev = devResults(o.out, { codeHash: code.hash, datasetHash: man.datasetHash });
  const pick = selectConfig(dev);
  const doc = { ...pick, trials: Object.keys(R1.grid).length, datasetHash: man.datasetHash, universeHash: man.universeHash, codeHash: code.hash, results: dev, at: new Date().toISOString() };
  console.log(toJson(doc));
  if (o.commit) { fs.mkdirSync(state, { recursive: true }); writeExclusive(path.join(state, "dev-selection.json"), doc); console.log("đã ghi dev-selection.json"); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === HERE) {
  const o = args(process.argv.slice(2));
  const cmd = o._[0];
  try {
    if (cmd === "snapshot") await snapshot(o);
    else if (cmd === "verify") { const { man, quality, series } = loadVerified(o.data); console.log(toJson({ datasetHash: man.datasetHash, universeHash: man.universeHash, asOf: man.asOf, files: Object.keys(man.files).length, tickers: series.length, quality })); }
    else if (cmd === "run") await run(o);
    else if (cmd === "select") select(o);
    else if (cmd === "code-hash") console.log(toJson(codeClosure()));
    else die("lệnh: snapshot | verify | run | select | code-hash");
  } catch (e) {
    if (e instanceof Abort) { console.error(`LỖI: ${e.message}`); process.exit(2); }
    throw e;
  }
}
