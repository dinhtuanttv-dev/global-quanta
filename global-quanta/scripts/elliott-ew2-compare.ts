// Elliott Pro v4 · EW2 — so engine v3 (ew-v3.1) với v4 (ew-v4.0: neo cực trị lớn + pivot đa thang + luật "sóng đẩy phải tiến").
//   npx vite-node scripts/elliott-ew2-compare.ts is  [thư mục lịch sử]   -> chỉ trong mẫu + dữ liệu giả (dùng khi thiết kế)
//   npx vite-node scripts/elliott-ew2-compare.ts oos [thư mục lịch sử]   -> chấm ngoài mẫu MỘT lần, ghi báo cáo 06
//   Nghiệm thu (04 · EW2): M5 giảm ≥ 50% so với EW0; M1 ngoài mẫu không giảm.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
// @ts-expect-error — module JS của Gateway, không có khai báo kiểu
import { createElliottHistory } from "../backend/src/market/elliott/history.js";
import gold from "../src/lib/quant-core/elliott/gold/vnindex.gold.json";
import type { GoldSet } from "../src/lib/quant-core/elliott/eval/gold";
import { runDaily, runNesting, runSynthetic, runWeekly, v3Engine, type Bar, type Engine, type FrameReport, type SyntheticReport } from "../src/lib/quant-core/elliott/eval/baseline";
import { buildWaveTreeV4, WAVE_TREE_V4_VERSION } from "../src/lib/quant-core/elliott/v4/waveTreeV4";
import { WAVE_TREE_VERSION } from "../src/lib/quant-core/elliott/v3/waveTree";
import ew0 from "../src/lib/quant-core/elliott/eval/ew0-baseline.json";

const mode = process.argv[2] === "oos" ? "oos" : "is";
const dir = path.resolve(process.argv[3] ?? path.join(os.tmpdir(), "gq-elliott-history"));
const g = gold as unknown as GoldSet;
// Nhãn đã duyệt phải khớp mã băm đã khoá — không chấm trên nhãn bị sửa ngoài quy trình duyệt.
if (g.status === "approved" && createHash("sha256").update(JSON.stringify(g.frames)).digest("hex") !== g.sha256) throw new Error("Nhãn chuẩn không khớp mã băm đã khoá");
const v4: Engine = (c) => buildWaveTreeV4(c);
// Khoảng cuốn chiếu TRONG MẪU (thiết kế): Tuần 2010→2018 (sau neo đáy 2009), Ngày 2021→2023.
const IS = { W: { walkFrom: "2010-01-01", walkTo: g.frames.W.inSampleUntil }, D: { walkFrom: "2021-01-01", walkTo: g.frames.D.inSampleUntil } };

async function main() {
  const t0 = Date.now();
  const res = await createElliottHistory({ dir }).get({ symbol: "VNINDEX", tf: "D" });
  const daily: Bar[] = res.rows.map((r: [string, number, number, number, number, number]) => ({ date: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
  const synthNoise = [0.005, 0.01, 0.02];
  const synth = (e: Engine) => synthNoise.map((n) => runSynthetic(200, n, e));
  const out: any = { version: "EW2-compare-1", mode, engines: { v3: WAVE_TREE_VERSION, v4: WAVE_TREE_V4_VERSION }, generatedAt: new Date().toISOString(),
    data: { asOf: res.asOf, dailyBars: daily.length }, gold: { version: g.version, status: g.status, approvedAt: g.approvedAt, sha256Locked: g.sha256, sha256Frames: createHash("sha256").update(JSON.stringify(g.frames)).digest("hex") } };
  if (mode === "is") {
    out.weekly = {
      v3_750: runWeekly(daily, g.frames.W, "750", v3Engine, IS.W), v3_long: runWeekly(daily, g.frames.W, "long", v3Engine, IS.W),
      v4_long: runWeekly(daily, g.frames.W, "long", v4, IS.W),
    };
    out.daily = { v3: runDaily(daily, g.frames.D, v3Engine, 1, IS.D), v4: runDaily(daily, g.frames.D, v4, 1, { ...IS.D, dailyCfg: "long" }) };
    out.synthetic = { v3: synth(v3Engine), v4: synth(v4) };
    out.runtimeSec = Math.round((Date.now() - t0) / 100) / 10;
    console.log(JSON.stringify(summary(out), null, 1));
    return;
  }
  out.weekly = { v4_long: runWeekly(daily, g.frames.W, "long", v4) };
  out.daily = { v4: runDaily(daily, g.frames.D, v4, 1, { dailyCfg: "long" }) };
  out.nesting = { v4: runNesting(daily, "2024-01-01", "long", v4, 1, "long") };
  out.synthetic = { v4: synth(v4) };
  out.ew0 = { weekly750: (ew0 as any).weekly["750"], weeklyLong: (ew0 as any).weekly.long, daily: (ew0 as any).daily, nesting: (ew0 as any).nesting, synthetic: (ew0 as any).synthetic };
  out.gates = gates(out);
  out.runtimeSec = Math.round((Date.now() - t0) / 100) / 10;
  fs.writeFileSync("src/lib/quant-core/elliott/eval/ew2-result.json", JSON.stringify(out, null, 2) + "\n");
  fs.writeFileSync("docs/elliott-pro-v4/06_EW2_KET_QUA.md", renderMd(out));
  console.log(JSON.stringify({ ...summary(out), gates: out.gates }, null, 1));
}

const brief = (r: FrameReport) => ({ bars: r.bars, from: r.staticAll?.windowFrom, m0: r.staticAll?.m0Coverage, m1All: r.staticAll?.m1F1, m1IS: r.staticIS?.m1F1, m1OOS: r.staticOOS?.m1F1,
  m2: r.staticAll?.m2Label, m4: r.walkOOS?.m4Position, m5: r.walkOOS?.m5FlipsPer20, m7: r.walkOOS?.m7StepsWithViolation });
function summary(o: any) {
  const map = (x: any) => Object.fromEntries(Object.entries(x ?? {}).map(([k, v]) => [k, brief(v as FrameReport)]));
  return { weekly: map(o.weekly), daily: map(o.daily), nesting: o.nesting, synthetic: o.synthetic, runtimeSec: o.runtimeSec };
}

type Gate = { name: string; baseline: number | null; value: number | null; pass: boolean; rule: string };
function gates(o: any): Gate[] {
  const W = o.weekly.v4_long as FrameReport, D = o.daily.v4 as FrameReport, e = o.ew0;
  const m5 = (name: string, base: number | null, v: number | null | undefined): Gate =>
    ({ name, baseline: base, value: v ?? null, pass: base != null && v != null && v <= base * 0.5, rule: "≤ 50% số mốc EW0" });
  const m1 = (name: string, base: number | null, v: number | null | undefined): Gate =>
    ({ name, baseline: base, value: v ?? null, pass: base != null && v != null && v >= base, rule: "≥ số mốc EW0" });
  return [
    m5("M5 Tuần (so cấu hình panel 750 phiên)", e.weekly750.walkOOS?.m5FlipsPer20 ?? null, W.walkOOS?.m5FlipsPer20),
    m5("M5 Tuần (so lịch sử dài v3)", e.weeklyLong.walkOOS?.m5FlipsPer20 ?? null, W.walkOOS?.m5FlipsPer20),
    m5("M5 Ngày", e.daily.walkOOS?.m5FlipsPer20 ?? null, D.walkOOS?.m5FlipsPer20),
    m1("M1 F1 ngoài mẫu Tuần (so 750 phiên)", e.weekly750.staticOOS?.m1F1 ?? null, W.staticOOS?.m1F1),
    m1("M1 F1 ngoài mẫu Tuần (so lịch sử dài v3)", e.weeklyLong.staticOOS?.m1F1 ?? null, W.staticOOS?.m1F1),
    m1("M1 F1 ngoài mẫu Ngày", e.daily.staticOOS?.m1F1 ?? null, D.staticOOS?.m1F1),
  ];
}

const pct = (x: number | null | undefined) => (x == null ? "—" : `${(x * 100).toFixed(1).replace(".", ",")}%`);
const num = (x: number | null | undefined) => (x == null ? "—" : String(x).replace(".", ","));
function row(label: string, r: FrameReport | undefined) {
  if (!r) return `| ${label} | — | — | — | — | — | — | — | — | — |`;
  const s = r.staticAll, o = r.staticOOS, w = r.walkOOS;
  return `| ${label} | ${r.bars} | ${s?.windowFrom ?? "—"} | ${pct(s?.m0Coverage)} | ${pct(s?.m1F1)} | ${pct(o?.m1F1)} | ${pct(s?.m2Label)} | ${pct(w?.m4Position)} | ${num(w?.m5FlipsPer20)} | ${pct(w?.m7StepsWithViolation)} |`;
}

/** Lịch sử thiết kế trong mẫu + bóc tách. Số đo trong mẫu chép từ các lần chạy thử 03/12/2026 (Tuần 2010→2018, Ngày 2021→2023). */
function notes(o: any) {
  const e = o.ew0;
  return `## 4. Cách chọn thiết kế (chỉ trong mẫu) và điểm yếu

Cuốn chiếu trong mẫu: Tuần 2010→2018, Ngày 2021→2023; dữ liệu giả 200 chuỗi × nhiễu 0,5% / 1%.

| Phương án (trong mẫu) | M5 Tuần | M4 Tuần | M5 Ngày | M4 Ngày | Giả M2 (0,5% / 1%) | Quyết định |
|---|---|---|---|---|---|---|
| v3 (Tuần dài / Ngày 750) | 3,98 | 5,8% | 4,36 | 2,8% | 67,8% / 37,6% | số mốc |
| Neo + hạng pivot + L10 | 4,11 | 5,7% | 4,66 | 3,3% | 65,0% / 39,3% | M5 không giảm → tìm nguyên nhân lật |
| + chỉ pivot đã xác nhận | — | — | — | — | — | số lần lật (mọi bậc) chỉ giảm 22% Tuần / 18% Ngày, bỏ |
| + chốt cấu trúc theo tiền tố (cửa sổ 6 / 8 / 10 nút) | 3,98–4,11 | ≤ 5,7% | 4,34–4,63 | ≤ 3,5% | 21,5–63,7% / 17,3–39,8% | không giúp, bỏ |
| + nhãn mở đầu theo số sóng con | 2,55 | 12,5% | 3,04 | 21,5% | 65,0% / 39,9% | còn lật 1 ↔ A |
| **+ nhãn mở đầu theo xen kẽ (v4.0)** | **0,95** | **21,5%** | **0,48** | **41,4%** | **65,1% / 40,0%** | **chốt** |
| v4.0 bỏ neo | 0,95 | 21,5% | 0,56 | 41,0% | 63,5% / 39,3% | neo cần để cây Tuần phủ 2009→ |
| v4.0 bỏ hạng pivot | 0,61 | 23,2% | 0,56 | 41,4% | 62,7% / 38,1% | lẫn lộn; giữ thiết kế đã định trước |

Điểm yếu:
- **M4 ngoài mẫu tăng ít** (Tuần ${pct(e.weekly750.walkOOS?.m4Position)} → ${pct(o.weekly.v4_long.walkOOS?.m4Position)}, Ngày ${pct(e.daily.walkOOS?.m4Position)} → ${pct(o.daily.v4.walkOOS?.m4Position)}), thấp hơn nhiều so với trong mẫu (21,5% / 41,4%). Cách đếm ổn định hơn nhưng chưa đúng hơn bao nhiêu. Gán bậc tuyệt đối (EW3) và điểm theo hướng dẫn (EW4) mới nhắm vào M2 / M4.
- **M6 lồng Ngày trong Tuần giảm** (${pct(e.nesting["750"].m6)} → ${pct(o.nesting.v4.m6)}): hai khung vẫn dựng độc lập; EW3 xử lý.
- **M2 Ngày giảm nhẹ** (${pct(e.daily.staticAll?.m2Label)} → ${pct(o.daily.v4.staticAll?.m2Label)}); dữ liệu giả nhiễu 0,5%: M2 67,8% → 65,1%. M7 về 0 ở mọi mức nhiễu.
- M5 qua cổng sát ngưỡng (Tuần −56%, Ngày −53%). M1 ngoài mẫu Tuần bằng đúng cấu hình 750 phiên (không tăng).
- Chế độ \`is\` của script cũng in M1 tĩnh trên cây toàn chuỗi (cây này phủ cả phần ngoài mẫu). Thiết kế đã chốt trước lần in đó và không đổi sau.`;
}

function renderMd(o: any) {
  const e = o.ew0, passAll = (o.gates as Gate[]).every((x) => x.pass);
  const synthRow = (name: string, s: SyntheticReport) => `| ${name} | ${num(s.noise * 100)}% | ${pct(s.m1F1)} | ${pct(s.m2)} | ${pct(s.m3)} | ${s.m7} |`;
  return `# 06 · Kết quả EW2 — pivot đa thang và neo (${o.engines.v4})

*Sinh tự động bởi \`scripts/elliott-ew2-compare.ts oos\` · ${o.generatedAt.slice(0, 10)} · VNINDEX tới ${o.data.asOf} (${o.data.dailyBars} phiên).*
*Nhãn chuẩn \`${o.gold.version}\` (${o.gold.status === "draft" ? "BẢN NHÁP — chờ anh duyệt" : `ĐÃ DUYỆT ${o.gold.approvedAt ?? ""}, khoá mã băm`}), mã băm \`${o.gold.sha256Frames.slice(0, 16)}…\` — cùng bản EW0.*

## 1. Engine v4.0 làm gì

- **Neo cực trị lớn:** trên zigzag thang ×8 của cả chuỗi dài, lấy đáy thấp nhất và đỉnh cao nhất trong 1.000 nến cuối; cây sóng bắt đầu từ điểm **cũ hơn** trong hai điểm đó (VNINDEX hôm nay: Tuần neo ${o.weekly.v4_long.staticAll?.windowFrom ?? "—"}, Ngày neo ${o.daily.v4.staticAll?.windowFrom ?? "—"}). Không còn cửa sổ 500 nến trượt.
- **Ngưỡng nền dính:** ATR% trung vị 1.000 nến, lượng tử theo bước log 2^(1/4) → pivot cũ không bị tính lại vì ATR dao động nhẹ.
- **Pivot đa thang:** mỗi pivot có hạng 0–3 (có mặt ở zigzag ×2 / ×4 / ×8); cấu trúc 3 / 5 sóng bắt đầu và kết thúc ở pivot lớn được cộng điểm (0,15 × hạng mỗi đầu).
- **Sửa L10:** sóng đẩy mà điểm cuối không vượt điểm gốc theo chiều sóng 1 bị loại.
- **Nhãn mở đầu theo xen kẽ:** chặng đơn ở mép phải (vừa xong một cấu trúc) mang nhãn 1 hoặc A của cấu trúc kế tiếp; chọn A nếu cấu trúc liền trước ở cùng bậc là sóng đẩy, chọn 1 nếu là điều chỉnh. v3 để trống nhãn ở bước này, sau đó đoán 1 / A theo số sóng con của chặng đang chạy — hai nguồn lật chính của M5 (đo trong mẫu: khoảng 55% "mất nhãn", khoảng 25% "1 ↔ A").
- Tham số chốt trước khi chấm ngoài mẫu: chỉ dùng phần trong mẫu của nhãn (Tuần ≤ 2018, Ngày ≤ 2023) và dữ liệu giả khi thiết kế; ngoài mẫu chạy một lần.
- Engine v3.1 (đang chạy trên panel và sổ \`ew-scn-1.0\`) **không đổi**: các tuỳ chọn mới chỉ bật khi v4 gọi. Giao diện chưa đổi (EW5).

## 2. So với số mốc EW0

| Engine · cấu hình | Nến | Cửa sổ từ | M0 phủ | M1 F1 (toàn bộ) | M1 F1 ngoài mẫu | M2 nhãn | M4 vị trí (ngoài mẫu) | M5 lật / 20 (ngoài mẫu) | M7 % bước |
|---|---|---|---|---|---|---|---|---|---|
${row("EW0 · v3 Tuần 750 phiên (panel)", e.weekly750)}
${row("EW0 · v3 Tuần lịch sử dài", e.weeklyLong)}
${row("**EW2 · v4 Tuần lịch sử dài**", o.weekly.v4_long)}
${row("EW0 · v3 Ngày (750 phiên)", e.daily)}
${row("**EW2 · v4 Ngày lịch sử dài**", o.daily.v4)}

M6 lồng Ngày trong Tuần (từ 2024): EW0 750 phiên ${pct(e.nesting["750"].m6)} · EW0 dài ${pct(e.nesting.long.m6)} · **v4 ${pct(o.nesting.v4.m6)}** (${o.nesting.v4.steps} phiên). Lồng chặt là việc của EW3.

### Dữ liệu giả (200 chuỗi mỗi mức nhiễu)

| Engine | Nhiễu | M1 F1 | M2 nhãn | M3 top-3 | M7 |
|---|---|---|---|---|---|
${(e.synthetic as SyntheticReport[]).map((s) => synthRow("v3 (EW0)", s)).join("\n")}
${(o.synthetic.v4 as SyntheticReport[]).map((s) => synthRow("**v4**", s)).join("\n")}

## 3. Nghiệm thu EW2

| Cổng | EW0 | v4 | Điều kiện | Kết quả |
|---|---|---|---|---|
${(o.gates as Gate[]).map((x) => `| ${x.name} | ${x.name.startsWith("M5") ? num(x.baseline) : pct(x.baseline)} | ${x.name.startsWith("M5") ? num(x.value) : pct(x.value)} | ${x.rule} | ${x.pass ? "ĐẠT" : "KHÔNG ĐẠT"} |`).join("\n")}

${notes(o)}

## 5. Kết luận

**${passAll ? "EW2 ĐẠT cả các cổng." : "EW2 KHÔNG ĐẠT đủ cổng."}** — ${passAll ? "v4.0 là nền cho EW3 (bậc tuyệt đối + lồng Tháng → Tuần → Ngày)." : "ghi rõ cổng trượt ở bảng trên; v4.0 vẫn là nền cho EW3 nhưng không được nói là ổn định hơn ở các cổng trượt."} Đây là kiểm độ đúng / độ ổn định của cách đếm, **không** phải lợi thế giao dịch. ${o.gold.status === "draft" ? "Số đo trên nhãn **bản nháp**; chạy lại khi anh duyệt nhãn." : "Số đo trên nhãn **đã duyệt** (khoá mã băm)."}
`;
}

main().catch((e) => { console.error(e); process.exit(1); });
