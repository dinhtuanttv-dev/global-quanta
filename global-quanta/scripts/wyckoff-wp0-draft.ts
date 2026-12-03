// Wyckoff Pro · WP0 — dựng BẢN NHÁP bộ nhãn chuẩn (giai đoạn 1: 10 mã × Ngày + Tuần) từ lịch sử dài của Gateway.
//   Chạy: npx vite-node scripts/wyckoff-wp0-draft.ts [gatewayBaseUrl]
//   Kết quả: src/lib/quant-core/wyckoffPro/gold/wp0.gold.json (status "draft"). KHÔNG ghi đè bản đã duyệt.
import fs from "node:fs";
import path from "node:path";
import { draftFrame, DRAFT_METHOD } from "../src/lib/quant-core/wyckoffPro/eval/draft";
import { goldViolations, type GoldSymbol, type WyGoldSet } from "../src/lib/quant-core/wyckoffPro/eval/gold";
import type { Bar } from "../src/lib/quant-core/math";

export const WP0_STAGE1 = ["VNINDEX", "FPT", "HPG", "VCB", "SSI", "MWG", "DGC", "VHM", "PNJ", "DXG"] as const;
export const WP0_STAGE2 = ["TCB", "MBB", "VNM", "MSN", "GAS", "ACB", "STB", "VPB", "BID", "VIC", "REE", "GMD", "KBC", "HSG", "NKG", "PVD", "DPM", "VND", "DIG", "PDR"] as const;

const BASE = process.argv[2] ?? "https://gateway-production-1da0.up.railway.app";
const OUT = path.resolve(__dirname, "../src/lib/quant-core/wyckoffPro/gold/wp0.gold.json");

async function history(symbol: string, tf: "D" | "W"): Promise<{ bars: Bar[]; asOf: string }> {
  const r = await fetch(`${BASE}/api/market/elliott/history?symbol=${symbol}&tf=${tf}`);
  if (!r.ok) throw new Error(`${symbol} ${tf}: HTTP ${r.status}`);
  const j = await r.json();
  return { asOf: j.asOf, bars: j.rows.map((x: number[]) => ({ date: x[0] as unknown as string, open: x[1], high: x[2], low: x[3], close: x[4], volume: x[5] })) };
}

async function main() {
  if (fs.existsSync(OUT) && JSON.parse(fs.readFileSync(OUT, "utf8")).status === "approved") throw new Error("Bộ nhãn đã duyệt — không ghi đè.");
  const symbols: GoldSymbol[] = [];
  let asOf = "";
  for (const s of WP0_STAGE1) {
    const d = await history(s, "D");
    const w = await history(s, "W");
    asOf = asOf > d.asOf ? asOf : d.asOf;
    const g: GoldSymbol = { symbol: s, frames: { D: draftFrame(d.bars, "D"), W: draftFrame(w.bars, "W") } };
    const v = [...goldViolations(g.frames.D), ...goldViolations(g.frames.W)];
    console.log(`${s}: D ${g.frames.D.structures.length} cấu trúc, W ${g.frames.W.structures.length}${v.length ? ` · VI PHẠM: ${v.join("; ")}` : ""}`);
    symbols.push(g);
  }
  const set: WyGoldSet = {
    version: "wp0-gold-draft-1", stage: 1, status: "draft", approvedBy: null, approvedAt: null, sha256: null,
    rubric: "docs/wyckoff-pro/02_NHAN_CHUAN.md §3", draftMethod: DRAFT_METHOD, asOf, symbols,
  };
  fs.writeFileSync(OUT, JSON.stringify(set, null, 1) + "\n");
  console.log(`Đã ghi ${path.relative(process.cwd(), OUT)} (${symbols.reduce((a, x) => a + x.frames.D.structures.length + x.frames.W.structures.length, 0)} cấu trúc)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
