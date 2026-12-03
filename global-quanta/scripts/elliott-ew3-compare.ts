// Elliott Pro v4 · EW3 — engine v4.1 (cây từ trên xuống theo bậc biên độ + phân tích chung Tuần -> Ngày) so với EW0 / EW2.
//   npx vite-node scripts/elliott-ew3-compare.ts is  [thư mục lịch sử]   -> chỉ trong mẫu + dữ liệu giả (dùng khi thiết kế)
//   npx vite-node scripts/elliott-ew3-compare.ts oos [thư mục lịch sử]   -> chấm ngoài mẫu MỘT lần, ghi báo cáo 07
//   Nghiệm thu (04 · EW3): M6 = 100% (đặt thêm trước khi chấm: tỉ lệ phủ ≥ 90%); M2 ngoài mẫu (Tuần) ≥ EW0 + 10 điểm %; M7 = 0.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
// @ts-expect-error — module JS của Gateway, không có khai báo kiểu
import { createElliottHistory } from "../backend/src/market/elliott/history.js";
import gold from "../src/lib/quant-core/elliott/gold/vnindex.gold.json";
import type { GoldSet } from "../src/lib/quant-core/elliott/eval/gold";
import { runDaily, runNestingJoint, runSynthetic, runWeekly, type Bar, type Engine, type FrameReport, type SyntheticReport } from "../src/lib/quant-core/elliott/eval/baseline";
import { buildScaleTree, WAVE_TREE_V41_VERSION } from "../src/lib/quant-core/elliott/v4/scaleTree";
import { buildJoint } from "../src/lib/quant-core/elliott/v4/jointParse";
import ew0 from "../src/lib/quant-core/elliott/eval/ew0-baseline.json";
import ew2 from "../src/lib/quant-core/elliott/eval/ew2-result.json";

const mode = process.argv[2] === "oos" ? "oos" : "is";
const dir = path.resolve(process.argv[3] ?? path.join(os.tmpdir(), "gq-elliott-history"));
const g = gold as unknown as GoldSet;
// Nhãn đã duyệt phải khớp mã băm đã khoá — không chấm trên nhãn bị sửa ngoài quy trình duyệt.
if (g.status === "approved" && createHash("sha256").update(JSON.stringify(g.frames)).digest("hex") !== g.sha256) throw new Error("Nhãn chuẩn không khớp mã băm đã khoá");
const W41: Engine = (c) => buildScaleTree(c);
const D41: Engine = (c) => buildJoint(c).daily;
const IS = { W: { walkFrom: "2010-01-01", walkTo: g.frames.W.inSampleUntil }, D: { walkFrom: "2021-01-01", walkTo: g.frames.D.inSampleUntil } };
const M6_MIN_COVERAGE = 0.9;

async function main() {
  const t0 = Date.now();
  const res = await createElliottHistory({ dir }).get({ symbol: "VNINDEX", tf: "D" });
  const daily: Bar[] = res.rows.map((r: [string, number, number, number, number, number]) => ({ date: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
  const out: any = { version: "EW3-compare-1", mode, engine: WAVE_TREE_V41_VERSION, generatedAt: new Date().toISOString(), data: { asOf: res.asOf, dailyBars: daily.length },
    gold: { version: g.version, status: g.status, approvedAt: g.approvedAt, sha256Locked: g.sha256, sha256Frames: createHash("sha256").update(JSON.stringify(g.frames)).digest("hex") } };
  const synth = () => [0.005, 0.01, 0.02].map((n) => runSynthetic(200, n, W41));
  if (mode === "is") {
    out.weekly = runWeekly(daily, g.frames.W, "long", W41, IS.W);
    out.daily = runDaily(daily, g.frames.D, D41, 1, { ...IS.D, dailyCfg: "long" });
    out.nesting = runNestingJoint(daily, IS.D.walkFrom, buildJoint, 1, IS.D.walkTo);
    out.synthetic = synth();
    out.runtimeSec = Math.round((Date.now() - t0) / 100) / 10;
    console.log(JSON.stringify({ weekly: brief(out.weekly, true), daily: brief(out.daily, true), nesting: out.nesting, synthetic: out.synthetic, runtimeSec: out.runtimeSec }, null, 1));
    return;
  }
  out.weekly = runWeekly(daily, g.frames.W, "long", W41);
  out.daily = runDaily(daily, g.frames.D, D41, 1, { dailyCfg: "long" });
  out.nesting = runNestingJoint(daily, "2024-01-01", buildJoint);
  out.synthetic = synth();
  out.ew0 = { weekly750: (ew0 as any).weekly["750"], weeklyLong: (ew0 as any).weekly.long, daily: (ew0 as any).daily, nesting: (ew0 as any).nesting, synthetic: (ew0 as any).synthetic };
  out.ew2 = { weekly: (ew2 as any).weekly.v4_long, daily: (ew2 as any).daily.v4, nesting: (ew2 as any).nesting.v4, synthetic: (ew2 as any).synthetic.v4 };
  out.gates = gates(out);
  out.runtimeSec = Math.round((Date.now() - t0) / 100) / 10;
  fs.writeFileSync("src/lib/quant-core/elliott/eval/ew3-result.json", JSON.stringify(out, null, 2) + "\n");
  fs.writeFileSync("docs/elliott-pro-v4/07_EW3_KET_QUA.md", renderMd(out));
  console.log(JSON.stringify({ weekly: brief(out.weekly, false), daily: brief(out.daily, false), nesting: out.nesting, gates: out.gates, runtimeSec: out.runtimeSec }, null, 1));
}

/** Chế độ trong mẫu KHÔNG in số ngoài mẫu (tránh nhìn trước khi thiết kế). */
const brief = (r: FrameReport, isOnly: boolean) => ({ bars: r.bars, from: r.staticAll?.windowFrom, m1IS: r.staticIS?.m1F1, m2IS: r.staticIS?.m2Label,
  ...(isOnly ? {} : { m0: r.staticAll?.m0Coverage, m1OOS: r.staticOOS?.m1F1, m2OOS: r.staticOOS?.m2Label, counted: r.staticOOS?.counted }),
  m4: r.walkOOS?.m4Position, m5: r.walkOOS?.m5FlipsPer20, m7: r.walkOOS?.m7StepsWithViolation });

type Gate = { name: string; baseline: string; value: string; pass: boolean; rule: string };
const pct = (x: number | null | undefined) => (x == null ? "—" : `${(x * 100).toFixed(1).replace(".", ",")}%`);
const num = (x: number | null | undefined) => (x == null ? "—" : String(x).replace(".", ","));

function gates(o: any): Gate[] {
  const W = o.weekly as FrameReport, D = o.daily as FrameReport, e = o.ew0, n = o.nesting;
  const m2 = W.staticOOS?.m2Label ?? null;
  const m2Gate = (name: string, base: number | null): Gate =>
    ({ name, baseline: pct(base), value: pct(m2), pass: base != null && m2 != null && m2 >= base + 0.1 - 1e-9, rule: "≥ EW0 + 10 điểm %" });
  const m7 = [W.staticAll?.m7Violations ?? 0, D.staticAll?.m7Violations ?? 0, ...(o.synthetic as SyntheticReport[]).map((s) => s.m7)].reduce((a, b) => a + b, 0);
  const m7Walk = Math.max(W.walkOOS?.m7StepsWithViolation ?? 0, D.walkOOS?.m7StepsWithViolation ?? 0);
  return [
    { name: "M6 lồng Ngày trong Tuần (từ 2024)", baseline: pct(e.nesting["750"].m6), value: `${pct(n.m6)} (phủ ${pct(n.coverage)}, ${n.steps}/${n.total} phiên)`, pass: n.m6 === 1 && (n.coverage ?? 0) >= M6_MIN_COVERAGE, rule: "= 100% và phủ ≥ 90%" },
    m2Gate("M2 ngoài mẫu Tuần (so panel 750 phiên)", e.weekly750.staticOOS?.m2Label ?? null),
    m2Gate("M2 ngoài mẫu Tuần (so lịch sử dài v3)", e.weeklyLong.staticOOS?.m2Label ?? null),
    { name: "M7 vi phạm luật cứng (cây cuối Tuần + Ngày + 600 chuỗi giả; % bước cuốn chiếu)", baseline: "—", value: `${m7} cấu trúc · ${pct(m7Walk)} bước`, pass: m7 === 0 && m7Walk === 0, rule: "= 0" },
  ];
}

function row(label: string, r: FrameReport | undefined) {
  if (!r) return `| ${label} | — | — | — | — | — | — | — | — |`;
  const s = r.staticAll, o = r.staticOOS, w = r.walkOOS;
  return `| ${label} | ${s?.windowFrom ?? "—"} | ${pct(s?.m0Coverage)} | ${pct(o?.m1F1)} | ${pct(o?.m2Label)} (${o?.counted ?? "—"} nhãn) | ${pct(s?.m2Label)} | ${pct(w?.m4Position)} | ${num(w?.m5FlipsPer20)} | ${pct(w?.m7StepsWithViolation)} |`;
}

function notes() {
  return `## 4. Cách chọn thiết kế (chỉ trong mẫu) và điểm yếu

Cuốn chiếu trong mẫu: Tuần 2010→2018, Ngày 2021→2023; dữ liệu giả 200 chuỗi × nhiễu 0,5% / 1% / 2%. Ngoài mẫu chạy một lần sau khi chốt.

**Khung Tuần (trong mẫu)**

| Phương án | M1 trong mẫu | M2 trong mẫu | M4 | M5 | Giả M2 (0,5 / 1 / 2%) | Quyết định |
|---|---|---|---|---|---|---|
| v4.0 (EW2, dựng từ dưới lên) | 28,6% | 0,0% | 21,5% | 0,95 | 65,1 / 40,0 / 20,3% | số so sánh |
| v4.1a: từ trên xuống, chia sóng con ngưỡng ×0,5 / 0,35 / 0,7 | 55,6% | 50,0% | 17,7% | 1,73 | 26,1 / 25,6 / 22,5% | giả kém: ngưỡng cố định bỏ sót sóng 2 / 4 nhỏ |
| v4.1b: quét ngưỡng mịn | 50,0% | 50,0% | 22,9% | 2,58 | 35,9 / 34,6 / 29,2% | sóng 4 nhỏ hơn sóng con của sóng 3 kéo dài → không ngưỡng nào tách được |
| v4.1c: **chọn điểm chia** (2 hoặc 4 điểm xoay) theo cấu trúc hợp lệ điểm cao nhất | 29,9% | 66,7% | 46,0% | 1,30 | 46,3 / 44,5 / 39,7% | bước quyết định |
| **v4.1 (chốt): + hai lượt, sóng con theo loại mà bậc trên chờ** | **37,5%** | **66,7%** | **46,0%** | **1,30** | **47,8 / 45,2 / 40,3%** | **chốt** |
| v4.1 với bậc trên cùng ≥ 2 chặng | 37,5% | 66,7% | 37,5% | 2,08 | 42,5 / 40,8 / 37,5% | kém hơn, bỏ |
| Độ nhạy: thưởng loại sóng 0 / 1,6; ≤ 9 / 17 chặng mịn | 29,9–55,6% | 50,0–66,7% | 45,4–46,7% | 1,21–1,41 | 46,2–50,9% (0,5%) | phẳng → giữ 0,8 / 13 |

**Khung Ngày (phân tích chung, trong mẫu 2021→2023):** M4 35,0% (v4.0 độc lập: 41,4%), M5 0,52 (0,48), M1 trong mẫu 100%, M2 trong mẫu 33,3%; M6 trong mẫu 100% với phủ 99,9% (747 / 748 phiên).

Điểm yếu đã biết trước khi chấm ngoài mẫu:
- **Dữ liệu giả nhiễu thấp kém v4.0** (M2 47,8% so với 65,1% ở nhiễu 0,5%), hơn v4.0 ở nhiễu 1% / 2%. Nguyên nhân chính còn lại: bậc theo biên độ — một sóng đẩy không có nhịp hồi đủ lớn là MỘT chặng ở thang trên cùng, còn sóng điều chỉnh sau nó là BA chặng, nên cùng một bậc nằm ở hai tầng.
- **M5 Tuần cao hơn v4.0** (1,30 so với 0,95 trong mẫu), vẫn dưới một phần ba EW0.
- M4 Ngày thấp hơn v4.0 độc lập trong mẫu: Ngày giờ phải theo cách đếm Tuần.
- Khung Tháng chưa đo (không có nhãn chuẩn Tháng); bậc theo thời lượng chưa dùng (nhãn nháp VNINDEX không theo bảng thời lượng sách: sóng ③ bậc primary kéo dài 10 năm).`;
}

function renderMd(o: any) {
  const e = o.ew0, x = o.ew2, passAll = (o.gates as Gate[]).every((y) => y.pass);
  const sRow = (name: string, s: SyntheticReport) => `| ${name} | ${num(s.noise * 100)}% | ${pct(s.m1F1)} | ${pct(s.m2)} | ${pct(s.m3)} | ${s.m7} |`;
  return `# 07 · Kết quả EW3 — bậc tuyệt đối và lồng Tuần → Ngày (${o.engine})

*Sinh tự động bởi \`scripts/elliott-ew3-compare.ts oos\` · ${o.generatedAt.slice(0, 10)} · VNINDEX tới ${o.data.asOf} (${o.data.dailyBars} phiên).*
*Nhãn chuẩn \`${o.gold.version}\` (${o.gold.status === "draft" ? "BẢN NHÁP — chờ anh duyệt" : `ĐÃ DUYỆT ${o.gold.approvedAt ?? ""}, khoá mã băm`}), mã băm \`${o.gold.sha256Frames.slice(0, 16)}…\` — cùng bản EW0 / EW2.*

## 1. Engine v4.1 làm gì

- **Cây từ trên xuống, bậc theo thang biên độ cố định** (\`v4/degree.ts\`: 1%, 2%, 4% … 128%, chung cho mọi khung). Các chặng ở thang cao nhất còn ≥ 3 chặng là sóng bậc cao nhất; mỗi sóng được chia thành sóng con bằng cách **chọn 2 hoặc 4 điểm xoay** bên trong sao cho thành MỘT cấu trúc hợp lệ có điểm cao nhất (luật cứng, Fibonacci, chữ ký sóng con), cộng điểm khi đúng loại mà bậc trên chờ (sóng 1 / 3 / 5 / A / C → đẩy; 2 / 4 / B → điều chỉnh). Đệ quy tới thang nền (\`v4/scaleTree.ts\`).
- **Phân tích chung Tuần → Ngày** (\`v4/jointParse.ts\`): đếm Tuần trước; mọi pivot Tuần đặt về đúng phiên tạo đỉnh / đáy; cây Ngày giữ nguyên các bậc và nhãn của Tuần, chỉ chia tiếp các sóng nhỏ nhất bằng dữ liệu ngày. Ngày không thể mâu thuẫn với Tuần.
- Giữ từ EW2: neo cực trị lớn, luật "sóng đẩy phải tiến" (L10), sóng mở đầu ở mép phải mang nhãn 1 / A theo xen kẽ; đoạn hồi sau cực trị cuối chỉ thành sóng mới ở bậc cao nhất khi ≥ ½ ngưỡng thang đó.
- v3.1 (panel, sổ \`ew-scn-1.0\`) và v4.0 không đổi; giao diện chưa đổi (EW5).

## 2. So với EW0 và EW2 (ngoài mẫu)

| Engine | Cửa sổ từ | M0 phủ | M1 F1 ngoài mẫu | M2 ngoài mẫu | M2 toàn bộ | M4 vị trí | M5 lật / 20 | M7 % bước |
|---|---|---|---|---|---|---|---|---|
${row("EW0 · v3 Tuần 750 phiên (panel)", e.weekly750)}
${row("EW0 · v3 Tuần lịch sử dài", e.weeklyLong)}
${row("EW2 · v4.0 Tuần", x.weekly)}
${row("**EW3 · v4.1 Tuần**", o.weekly)}
${row("EW0 · v3 Ngày (750 phiên)", e.daily)}
${row("EW2 · v4.0 Ngày", x.daily)}
${row("**EW3 · v4.1 Ngày (chung với Tuần)**", o.daily)}

M6 lồng Ngày trong Tuần (mỗi phiên từ 2024): EW0 ${pct(e.nesting["750"].m6)} · EW2 ${pct(x.nesting.m6)} · **EW3 ${pct(o.nesting.m6)}**, phủ ${pct(o.nesting.coverage)} (${o.nesting.steps} / ${o.nesting.total} phiên có đủ cách đếm Tuần và Ngày).

### Dữ liệu giả (200 chuỗi mỗi mức nhiễu)

| Engine | Nhiễu | M1 F1 | M2 nhãn | M3 top-3 | M7 |
|---|---|---|---|---|---|
${(e.synthetic as SyntheticReport[]).map((s) => sRow("v3 (EW0)", s)).join("\n")}
${(x.synthetic as SyntheticReport[]).map((s) => sRow("v4.0 (EW2)", s)).join("\n")}
${(o.synthetic as SyntheticReport[]).map((s) => sRow("**v4.1 (EW3)**", s)).join("\n")}

## 3. Nghiệm thu EW3

| Cổng | EW0 | v4.1 | Điều kiện | Kết quả |
|---|---|---|---|---|
${(o.gates as Gate[]).map((y) => `| ${y.name} | ${y.baseline} | ${y.value} | ${y.rule} | ${y.pass ? "ĐẠT" : "KHÔNG ĐẠT"} |`).join("\n")}

M2 ngoài mẫu Tuần chỉ có ${o.weekly.staticOOS?.counted ?? "—"} nhãn chuẩn để chấm (mỗi nhãn ≈ ${o.weekly.staticOOS?.counted ? num(Math.round(1000 / o.weekly.staticOOS.counted) / 10) : "—"} điểm %): kết quả nhạy với từng nhãn, và nhãn còn là bản nháp.

**Điểm yếu ngoài mẫu (không thuộc cổng EW3, ghi để không che):**
- **M5 Ngày tăng trở lại:** ${num(o.daily.walkOOS?.m5FlipsPer20)} lật / 20 phiên (EW2 ${num(x.daily.walkOOS?.m5FlipsPer20)}, EW0 ${num(e.daily.walkOOS?.m5FlipsPer20)}) — cổng EW2 "M5 ≤ 50% EW0" ${(o.daily.walkOOS?.m5FlipsPer20 ?? 99) <= (e.daily.walkOOS?.m5FlipsPer20 ?? 0) * 0.5 ? "vẫn đạt" : "**không còn đạt** ở khung Ngày"}. Cây Ngày đi theo Tuần, nên mỗi lần cách đếm Tuần đổi thì Ngày đổi theo. M5 Tuần ${num(o.weekly.walkOOS?.m5FlipsPer20)} (EW2 ${num(x.weekly.walkOOS?.m5FlipsPer20)}, EW0 ${num(e.weekly750.walkOOS?.m5FlipsPer20)}).
- M1 ngoài mẫu Ngày ${pct(o.daily.staticOOS?.m1F1)} (EW2 ${pct(x.daily.staticOOS?.m1F1)}).
- EW6 (ảnh chụp cách đếm hằng ngày, đo M5 thật) và cổng G5 của EW-r1 (M5 ≤ 1 / 20 phiên) sẽ đo lại độ ổn định; v4.1 hiện chưa đạt G5.

${notes()}

## 5. Kết luận

**${passAll ? "EW3 ĐẠT cả các cổng." : "EW3 KHÔNG ĐẠT đủ cổng."}** — ${passAll ? "v4.1 là nền cho EW4 (điểm theo hướng dẫn)." : "ghi rõ cổng trượt ở bảng trên; không nói v4.1 tốt hơn ở cổng trượt."} Đây là kiểm độ đúng / độ nhất quán của cách đếm, **không** phải lợi thế giao dịch. ${o.gold.status === "draft" ? "Số đo trên nhãn **bản nháp**; chạy lại khi anh duyệt nhãn." : "Số đo trên nhãn **đã duyệt** (khoá mã băm)."}
`;
}

main().catch((e) => { console.error(e); process.exit(1); });
