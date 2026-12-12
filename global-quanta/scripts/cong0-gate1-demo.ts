// Cổng 0 v0.4 · chạy thử công cụ Cổng 1 trên RỔ TỔNG HỢP (không phải dữ liệu thị trường) và đo độ nhạy AC-07 qua nhiều hạt giống.
//   npx vite-node scripts/cong0-gate1-demo.ts [--out=cong0-gate1-demo.json] [--seeds=20]
// Kết quả chỉ kiểm logic của công cụ. Muốn chạy Cổng 1 thật: thay `universe` và `index` bằng nến D1 đã điều chỉnh của 546 mã và VN-Index,
// gắn handLabels (Q-07), rồi chạy một lần với runLock: true sau khi lập tệp khóa (gate1/lock.ts).
import fs from "node:fs";
import { analyzeCong0 } from "../src/lib/quant-core/cong0";
import { CAU_HINH_V04 } from "../src/lib/quant-core/cong0/config";
import { runGate1 } from "../src/lib/quant-core/cong0/gate1/runGate1";
import { synthBars } from "../src/lib/quant-core/cong0/synthetic";

const args = process.argv.slice(2);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const out = opt("out") ?? "cong0-gate1-demo.json";
const seeds = Number(opt("seeds") ?? 20);

const mainSeq = (ph: string[]) => { const o: string[] = []; for (const p of ph) { const m = p === "P3" ? "P2" : p; if (o[o.length - 1] !== m) o.push(m); } return o; };

// 1) AC-07 trên nhiều hạt giống: tỷ lệ kịch bản mà ±20% SLOPE_EPS giữ nguyên thứ tự pha chính
const fragile: { seed: number; eps: number; goc: string; doi: string }[] = [];
for (let s = 1; s <= seeds; s++) {
  const bars = synthBars({ seed: s, repeat: 2 });
  const base = mainSeq(analyzeCong0(bars).phaseRun.steps.map((x) => x.phase)).join(">");
  for (const k of [0.8, 1.2]) {
    const eps = CAU_HINH_V04.SLOPE_EPS * k;
    const alt = mainSeq(analyzeCong0(bars, { cfg: { ...CAU_HINH_V04, SLOPE_EPS: eps } }).phaseRun.steps.map((x) => x.phase)).join(">");
    if (alt !== base) fragile.push({ seed: s, eps, goc: base, doi: alt });
  }
}

// 2) Cổng 1 trên rổ 12 mã tổng hợp
const universe = Array.from({ length: 12 }, (_, i) => ({ ma: `TH${String(i + 1).padStart(2, "0")}`, bars: synthBars({ seed: 100 + i, repeat: 3, start: "2018-01-02" }) }));
const index = synthBars({ seed: 999, repeat: 3, start: "2018-01-02", vol: 0.008 });
const rep = runGate1(universe, { index, draws: 200, reps: 500 });

const res = { canh_bao: "DỮ LIỆU TỔNG HỢP: chỉ kiểm logic công cụ, không nói gì về giá trị tín hiệu.", ac07: { so_kich_ban: seeds * 2, so_doi_thu_tu: fragile.length, chi_tiet: fragile }, cong1: rep };
fs.writeFileSync(out, JSON.stringify(res, null, 2));
console.log(`AC-07: ${fragile.length}/${seeds * 2} kịch bản ±20% SLOPE_EPS đổi thứ tự pha chính`);
console.log(`Cổng 1: ${rep.so_ma} mã, ${rep.so_su_kien.tong} sự kiện mua, TC-1 ${rep.tc1.verdict}, TC-2 ${rep.tc2.verdict}, bất thường ${(rep.bat_thuong.ty_le * 100).toFixed(1)}%`);
console.log(`đã ghi ${out}`);
