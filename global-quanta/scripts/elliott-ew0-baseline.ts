// Elliott Pro v4 · EW0 — đo số mốc M0–M7 của engine hiện tại (ew-v3.1) trên VNINDEX (nhãn chuẩn bản nháp) và dữ liệu giả.
//   Chạy: npx vite-node scripts/elliott-ew0-baseline.ts [thư mục lịch sử]   (mặc định: thư mục tạm của hệ điều hành)
//   Dữ liệu lấy qua đúng module Gateway (backend/src/market/elliott/history.js): DNSE 2000–2017 + VNDirect 2017→nay, lưu tệp nén.
//   Kết quả: src/lib/quant-core/elliott/eval/ew0-baseline.json + docs/elliott-pro-v4/05_EW0_SO_MOC.md
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
// @ts-expect-error — module JS của Gateway, không có khai báo kiểu
import { createElliottHistory } from "../backend/src/market/elliott/history.js";
import gold from "../src/lib/quant-core/elliott/gold/vnindex.gold.json";
import type { GoldSet } from "../src/lib/quant-core/elliott/eval/gold";
import { goldRuleViolations } from "../src/lib/quant-core/elliott/eval/gold";
import { runDaily, runNesting, runSynthetic, runWeekly, type Bar, type FrameReport, type SyntheticReport } from "../src/lib/quant-core/elliott/eval/baseline";
import { WAVE_TREE_VERSION } from "../src/lib/quant-core/elliott/v3/waveTree";

const dir = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "gq-elliott-history"));
const g = gold as unknown as GoldSet;
// Nhãn đã duyệt phải khớp mã băm đã khoá — không chấm trên nhãn bị sửa ngoài quy trình duyệt.
if (g.status === "approved" && createHash("sha256").update(JSON.stringify(g.frames)).digest("hex") !== g.sha256) throw new Error("Nhãn chuẩn không khớp mã băm đã khoá");

async function main() {
  const t0 = Date.now();
  const h = createElliottHistory({ dir });
  const res = await h.get({ symbol: "VNINDEX", tf: "D" });
  const daily: Bar[] = res.rows.map((r: [string, number, number, number, number, number]) => ({ date: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
  const goldHash = createHash("sha256").update(JSON.stringify(g.frames)).digest("hex");
  const violations = { W: goldRuleViolations(g.frames.W), D: goldRuleViolations(g.frames.D) };

  const w750 = runWeekly(daily, g.frames.W, "750");
  const wLong = runWeekly(daily, g.frames.W, "long");
  const d = runDaily(daily, g.frames.D);
  const oosD = "2024-01-01";
  const n750 = runNesting(daily, oosD, "750");
  const nLong = runNesting(daily, oosD, "long");
  const synth: SyntheticReport[] = [0.005, 0.01, 0.02].map((noise) => runSynthetic(200, noise));

  const report = {
    version: "EW0-baseline-1", engine: WAVE_TREE_VERSION, generatedAt: new Date().toISOString(),
    data: { symbol: "VNINDEX", asOf: res.asOf, dailyBars: daily.length, sources: res.sources, gaps: res.gaps, closeOnlyUntil: res.closeOnlyUntil },
    gold: { version: g.version, status: g.status, approvedAt: g.approvedAt, sha256Locked: g.sha256, sha256Frames: goldHash, ruleViolations: violations },
    weekly: { "750": w750, long: wLong }, daily: d, nesting: { "750": n750, long: nLong }, synthetic: synth,
    runtimeSec: Math.round((Date.now() - t0) / 100) / 10,
  };
  fs.writeFileSync("src/lib/quant-core/elliott/eval/ew0-baseline.json", JSON.stringify(report, null, 2) + "\n");
  fs.writeFileSync("docs/elliott-pro-v4/05_EW0_SO_MOC.md", renderMd(report));
  console.log(JSON.stringify({ w750: brief(w750), wLong: brief(wLong), d: brief(d), n750, nLong, synth, runtimeSec: report.runtimeSec }, null, 1));
}

const pct = (x: number | null | undefined) => (x == null ? "—" : `${(x * 100).toFixed(1).replace(".", ",")}%`);
const num = (x: number | null | undefined) => (x == null ? "—" : String(x).replace(".", ","));
const brief = (r: FrameReport) => ({ degrees: r.degrees, bars: r.bars, all: r.staticAll, oos: r.staticOOS, walk: r.walkOOS });

function frameRows(label: string, r: FrameReport) {
  const s = r.staticAll, o = r.staticOOS, w = r.walkOOS;
  return [
    `| ${label} | ${r.bars} | ${s?.windowFrom ?? "—"} | ${pct(s?.m0Coverage)} | ${pct(s?.m1F1)} (${pct(s?.m1Recall)} / ${pct(s?.m1Precision)}) | ${pct(s?.m2Label)} | ${pct(o?.m2Label)} | ${pct(s?.m3Top3)} | ${pct(w?.m4Position)} | ${num(w?.m5FlipsPer20)} | ${s?.m7Violations ?? "—"} / ${pct(w?.m7StepsWithViolation)} |`,
  ].join("\n");
}

/** Quy tắc EW1 (04 · EW1): chỉ đổi khung Tuần của panel sang lịch sử dài khi M1, M2, M4 không kém cấu hình 750 phiên. */
function verdict(a: FrameReport, b: FrameReport) {
  const rows: [string, number | null | undefined, number | null | undefined][] = [
    ["M1 F1", a.staticAll?.m1F1, b.staticAll?.m1F1], ["M2 nhãn", a.staticAll?.m2Label, b.staticAll?.m2Label], ["M4 vị trí", a.walkOOS?.m4Position, b.walkOOS?.m4Position]];
  const worse = rows.filter(([, x, y]) => (y ?? 0) < (x ?? 0)).map((w) => w[0]);
  const lines = rows.map(([k, x, y]) => `${k}: 750 phiên ${pct(x)} → lịch sử dài ${pct(y)}`).join(" · ");
  return worse.length
    ? `**Quy tắc EW1: CHƯA đổi** khung Tuần trong panel sang lịch sử dài với engine hiện tại (kém ở ${worse.join(", ")}). ${lines}. Lịch sử dài vẫn phủ nhiều pivot chuẩn hơn hẳn (M0 ${pct(a.staticAll?.m0Coverage)} → ${pct(b.staticAll?.m0Coverage)}); nó được dùng cho trang duyệt nhãn và cho engine mới ở EW2–EW3.`
    : `**Quy tắc EW1: ĐỔI** khung Tuần trong panel sang lịch sử dài (không kém ở M1, M2, M4). ${lines}.`;
}

function findings(r: any) {
  const m7 = (r.synthetic as SyntheticReport[]).reduce((n, x) => n + x.m7, 0);
  return [
    `- **Phát hiện L10 (lỗi engine):** trên dữ liệu giả, engine nhận ${m7} cấu trúc "nêm mở rộng" (ED) có sóng 4 vượt điểm gốc, nên cả cấu trúc đẩy kết thúc ngược phía điểm đầu (vi phạm luật "sóng đẩy phải tiến"). Sửa ở EW2: \`classifyMotive\` thêm luật cứng no-net-progress.`,
    `- Ở nhiễu thấp (0,5%) engine tìm gần như đủ pivot (M1 ${pct(r.synthetic[0].m1F1)}) nhưng chỉ gán đúng nhãn ${pct(r.synthetic[0].m2)}: điểm yếu chính là **gán nhãn và bậc**, không phải tìm pivot — đúng trọng tâm EW3–EW4.`,
    `- Precision M1 thấp (engine đặt đầu mút cấu trúc lớn ở chỗ nhãn chuẩn không có pivot) và M5 ≈ ${num(r.weekly.long.walkOOS?.m5FlipsPer20)} lần lật / 20 tuần: cách đếm Tuần đổi liên tục — đúng lỗ hổng L6, L7 (EW2).`,
  ].join("\n");
}

function renderMd(r: any) {
  const W = r.weekly, D: FrameReport = r.daily;
  return `# 05 · Số mốc EW0 — engine hiện tại (${r.engine})

*Sinh tự động bởi \`scripts/elliott-ew0-baseline.ts\` · ${r.generatedAt.slice(0, 10)} · dữ liệu VNINDEX tới ${r.data.asOf} (${r.data.dailyBars} phiên; ${r.data.sources.map((s: any) => `${s.source} ${s.from}→${s.to}`).join(", ")}).*

**Nhãn chuẩn:** \`${r.gold.version}\` (${r.gold.status === "draft" ? "BẢN NHÁP — chờ anh duyệt" : `ĐÃ DUYỆT ${r.gold.approvedAt ?? ""}, khoá mã băm`}), mã băm khối nhãn \`${r.gold.sha256Frames.slice(0, 16)}…\`. Kiểm luật cứng của nhãn: Tuần ${r.gold.ruleViolations.W.length} vi phạm, Ngày ${r.gold.ruleViolations.D.length} vi phạm.

> ${r.gold.status === "draft" ? "Số mốc tính trên **bản nháp**. Khi anh sửa nhãn, chạy lại script để có số mốc chính thức (khoá mã băm) trước EW2." : "Số mốc **chính thức**: nhãn đã duyệt, khoá mã băm."}

## 1. VNINDEX

Bậc chấm: Tuần = ${W.long.degrees.join(" + ")}; Ngày = ${D.degrees.join(" + ")}. Ánh xạ bậc chuẩn → level engine: phép gán đơn điệu **tốt nhất** (rộng rãi với engine cũ).

| Cấu hình | Nến engine thấy | Cửa sổ từ | M0 phủ | M1 F1 (recall / precision) | M2 nhãn (toàn bộ) | M2 ngoài mẫu | M3 top-3 | M4 vị trí (ngoài mẫu, cuốn chiếu) | M5 lật / 20 bước | M7 vi phạm (cây cuối / % bước) |
|---|---|---|---|---|---|---|---|---|---|---|
${frameRows("Tuần · 750 phiên (như hôm nay)", W["750"])}
${frameRows("Tuần · lịch sử dài (EW1)", W.long)}
${frameRows("Ngày (engine chỉ nhìn 500 nến)", D)}

M4 theo bậc — Tuần 750: ${JSON.stringify(W["750"].walkOOS?.m4ByDegree ?? {})} · Tuần dài: ${JSON.stringify(W.long.walkOOS?.m4ByDegree ?? {})} · Ngày: ${JSON.stringify(D.walkOOS?.m4ByDegree ?? {})}.

**M6 lồng Ngày trong Tuần** (mỗi phiên từ 2024): 750 phiên ${pct(r.nesting["750"].m6)} (${r.nesting["750"].steps} phiên) · lịch sử dài ${pct(r.nesting.long.m6)} (${r.nesting.long.steps} phiên).

## 2. Dữ liệu giả (200 chuỗi mỗi mức nhiễu, 2 bậc lớn nhất)

| Nhiễu / nến | M0 phủ | M1 F1 | M1 recall | M2 nhãn | M3 top-3 | M7 |
|---|---|---|---|---|---|---|
${r.synthetic.map((s: SyntheticReport) => `| ${num(s.noise * 100)}% | ${pct(s.m0)} | ${pct(s.m1F1)} | ${pct(s.m1Recall)} | ${pct(s.m2)} | ${pct(s.m3)} | ${s.m7} |`).join("\n")}

## 3. Kết luận

${verdict(W["750"], W.long)}

${findings(r)}

## 4. Định nghĩa (tóm tắt — đầy đủ ở 02 §4)

- **M0** tỉ lệ pivot chuẩn (2 bậc lớn nhất) nằm trong cửa sổ engine nhìn thấy. **M1** ghép pivot cùng loại lệch ≤ 1 tuần / ≤ 3 phiên; precision tính trên đầu mút cấu trúc ở 2 level cao nhất của engine.
- **M2** nhãn khớp ở level được ánh xạ; **M3** tính cả phương án thay thế của engine và của nhãn chuẩn.
- **M4** mỗi bước ngoài mẫu dựng lại cây chỉ với dữ liệu tới bước đó; đúng khi nhãn sóng đang chạy ở level ánh xạ = sóng chuẩn đang chạy.
- **M5** đổi nhãn sóng đang chạy KHÔNG theo thứ tự tự nhiên (1→2→…→5, A→B→C, kết thúc → cấu trúc mới), quy về 20 bước.
- **M6** (bản v0) sóng Ngày lớn nhất đang chạy bắt đầu không sớm hơn sóng Tuần nhỏ nhất đang chạy và, nếu là sóng đẩy, cùng chiều.
- **M7** cấu trúc đẩy vi phạm luật cứng (kiểm độc lập với engine).
`;
}

main().catch((e) => { console.error(e); process.exit(1); });
