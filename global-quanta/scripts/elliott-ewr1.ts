// Elliott Pro v4 · EW7 — chạy kiểm định đặt trước EW-r1 MỘT lần (backend/src/market/elliott/EW-r1-prereg.md).
//   Từ chối chạy nếu: tệp đặt trước chưa commit / có sửa chưa commit; mã băm nhãn hoặc cấu hình khác tệp đặt trước.
//   Chạy: npx vite-node scripts/elliott-ewr1.ts [thư mục lịch sử]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createElliottHistory } from "../backend/src/market/elliott/history.js";
import gold from "../src/lib/quant-core/elliott/gold/vnindex.gold.json";
import type { GoldSet } from "../src/lib/quant-core/elliott/eval/gold";
import { runDaily, runNestingJoint, runWeekly, type Bar } from "../src/lib/quant-core/elliott/eval/baseline";
import { buildJointV42, buildTreeV42, GUIDE_LAMBDA, WAVE_TREE_V42_VERSION } from "../src/lib/quant-core/elliott/v4/engineV42";
import { GUIDE_WEIGHTS_V1, GUIDELINES_VERSION } from "../src/lib/quant-core/elliott/v4/guidelines";
import ew0 from "../src/lib/quant-core/elliott/eval/ew0-baseline.json";

const PREREG = "backend/src/market/elliott/EW-r1-prereg.md";
const dir = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "gq-elliott-history"));
const sh = (c: string) => execSync(c, { encoding: "utf8" }).trim();

function guard() {
  const commit = sh(`git log -1 --format=%H -- ${PREREG}`);
  if (!commit) throw new Error("Tệp đặt trước chưa được commit.");
  if (sh(`git status --porcelain -- ${PREREG}`)) throw new Error("Tệp đặt trước có sửa chưa commit.");
  const text = fs.readFileSync(PREREG, "utf8");
  const g = gold as unknown as GoldSet;
  const goldHash = createHash("sha256").update(JSON.stringify(g.frames)).digest("hex");
  const cfgHash = createHash("sha256").update(JSON.stringify({ GUIDELINES_VERSION, GUIDE_WEIGHTS_V1, GUIDE_LAMBDA })).digest("hex");
  if (g.status !== "approved" || g.sha256 !== goldHash || !text.includes(goldHash)) throw new Error("Mã băm nhãn chuẩn không khớp tệp đặt trước.");
  if (!text.includes(cfgHash)) throw new Error("Mã băm cấu hình không khớp tệp đặt trước.");
  return { preregCommit: commit, goldHash, cfgHash, g };
}

const pct = (x: number | null | undefined) => (x == null ? "—" : `${(x * 100).toFixed(1).replace(".", ",")}%`);
const num = (x: number | null | undefined) => (x == null ? "—" : x.toFixed(3).replace(".", ","));

async function main() {
  const G = guard();
  const t0 = Date.now();
  const res = await createElliottHistory({ dir }).get({ symbol: "VNINDEX", tf: "D" });
  const daily: Bar[] = res.rows.map((r: [string, number, number, number, number, number]) => ({ date: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
  const W = runWeekly(daily, G.g.frames.W, "long", (c) => buildTreeV42(c));
  const D = runDaily(daily, G.g.frames.D, (c) => buildJointV42(c).daily, 1, { dailyCfg: "long" });
  const N = runNestingJoint(daily, "2024-01-01", (c) => buildJointV42(c));
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const e = ew0 as any;
  const base = {
    m2W: Math.max(e.weekly["750"].staticOOS.m2Label ?? 0, e.weekly.long.staticOOS.m2Label ?? 0),
    m4W: Math.max(e.weekly["750"].walkOOS.m4Position ?? 0, e.weekly.long.walkOOS.m4Position ?? 0),
    m4D: e.daily.walkOOS.m4Position ?? 0,
  };
  const w: any = W.walkOOS, d: any = D.walkOOS;
  /* eslint-enable @typescript-eslint/no-explicit-any */
  const gates = [
    { id: "G1", name: "M7 vi phạm luật cứng (Tuần · Ngày)", value: `${pct(w.m7StepsWithViolation)} · ${pct(d.m7StepsWithViolation)}`, rule: "= 0", pass: w.m7StepsWithViolation === 0 && d.m7StepsWithViolation === 0 },
    { id: "G2", name: "M6 Ngày lồng trong Tuần", value: `${pct(N.m6)} (phủ ${pct(N.coverage)})`, rule: "= 100%, phủ ≥ 90%", pass: N.m6 === 1 && N.coverage >= 0.9 },
    { id: "G3", name: "M2 nhãn đúng ngoài mẫu, Tuần", value: `${pct(W.staticOOS?.m2Label)} (${W.staticOOS?.counted ?? 0} nhãn)`, rule: `≥ ${pct(base.m2W + 0.1)} và ≥ 60%`, pass: (W.staticOOS?.m2Label ?? 0) >= Math.max(base.m2W + 0.1, 0.6) - 1e-9 },
    { id: "G4", name: "M4 vị trí ngoài mẫu (Tuần · Ngày)", value: `${pct(w.m4Position)} · ${pct(d.m4Position)}`, rule: `Tuần ≥ ${pct(base.m4W + 0.1)}; Ngày ≥ ${pct(base.m4D + 0.1)}`, pass: w.m4Position >= base.m4W + 0.1 - 1e-9 && d.m4Position >= base.m4D + 0.1 - 1e-9 },
    { id: "G5", name: "M5 lật / 20 bước (Tuần · Ngày)", value: `${num(w.m5FlipsPer20)} · ${num(d.m5FlipsPer20)}`, rule: "≤ 1", pass: w.m5FlipsPer20 <= 1 && d.m5FlipsPer20 <= 1 },
  ];
  const passAll = gates.every((x) => x.pass);
  const o = { version: "EW-r1", engine: WAVE_TREE_V42_VERSION, ranAt: new Date().toISOString(), preregCommit: G.preregCommit, goldSha256: G.goldHash, configSha256: G.cfgHash,
    data: { asOf: res.asOf, dailyBars: daily.length }, baseline: base, gates, verdict: passAll ? "ĐẠT" : "KHÔNG ĐẠT", label: passAll ? "mặc định" : "mô tả",
    failed: gates.filter((x) => !x.pass).map((x) => x.id), runtimeSec: Math.round((Date.now() - t0) / 100) / 10 };
  fs.writeFileSync("src/lib/quant-core/elliott/eval/ewr1-result.json", JSON.stringify(o, null, 2) + "\n");
  fs.writeFileSync("docs/elliott-pro-v4/09_EWR1_KET_QUA.md", `# 09 · Kết quả EW-r1 — kiểm định đặt trước Elliott Pro v4

*Chạy một lần bởi \`scripts/elliott-ewr1.ts\` · ${o.ranAt.slice(0, 10)} · VNINDEX tới ${res.asOf} (${daily.length} phiên).*
*Tệp đặt trước: \`${PREREG}\` (commit \`${G.preregCommit.slice(0, 8)}\`, trước lần chạy). Nhãn \`gold-1\` \`${G.goldHash.slice(0, 16)}…\` · cấu hình \`${G.cfgHash.slice(0, 16)}…\` — khớp.*

| Cổng | Thước đo | Giá trị | Điều kiện | Kết quả |
|---|---|---|---|---|
${gates.map((x) => `| ${x.id} | ${x.name} | ${x.value} | ${x.rule} | ${x.pass ? "ĐẠT" : "**KHÔNG ĐẠT**"} |`).join("\n")}

**Kết luận: EW-r1 ${o.verdict}${passAll ? "" : ` (trượt ${o.failed.join(", ")})`}.** ${passAll
    ? "Theo tệp đặt trước, v4 thành mặc định trong Elliott Pro; cột Elliott ở các bộ lọc chỉ đổi khi có cho phép riêng."
    : "Theo tệp đặt trước, v4 vẫn hiện trong Elliott Pro và gắn nhãn **mô tả**; không chỉnh engine rồi chạy lại dưới tên EW-r1 (lần thử mới cần tệp EW-r2)."}

- Phần ngoài mẫu đã được dùng để báo cáo EW2–EW4, nên đây không phải dữ liệu chưa từng thấy; dữ liệu chưa thấy thật sự là sổ thời gian thực \`ew-v4\` (EW6).
- Đây là kiểm định độ đúng của cách đếm so với nhãn chuẩn, **không** phải kiểm định lợi nhuận; không công bố lợi thế giao dịch.
`);
  console.log(JSON.stringify({ verdict: o.verdict, gates: gates.map((x) => [x.id, x.value, x.pass]), runtimeSec: o.runtimeSec }, null, 1));
}
main().catch((e) => { console.error(e.message); process.exit(1); });
