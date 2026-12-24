// Elliott Pro v5 · EV0 — sinh bảng dải tỷ lệ theo dữ liệu VN (src/lib/quant-core/elliott/v5/bandsV1.ts).
//   CHỈ dữ liệu TRƯỚC 2025-01-01 (giai đoạn khoá). Phân vị HỌC trên cấu trúc kết thúc < 2020; độ phủ KIỂM trên 2020–2024
//   (tệp 06 §3.2). Cây = ew-v4.2 phân tích chung Tuần -> Ngày (buildJointV42, đúng engine của bản đồ), dựng ở mỗi mốc cuối năm.
// Chạy: npx vite-node scripts/elliott-v5-bands.ts [thư mục lịch sử] > src/lib/quant-core/elliott/v5/bandsV1.ts
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { createElliottHistory } from "../backend/src/market/elliott/history.js";
import { buildJointV42 } from "../src/lib/quant-core/elliott/v4/engineV42";
import type { WaveNode } from "../src/lib/quant-core/elliott/v3/waveTree";

const dir = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), "gq-elliott-history"));
const CUTOFF = "2025-01-01", SPLIT = "2020-01-01";
const SYMBOLS = ["VNINDEX", "ACB", "BCM", "BID", "BVH", "CTG", "FPT", "GAS", "GVR", "HDB", "HPG", "MBB", "MSN", "MWG", "PLX", "POW", "SAB", "SHB", "SSB", "SSI",
  "STB", "TCB", "TPB", "VCB", "VHM", "VIB", "VIC", "VJC", "VNM", "VPB", "VRE"];
const BOOK: Record<string, { book: number; page: string }> = {
  "W2/W1": { book: 0.618, page: "tr. 41" }, "W3/W1": { book: 1.618, page: "tr. 41" }, "W4/W3": { book: 0.382, page: "tr. 42" },
  "W5/W1": { book: 1, page: "tr. 42" }, "B/A": { book: 0.618, page: "tr. 42" }, "C/A": { book: 1, page: "tr. 42" },
};
const len = (n: WaveNode) => Math.abs(n.end.price - n.start.price);
const q = (a: number[], p: number) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.max(0, Math.round(p * (b.length - 1))))]; };
const r3 = (x: number) => Math.round(x * 1000) / 1000;

async function main() {
  const hist = createElliottHistory({ dir });
  const samples: { kind: string; r: number; end: string; sym: string }[] = [];
  const crashes: string[] = [];
  for (const sym of SYMBOLS) {
    const res = await hist.get({ symbol: sym, tf: "D" });
    const daily = res.rows.filter((x: [string]) => x[0] < CUTOFF).map((x: [string, number, number, number, number, number]) =>
      ({ time: x[0], open: x[1], high: x[2], low: x[3], close: x[4], volume: x[5] }));
    const seen = new Set<string>();
    for (let y = 2012; y <= 2024; y++) {
      const sub = daily.filter((b: { time: string }) => b.time <= `${y}-12-31`);
      if (sub.length < 300) continue;
      let t;
      try { t = buildJointV42(sub as never).daily; } catch (e) { crashes.push(`${sym}@${y}: ${(e as Error).message}`); continue; }
      if (!t) continue;
      for (const level of t.levels) for (const n of level) {
        const key = `${String(n.start.time).slice(0, 10)}|${String(n.end.time).slice(0, 10)}|${n.pattern}`;
        if (!n.complete || seen.has(key) || n.children.length < 3) continue;
        seen.add(key);
        const c = n.children, end = String(n.end.time).slice(0, 10);
        const add = (kind: string, a: number, b: number) => { if (a > 0 && b > 0) samples.push({ kind, r: a / b, end, sym }); };
        if (n.pattern === "IM" && c.length === 5) {
          const [w1, w2, w3, w4, w5] = c.map(len);
          add("W2/W1", w2, w1); add("W3/W1", w3, w1); add("W4/W3", w4, w3); add("W5/W1", w5, w1);
        } else if ((n.pattern === "ZZ" || n.pattern === "FL" || n.pattern === "EX-FL") && c.length === 3) {
          const [a, b, cc] = c.map(len);
          add("C/A", cc, a);
          if (n.pattern === "ZZ") add("B/A", b, a);
        }
      }
    }
    console.error(`${sym}: ${samples.length}`);
  }
  const out: Record<string, unknown> = {};
  for (const kind of Object.keys(BOOK)) {
    const tr = samples.filter((s) => s.kind === kind && s.end < SPLIT).map((s) => s.r);
    const te = samples.filter((s) => s.kind === kind && s.end >= SPLIT).map((s) => s.r);
    if (tr.length < 10) { out[kind] = null; continue; }
    const [p10, p25, p50, p75, p90] = [0.1, 0.25, 0.5, 0.75, 0.9].map((p) => r3(q(tr, p)));
    out[kind] = { kind, n: tr.length, p10, p25, p50, p75, p90, nTest: te.length,
      coverage: te.length >= 10 ? r3(te.filter((r) => r >= p25 && r <= p75).length / te.length) : null,
      coverage1090: te.length >= 10 ? r3(te.filter((r) => r >= p10 && r <= p90).length / te.length) : null,
      book: BOOK[kind].book, page: BOOK[kind].page };
  }
  console.error(`buildJointV42 lỗi: ${crashes.length}`, crashes.join(" | "));
  const body = JSON.stringify(out, null, 1);
  const hash = createHash("sha256").update(body).digest("hex").slice(0, 16);
  console.log(`// FILE SINH TỰ ĐỘNG bởi scripts/elliott-v5-bands.ts (${new Date().toISOString().slice(0, 10)}) — KHÔNG SỬA TAY.
// Dữ liệu < ${CUTOFF}; phân vị học trên cấu trúc kết thúc < ${SPLIT}; độ phủ (coverage = tỉ lệ rơi trong p25–p75) kiểm trên ${SPLIT.slice(0, 4)}–2024.
// Bỏ ${crashes.length} mốc buildJointV42 văng lỗi (lỗi có sẵn của engine, ghi trong PR).
// Mẫu: ${SYMBOLS.length} mã (VNINDEX + VN30), cây ew-v4.2 chung Tuần -> Ngày dựng ở mỗi mốc cuối năm 2012–2024.
export const BANDS_V1_HASH = "${hash}";
export const BANDS_V1 = ${body} as const;`);
}
main().catch((e) => { console.error(e); process.exit(1); });
