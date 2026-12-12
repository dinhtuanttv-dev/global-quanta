// cycle3d v1.3 · giai đoạn B — chạy trên tập DEV (2012–2020) hoặc MÔ TẢ (2021–2024), KHÔNG đụng tập khóa (2025 →).
//   npx vite-node scripts/cycle3d-dev-run.ts --data=DIR --index=VNINDEX.json [--regime=regime.json] [--out=out/c3d-dev]
//        [--period=dev|descriptive] [--step=all|hist|panel|report] [--symbols=A,B] [--shard=i/n] [--reps=2000] [--draws=1000]
// Bước:  hist   biểu đồ độ mạnh chu kỳ trên chuỗi xáo trộn (chọn minStrength W, D) — chia mảnh được
//        panel  bảng tuần từng mã với minStrength đã chọn + độ dài giai đoạn — chia mảnh được, có bộ nhớ đệm theo cfgHash
//        report gộp toàn rổ: kappa -> groups, đồng thuận, sự kiện, thống kê mô tả, MDE; ghi dev-report.json và selected.candidate.json
// selected.candidate.json KHÔNG tự chép vào core/selected.json: người chạy xem báo cáo rồi chép và commit (đặc tả 7.5, bước khóa tham số).
import fs from "node:fs";
import path from "node:path";
import { analyzeCong0 } from "../src/lib/quant-core/cong0";
import { indexMap } from "../src/lib/quant-core/cong0/gate1/execution";
import { CYCLE3D_BASE_CONFIG, CYCLE3D_RULE_VERSION, cycle3dConfigHash, withSelected, type SelectedFile, type SelectedValues } from "../src/lib/quant-core/cycle3d/core/config";
import { VOTERS, type School } from "../src/lib/quant-core/cycle3d/core/contract";
import { groupsByKappa, pairKappas } from "../src/lib/quant-core/cycle3d/ensemble/redundancy";
import { aggregate } from "../src/lib/quant-core/mtf3/series";
import type { CanonicalState } from "../src/lib/quant-core/phaseCore/canonical";
import { regimeByDate } from "../src/lib/quant-core/phaseCore/market";
import { assertNoLockData } from "../src/lib/quant-core/validation/periods";
import { emptyHist, medianOf, mergeHist, pickMinStrength, stageRuns, strengthHist, type StrengthHist } from "../src/lib/quant-core/cycle3d/validate/calibrate";
import { collectSymbol, STRENGTH_BINS, type SymbolCollect } from "../src/lib/quant-core/cycle3d/validate/collect";
import { cutoffOf, eventRangeOf } from "../src/lib/quant-core/cycle3d/validate/data";
import { buildDevReport } from "../src/lib/quant-core/cycle3d/validate/evaluate";
import { buildPanel, consensusRows, type SymbolPanel } from "../src/lib/quant-core/cycle3d/validate/panel";
import { loadIndex, loadRegime, loadSymbol, need, opt, readJson, symbolList, writeJson } from "./cycle3d-lib";

const period = (opt("period") ?? "dev") as "dev" | "descriptive";
if (period !== "dev" && period !== "descriptive") { console.error("--period chỉ nhận dev hoặc descriptive (tập khóa dùng cycle3d-lock-run.ts)"); process.exit(2); }
const step = opt("step") ?? "all";
const dataDir = need("data"), indexPath = need("index"), regimePath = opt("regime");
const out = opt("out") ?? `out/c3d-${period}`;
const reps = Number(opt("reps") ?? 2000), draws = Number(opt("draws") ?? 1000), SEED = 20261212;
const cutoff = cutoffOf(period)!, range = eventRangeOf(period);
const symbols = symbolList(dataDir);
const log = (s: string) => console.log(`[c3d ${period}] ${s}`);

function load(ma: string) {
  const d = loadSymbol(dataDir, ma, cutoff);
  assertNoLockData(d.map((b) => b.date), `${ma}`); // hàng rào: không một nến nào của tập khóa lọt vào
  return d;
}

// ---- bước hist -------------------------------------------------------------------------------------------------------------
function stepHist() {
  const base = CYCLE3D_BASE_CONFIG;
  symbols.forEach((ma, k) => {
    const f = path.join(out, "hist", `${ma}.json`);
    if (fs.existsSync(f)) return;
    const d = load(ma);
    if (d.length < 300) return writeJson(f, { ma, skip: "it_nen" });
    const seed = SEED + k;
    const W = strengthHist(aggregate(d, "W").map((b) => b.close), base.timeCycle.W, seed);
    const D = strengthHist(d.map((b) => b.close), base.timeCycle.D, seed + 7919);
    writeJson(f, { ma, W, D });
    if ((k + 1) % 25 === 0) log(`hist ${k + 1}/${symbols.length}`);
  });
}

function pooledStrength(): { W: ReturnType<typeof pickMinStrength>; D: ReturnType<typeof pickMinStrength>; nSymbols: number } {
  const dir = path.join(out, "hist");
  if (!fs.existsSync(dir)) throw new Error("chưa có bước hist");
  let W: StrengthHist = emptyHist(), D: StrengthHist = emptyHist(), n = 0;
  for (const f of fs.readdirSync(dir)) { const j = readJson<{ W?: StrengthHist; D?: StrengthHist }>(path.join(dir, f)); if (j.W && j.D) { W = mergeHist(W, j.W); D = mergeHist(D, j.D); n++; } }
  return { W: pickMinStrength(W), D: pickMinStrength(D), nSymbols: n };
}

/** Cấu hình dùng để dựng bảng: gốc + minStrength vừa chọn (các khóa khác không ảnh hưởng phiếu W). */
function panelConfig() {
  const ms = pooledStrength();
  const values: SelectedValues = { timeCycleMinStrength: { ...(ms.W.value ? { W: ms.W.value } : {}), ...(ms.D.value ? { D: ms.D.value } : {}) } };
  return { cfg: withSelected(CYCLE3D_BASE_CONFIG, { ruleVersion: CYCLE3D_RULE_VERSION, status: "TAM", values }), ms };
}

// ---- bước panel ------------------------------------------------------------------------------------------------------------
function stepPanel() {
  const { cfg } = panelConfig();
  const h = cycle3dConfigHash(cfg);
  symbols.forEach((ma, k) => {
    const f = path.join(out, "panel", `${ma}.json`);
    if (fs.existsSync(f) && readJson<{ cfgHash?: string }>(f).cfgHash === h) return;
    const d = load(ma);
    if (d.length < 300) return writeJson(f, { ma, cfgHash: h, skip: "it_nen" });
    const c0 = analyzeCong0(d, { ma });
    const t0 = Date.now();
    const panel = buildPanel(ma, d, c0, cfg, { cutoff });
    const runs = stageRuns(d, panel);
    writeJson(f, { ...panel, runs, ms: Date.now() - t0 });
    log(`panel ${k + 1}/${symbols.length} ${ma}: ${panel.rows.length} tuần, ${Date.now() - t0} ms`);
  });
}

// ---- bước report -----------------------------------------------------------------------------------------------------------
type PanelFile = SymbolPanel & { runs: ReturnType<typeof stageRuns>; skip?: string };

function stepReport() {
  const { cfg: pcfg, ms } = panelConfig();
  const h = cycle3dConfigHash(pcfg);
  const panels: PanelFile[] = [];
  for (const ma of symbols) {
    const f = path.join(out, "panel", `${ma}.json`);
    if (!fs.existsSync(f)) throw new Error(`thiếu bảng ${ma}: chạy --step=panel trước`);
    const p = readJson<PanelFile>(f);
    if (p.cfgHash !== h) throw new Error(`bảng ${ma} dựng bằng cấu hình khác (${p.cfgHash} ≠ ${h}): chạy lại --step=panel`);
    if (!p.skip) panels.push(p);
  }
  log(`${panels.length} mã có bảng`);

  // Kappa trên chuỗi trạng thái W thô trong khoảng sự kiện (tạm -> KHONG_RO) và nhóm gộp phiếu ngưỡng 0,8.
  const series: Partial<Record<School, CanonicalState[]>> = Object.fromEntries(VOTERS.map((s) => [s, [] as CanonicalState[]]));
  for (const p of panels) for (const r of p.rows) {
    if (r.date < range.from || r.date > range.to!) continue;
    for (const s of VOTERS) { const v = r.votes.find((x) => x.s === s); series[s]!.push(v && !v.tam ? v.st : "KHONG_RO"); }
  }
  const kappas = pairKappas(series);
  const groups = groupsByKappa(kappas, 0.8);

  // Trung vị độ dài giai đoạn
  const pool = (k: keyof PanelFile["runs"]) => panels.flatMap((p) => p.runs[k]);
  const med = (k: keyof PanelFile["runs"]) => { const m = medianOf(pool(k)); return m == null ? null : Math.max(1, Math.round(m)); };
  const ages = { M: med("M"), W: med("W"), D: med("D"), cong0: med("cong0") };
  const baseAge = CYCLE3D_BASE_CONFIG.weinsteinMedianAge;

  const cfg = withSelected(pcfg, { ruleVersion: CYCLE3D_RULE_VERSION, status: "TAM", values: { groups } });
  const index = loadIndex(indexPath, cutoff), idx = indexMap(index), calendar = index.map((b) => b.date);
  const marketRegime = regimeByDate(index.map((b) => ({ date: b.date, close: b.close })));
  const regime = loadRegime(regimePath);
  const cols: SymbolCollect[] = [];
  panels.forEach((p, k) => {
    const d = load(p.ma), c0 = analyzeCong0(d, { ma: p.ma });
    cols.push(collectSymbol(p.ma, d, c0, consensusRows(p, cfg.groups, cfg), idx, { range, regime, draws, seed: SEED }));
    if ((k + 1) % 25 === 0) log(`gom ${k + 1}/${panels.length}`);
  });
  const years = (Date.parse(range.to!) - Date.parse(range.from)) / (365.25 * 864e5);
  const half = new Date((Date.parse(range.from) + Date.parse(range.to!)) / 2).toISOString().slice(0, 10);
  const report = buildDevReport(cols, { calendar, marketRegime, seed: SEED, reps, halfDate: half, devYears: years, lockYears: Number(opt("lockYears") ?? 2), period });

  // Bảng xác suất cửa sổ (chỉ dùng khi H-ENS-3 đạt trên tập khóa): tỷ lệ trúng của từng nhóm độ mạnh, nhóm < 30 cửa sổ để null.
  const probTable = report.hypotheses["C3D/H-ENS-3"].probTable;
  const candidate: SelectedFile = {
    ruleVersion: CYCLE3D_RULE_VERSION, status: "DA_CHON",
    note: `Chọn trên ${period} (${range.from} → ${range.to}) bằng cycle3d-dev-run.ts. Xem dev-report.json trước khi chép vào core/selected.json.`,
    source: "scripts/cycle3d-dev-run.ts",
    values: {
      groups,
      // Khung M cần nhiều năm mới có đoạn hoàn tất; khung nào không có đoạn nào thì giữ giá trị gốc và ghi vào `fallback` (chỉ ảnh hưởng trục X).
      weinsteinMedianAge: { M: ages.M ?? baseAge.M, W: ages.W ?? baseAge.W, D: ages.D ?? baseAge.D },
      ...(ages.cong0 ? { cong0MedianAgeW: ages.cong0 } : {}),
      timeCycleMinStrength: { ...(ms.W.value ? { W: ms.W.value } : {}), ...(ms.D.value ? { D: ms.D.value } : {}) },
      timeCycleWindowProb: { edges: [...STRENGTH_BINS], p: probTable.map((r) => (r.n >= 30 ? r.hitRate : null)) },
      ...(report.entPicked ? { entry: report.entPicked } : {}),
    },
  };
  const missing = [!ms.W.value && "timeCycle.W (không giá trị lưới nào đạt ≤ 20% rõ trên chuỗi xáo trộn)", !ms.D.value && "timeCycle.D.minStrength", !ages.cong0 && "cong0MedianAgeW", !report.entPicked && "entry"].filter(Boolean);
  const fallback = (["M", "W", "D"] as const).filter((k) => ages[k] == null).map((k) => `weinsteinMedianAge.${k} giữ giá trị gốc ${baseAge[k]} (không có đoạn giai đoạn hoàn tất trên ${period})`);
  if (fallback.length) candidate.note += ` Giữ gốc: ${fallback.join("; ")}.`;
  writeJson(path.join(out, "dev-report.json"), { ruleVersion: CYCLE3D_RULE_VERSION, cfgHash: cycle3dConfigHash(cfg), range, minStrength: ms, stageMedians: ages, missing, fallback, ...report });
  writeJson(path.join(out, "selected.candidate.json"), candidate);
  log(`groups ${JSON.stringify(groups)}; minStrength W ${ms.W.value} D ${ms.D.value}; trung vị ${JSON.stringify(ages)}; điểm vào ${JSON.stringify(report.entPicked)}`);
  if (missing.length) log(`CÒN TẠM: ${missing.join("; ")} — tệp khóa sẽ từ chối cho tới khi đủ`);
  log(`đã ghi ${path.join(out, "dev-report.json")} và selected.candidate.json (MÔ TẢ, không phải kết quả kiểm định)`);
}

if (step === "hist" || step === "all") stepHist();
if (step === "panel" || step === "all") stepPanel();
if (step === "report" || step === "all") { if (opt("shard")) { console.error("--step=report chạy trên toàn rổ, bỏ --shard"); process.exit(2); } stepReport(); }
if (!["all", "hist", "panel", "report"].includes(step)) { console.error("--step sai"); process.exit(2); }
