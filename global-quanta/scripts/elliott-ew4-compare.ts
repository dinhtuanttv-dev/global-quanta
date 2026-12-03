// Elliott Pro v4 · EW4 — engine v4.2 (v4.1 + điểm theo hướng dẫn, λ chốt trong mẫu) so với EW0 / EW3.
//   npx vite-node scripts/elliott-ew4-compare.ts [thư mục lịch sử]   -> chấm ngoài mẫu MỘT lần, ghi báo cáo 08
//   Nghiệm thu (04 · EW4): M2 và M4 ngoài mẫu (Tuần) ≥ EW0 + 10 điểm %; dữ liệu giả nhiễu thấp (0,5%) M2 ≥ 90%.
//   Ghi thêm so với EW3 (v4.1) để không gán công của EW3 cho hướng dẫn.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
// @ts-expect-error — module JS của Gateway, không có khai báo kiểu
import { createElliottHistory } from "../backend/src/market/elliott/history.js";
import gold from "../src/lib/quant-core/elliott/gold/vnindex.gold.json";
import type { GoldSet } from "../src/lib/quant-core/elliott/eval/gold";
import { runDaily, runNestingJoint, runSynthetic, runWeekly, type Bar, type FrameReport, type SyntheticReport } from "../src/lib/quant-core/elliott/eval/baseline";
import { buildJointV42, buildTreeV42, GUIDE_LAMBDA, WAVE_TREE_V42_VERSION } from "../src/lib/quant-core/elliott/v4/engineV42";
import { GUIDE_WEIGHTS_V1, GUIDELINES_VERSION } from "../src/lib/quant-core/elliott/v4/guidelines";
import ew0 from "../src/lib/quant-core/elliott/eval/ew0-baseline.json";
import ew3 from "../src/lib/quant-core/elliott/eval/ew3-result.json";

const dir = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "gq-elliott-history"));
const g = gold as unknown as GoldSet;
if (g.status === "approved" && createHash("sha256").update(JSON.stringify(g.frames)).digest("hex") !== g.sha256) throw new Error("Nhãn chuẩn không khớp mã băm đã khoá");
const configHash = createHash("sha256").update(JSON.stringify({ GUIDELINES_VERSION, GUIDE_WEIGHTS_V1, GUIDE_LAMBDA })).digest("hex");

async function main() {
  const t0 = Date.now();
  const res = await createElliottHistory({ dir }).get({ symbol: "VNINDEX", tf: "D" });
  const daily: Bar[] = res.rows.map((r: [string, number, number, number, number, number]) => ({ date: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
  const o: any = { version: "EW4-compare-1", engine: WAVE_TREE_V42_VERSION, generatedAt: new Date().toISOString(), data: { asOf: res.asOf, dailyBars: daily.length },
    gold: { version: g.version, status: g.status, approvedAt: g.approvedAt, sha256Locked: g.sha256 },
    config: { guidelines: GUIDELINES_VERSION, weights: GUIDE_WEIGHTS_V1, lambda: GUIDE_LAMBDA, sha256: configHash } };
  o.weekly = runWeekly(daily, g.frames.W, "long", (c) => buildTreeV42(c));
  o.daily = runDaily(daily, g.frames.D, (c) => buildJointV42(c).daily, 1, { dailyCfg: "long" });
  o.nesting = runNestingJoint(daily, "2024-01-01", (c) => buildJointV42(c));
  o.synthetic = [0.005, 0.01, 0.02].map((n) => runSynthetic(200, n, (c) => buildTreeV42(c)));
  o.ew0 = { weekly750: (ew0 as any).weekly["750"], weeklyLong: (ew0 as any).weekly.long, daily: (ew0 as any).daily, synthetic: (ew0 as any).synthetic };
  o.ew3 = { weekly: (ew3 as any).weekly, daily: (ew3 as any).daily, nesting: (ew3 as any).nesting, synthetic: (ew3 as any).synthetic };
  o.gates = gates(o);
  o.runtimeSec = Math.round((Date.now() - t0) / 100) / 10;
  fs.writeFileSync("src/lib/quant-core/elliott/eval/ew4-result.json", JSON.stringify(o, null, 2) + "\n");
  fs.writeFileSync("docs/elliott-pro-v4/08_EW4_KET_QUA.md", renderMd(o));
  console.log(JSON.stringify({ gates: o.gates, nesting: o.nesting, runtimeSec: o.runtimeSec }, null, 1));
}

type Gate = { name: string; baseline: string; value: string; pass: boolean; rule: string };
const pct = (x: number | null | undefined) => (x == null ? "—" : `${(x * 100).toFixed(1).replace(".", ",")}%`);
const num = (x: number | null | undefined) => (x == null ? "—" : String(x).replace(".", ","));

function gates(o: any): Gate[] {
  const W = o.weekly as FrameReport, e = o.ew0;
  const up = (name: string, base: number | null | undefined, v: number | null | undefined): Gate =>
    ({ name, baseline: pct(base), value: pct(v), pass: base != null && v != null && v >= base + 0.1 - 1e-9, rule: "≥ EW0 + 10 điểm %" });
  const s05 = (o.synthetic as SyntheticReport[])[0];
  return [
    up("M2 ngoài mẫu Tuần (so panel 750 phiên)", e.weekly750.staticOOS?.m2Label, W.staticOOS?.m2Label),
    up("M2 ngoài mẫu Tuần (so lịch sử dài v3)", e.weeklyLong.staticOOS?.m2Label, W.staticOOS?.m2Label),
    up("M4 ngoài mẫu Tuần (so panel 750 phiên)", e.weekly750.walkOOS?.m4Position, W.walkOOS?.m4Position),
    up("M4 ngoài mẫu Tuần (so lịch sử dài v3)", e.weeklyLong.walkOOS?.m4Position, W.walkOOS?.m4Position),
    { name: "M2 dữ liệu giả nhiễu 0,5%", baseline: pct(e.synthetic[0].m2), value: pct(s05.m2), pass: (s05.m2 ?? 0) >= 0.9, rule: "≥ 90%" },
  ];
}

function row(label: string, r: FrameReport | undefined) {
  if (!r) return `| ${label} | — | — | — | — | — | — |`;
  const s = r.staticAll, o = r.staticOOS, w = r.walkOOS;
  return `| ${label} | ${pct(o?.m1F1)} | ${pct(o?.m2Label)} (${o?.counted ?? "—"} nhãn) | ${pct(s?.m2Label)} | ${pct(w?.m4Position)} | ${num(w?.m5FlipsPer20)} | ${pct(w?.m7StepsWithViolation)} |`;
}

function renderMd(o: any) {
  const e = o.ew0, x = o.ew3, passAll = (o.gates as Gate[]).every((y) => y.pass);
  const failed = (o.gates as Gate[]).filter((y) => !y.pass).map((y) => y.name);
  const sRow = (name: string, s: SyntheticReport) => `| ${name} | ${num(s.noise * 100)}% | ${pct(s.m1F1)} | ${pct(s.m2)} | ${s.m7} |`;
  const d = (a?: number | null, b?: number | null) => (a == null || b == null ? "—" : `${a >= b ? "+" : ""}${((a - b) * 100).toFixed(1).replace(".", ",")}`);
  return `# 08 · Kết quả EW4 — điểm theo hướng dẫn (${o.engine})

*Sinh tự động bởi \`scripts/elliott-ew4-compare.ts\` · ${o.generatedAt.slice(0, 10)} · VNINDEX tới ${o.data.asOf} (${o.data.dailyBars} phiên).*
*Nhãn chuẩn \`${o.gold.version}\` (${o.gold.status === "approved" ? `ĐÃ DUYỆT ${o.gold.approvedAt}, khoá mã băm \`${String(o.gold.sha256Locked).slice(0, 16)}…\`` : "BẢN NHÁP"}). Cấu hình hướng dẫn \`${o.config.guidelines}\`, λ = ${num(o.config.lambda)}, mã băm cấu hình \`${o.config.sha256.slice(0, 16)}…\` — chốt trước lần chấm này.*

## 1. Engine v4.2 làm gì

Cây v4.1 (EW3) + điểm cộng theo **hướng dẫn** Elliott (\`v4/guidelines.ts\`) cho mỗi cấu trúc đã xong, khi chọn cách chia và khi đếm bậc cao nhất: điểm = λ · Σ trọng số · đặc trưng (mỗi đặc trưng ∈ [−1, 1]).

| Hướng dẫn | Trọng số |
|---|---|
${Object.entries(o.config.weights).map(([k, v]) => `| \`${k}\` | ${num(v as number)} |`).join("\n")}

- Trọng số đặt trước theo sách; **chỉ λ** được chọn trên phần trong mẫu (Tuần 2010→2018, Ngày 2021→2023) + dữ liệu giả: λ ∈ {0; 0,5; 1; 2} → 0,5 (M4 Tuần trong mẫu 46,2%, M5 1,23 — tốt nhất; M2 giả +0,6 / +1,1 / +1,3 điểm %; Ngày trong mẫu M4 35,5%, M5 0,50, không kém λ = 0).
- **Không dùng** quy tắc 3-7-11: không có định nghĩa rõ ở cây này (zigzag có sóng con 5-3-5 = 13 chặng bậc dưới).
- Giao diện, panel, sổ \`ew-scn-1.0\`, v3.1 / v4.0 / v4.1 không đổi.

## 2. Ngoài mẫu: EW0 → EW3 (v4.1) → EW4 (v4.2)

| Engine | M1 F1 ngoài mẫu | M2 ngoài mẫu | M2 toàn bộ | M4 vị trí | M5 lật / 20 | M7 % bước |
|---|---|---|---|---|---|---|
${row("EW0 · v3 Tuần 750 phiên (panel)", e.weekly750)}
${row("EW0 · v3 Tuần lịch sử dài", e.weeklyLong)}
${row("EW3 · v4.1 Tuần", x.weekly)}
${row("**EW4 · v4.2 Tuần**", o.weekly)}
${row("EW0 · v3 Ngày (750 phiên)", e.daily)}
${row("EW3 · v4.1 Ngày (chung với Tuần)", x.daily)}
${row("**EW4 · v4.2 Ngày (chung với Tuần)**", o.daily)}

**So với EW3 (phần do hướng dẫn mang lại):** Tuần M2 ngoài mẫu ${d(o.weekly.staticOOS?.m2Label, x.weekly.staticOOS?.m2Label)} điểm %, M4 ${d(o.weekly.walkOOS?.m4Position, x.weekly.walkOOS?.m4Position)}; Ngày M2 ${d(o.daily.staticOOS?.m2Label, x.daily.staticOOS?.m2Label)}, M4 ${d(o.daily.walkOOS?.m4Position, x.daily.walkOOS?.m4Position)}; M5 Tuần ${num(x.weekly.walkOOS?.m5FlipsPer20)} → ${num(o.weekly.walkOOS?.m5FlipsPer20)}, Ngày ${num(x.daily.walkOOS?.m5FlipsPer20)} → ${num(o.daily.walkOOS?.m5FlipsPer20)}.

M6 lồng Ngày trong Tuần (từ 2024): ${pct(o.nesting.m6)}, phủ ${pct(o.nesting.coverage)} (EW3: ${pct(x.nesting.m6)}, phủ ${pct(x.nesting.coverage)}).

### Dữ liệu giả (200 chuỗi mỗi mức nhiễu)

| Engine | Nhiễu | M1 F1 | M2 nhãn | M7 |
|---|---|---|---|---|
${(e.synthetic as SyntheticReport[]).map((s) => sRow("v3 (EW0)", s)).join("\n")}
${(x.synthetic as SyntheticReport[]).map((s) => sRow("v4.1 (EW3)", s)).join("\n")}
${(o.synthetic as SyntheticReport[]).map((s) => sRow("**v4.2 (EW4)**", s)).join("\n")}

## 3. Nghiệm thu EW4

| Cổng | EW0 | v4.2 | Điều kiện | Kết quả |
|---|---|---|---|---|
${(o.gates as Gate[]).map((y) => `| ${y.name} | ${y.baseline} | ${y.value} | ${y.rule} | ${y.pass ? "ĐẠT" : "KHÔNG ĐẠT"} |`).join("\n")}

**${passAll ? "EW4 ĐẠT cả các cổng." : `EW4 KHÔNG ĐẠT đủ cổng (trượt: ${failed.join("; ")}).`}** Các cổng M2 / M4 so với EW0 phần lớn do EW3 (cây v4.1) mang lại — xem dòng "So với EW3" ở trên.

## 4. Vì sao dữ liệu giả chưa tới 90% (chẩn đoán trong mẫu, v4.1, 200 chuỗi)

| Nhiễu | Nhãn chuẩn đúng ở **một bậc bất kỳ** của engine | Đúng ở bậc được ánh xạ (= M2) |
|---|---|---|
| 0,5% | 63,2% | 46,6% |
| 1% | 60,0% | 44,2% |

- **~37% nhãn sai ở mọi bậc:** lỗi cấu trúc (chọn sai điểm chia), hướng dẫn chỉ xếp lại các cấu trúc hợp lệ nên sửa được rất ít.
- **~16% nhãn đúng nhưng nằm sai tầng:** bậc theo biên độ — sóng đẩy không có nhịp hồi đủ lớn là MỘT chặng ở thang trên cùng còn sóng điều chỉnh sau nó là BA chặng, nên cùng một bậc (primary / intermediate) rơi vào hai tầng khác nhau.
- Việc tiếp theo nếu muốn đạt cổng này: **chuẩn hoá bậc** (gộp / tách tầng để cùng bậc cùng tầng) trước khi chấm hướng dẫn. Không chỉnh trọng số để ép số liệu giả.

## 5. Kết luận

${passAll ? "v4.2 đạt EW4." : "v4.2 **không** đạt đủ EW4."} Đây là kiểm độ đúng của cách đếm, **không** phải lợi thế giao dịch. Engine vẫn là THỰC NGHIỆM; mặc định trên giao diện chỉ đổi sau EW7 (EW-r1).
`;
}

main().catch((e) => { console.error(e); process.exit(1); });
