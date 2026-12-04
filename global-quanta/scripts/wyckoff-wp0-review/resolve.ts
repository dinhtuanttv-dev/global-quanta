// Wyckoff Pro · WP0 — dựng bộ nhãn từ BẢN MÔ TẢ DUYỆT (spec.ts) + lịch sử dài Gateway.
// Mỗi sự kiện ghi ngày gần đúng (hoặc cửa sổ "a..b"); resolver lấy đúng nến cực trị trong cửa sổ (đáy/đỉnh theo vai trò),
// suy ra pha A–E, biên range (SC/BC + AR), rồi kiểm tiêu chí bằng goldViolations.
//   npx vite-node scripts/wyckoff-wp0-review/resolve.ts [histDir] [--only=MÃ,..] [--dump=tệp.json] [--write [--lock]]
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { goldViolations, sideOf, type GoldEvent, type GoldFrame, type GoldStructure, type WyEventType, type WyGoldSet, type WyPhase } from "../../src/lib/quant-core/wyckoffPro/eval/gold";
import { DRAFT_PARAMS } from "../../src/lib/quant-core/wyckoffPro/eval/draft";
import { REVIEW, REVIEW_META, type SpecStructure } from "./spec";

type Row = [string, number, number, number, number, number];
const GOLD = path.resolve(__dirname, "../../src/lib/quant-core/wyckoffPro/gold/wp0.gold.json");
const args = process.argv.slice(2);
const HIST = args.find((a) => !a.startsWith("--"));
const ONLY = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const BASE = "https://gateway-production-1da0.up.railway.app";

async function rows(sym: string, tf: "D" | "W"): Promise<Row[]> {
  if (HIST) return JSON.parse(fs.readFileSync(path.join(HIST, `${sym}_${tf}.json`), "utf8")).rows;
  const r = await fetch(`${BASE}/api/market/elliott/history?symbol=${sym}&tf=${tf}`);
  if (!r.ok) throw new Error(`${sym} ${tf}: HTTP ${r.status}`);
  return (await r.json()).rows;
}

const LOW_LONG: WyEventType[] = ["PS", "SC", "ST", "ST-B", "Spring", "Shakeout", "Test", "BU", "LPS"];
const HIGH_SHORT: WyEventType[] = ["PSY", "BC", "ST", "ST-B", "UA", "UT", "UTAD", "LPSY", "UT-fail"];
/** Đáy (L) hay đỉnh (H) của sự kiện, theo phía cấu trúc. */
function edgeOf(t: WyEventType, long: boolean): "L" | "H" {
  if (long) return LOW_LONG.includes(t) || t === "Spring-fail" ? "L" : "H"; // AR, SOS, SOS-minor, JAC, UA → đỉnh
  return HIGH_SHORT.includes(t) ? "H" : "L"; // AR, SOW, SOW-minor, ICE-break → đáy
}
const C_EVENTS: WyEventType[] = ["Spring", "Shakeout", "UTAD", "Spring-fail", "UT-fail"];
const D_EVENTS: WyEventType[] = ["SOS", "JAC", "SOW", "ICE-break", "LPS", "LPSY"];

export function resolveStructure(r: Row[], tf: "D" | "W", s: SpecStructure): GoldStructure {
  const long = sideOf(s.kind) !== "short";
  const pad = tf === "D" ? 4 : 2;
  const idxOf = (d: string) => { const i = r.findIndex((x) => x[0] >= d); return i < 0 ? r.length - 1 : i; };
  const ev: GoldEvent[] = s.ev.map(([type, when, edge]) => {
    // ">mức@ngày" / "<mức@ngày": nến đầu tiên từ ngày đó đóng cửa trên / dưới mức (phá vỡ: SOS, JAC, SOW, phá ICE).
    const x = /^([<>])([\d.]+)@(\d{4}-\d{2}-\d{2})$/.exec(when);
    if (x) {
      const lv = +x[2];
      const i = r.findIndex((b) => b[0] >= x[3] && (x[1] === ">" ? b[4] > lv : b[4] < lv));
      if (i < 0) throw new Error(`${s.ev[0][1]} ${type}: không có nến ${when}`);
      return { type, date: r[i][0], price: x[1] === ">" ? r[i][2] : r[i][3] };
    }
    const [a, b] = when.includes("..") ? when.split("..") : [when, when];
    let i0 = idxOf(a), i1 = idxOf(b);
    if (!when.includes("..")) { i0 = Math.max(0, i0 - pad); i1 = Math.min(r.length - 1, i1 + pad); }
    if (when.includes("..") && r[i1][0] > b) i1--;
    const e = edge ?? edgeOf(type, long);
    let best = i0;
    for (let i = i0; i <= i1; i++) if (e === "L" ? r[i][3] < r[best][3] : e === "H" ? r[i][2] > r[best][2] : false) best = i;
    const price = e === "L" ? r[best][3] : e === "H" ? r[best][2] : r[best][4];
    return { type, date: r[best][0], price };
  }).sort((x, y) => (x.date < y.date ? -1 : 1));
  const start = s.start ? r[idxOf(s.start)][0] : ev[0].date;
  const climax = ev.find((e) => e.type === (long ? "SC" : "BC")) ?? ev.find((e) => e.type === (long ? "PS" : "PSY"));
  const ar = ev.find((e) => e.type === "AR");
  const support = s.support ?? (long ? climax?.price : ar?.price);
  const resistance = s.resistance ?? (long ? ar?.price : climax?.price);
  if (support == null || resistance == null) throw new Error(`${tf} ${s.start ?? s.ev[0][1]}: thiếu climax/AR để dựng biên`);
  const phases: { phase: WyPhase; from: string }[] = [{ phase: "A", from: start }];
  const bFrom = s.B ?? ev.find((e) => e.type === "ST" && e.date > (ar?.date ?? start))?.date ?? (ar ? r[Math.min(idxOf(ar.date) + 1, r.length - 1)][0] : undefined);
  if (bFrom) phases.push({ phase: "B", from: bFrom });
  const cFrom = s.C === null ? undefined : s.C ?? ev.find((e) => C_EVENTS.includes(e.type) && e.date > (bFrom ?? start))?.date;
  if (cFrom) phases.push({ phase: "C", from: cFrom });
  const dFrom = s.D === null ? undefined : s.D ?? ev.find((e) => D_EVENTS.includes(e.type) && e.date > (cFrom ?? bFrom ?? start))?.date;
  if (dFrom) phases.push({ phase: "D", from: dFrom });
  // Phase E: ghi rõ, hoặc tự suy — nến đầu tiên sau khi vào Phase D đóng cửa vượt biên thêm ≥ 25% chiều cao range (giá rời range).
  let eFrom = s.E ? r[idxOf(s.E)][0] : undefined;
  if (!eFrom && dFrom && s.outcome !== "open" && sideOf(s.kind)) {
    const h = resistance - support, endD = s.end ?? "9999";
    const k = r.findIndex((b) => b[0] > dFrom && b[0] <= endD && (long ? b[4] >= resistance + 0.25 * h : b[4] <= support - 0.25 * h));
    if (k >= 0) eFrom = r[k][0];
  }
  if (eFrom) phases.push({ phase: "E", from: eFrom });
  return {
    id: `${tf}-${start}`, kind: s.kind, schematic: s.schematic ?? (cFrom ? 1 : 2), slope: s.slope ?? "flat",
    start, end: s.end ? r[idxOf(s.end)][0] : null, support, resistance,
    creek: s.creek ?? null, ice: s.ice ?? null, phases, events: ev, outcome: s.outcome, confidence: s.conf,
    note: [s.note, `src:${s.src}`].filter(Boolean).join(" · "),
  };
}

async function main() {
  const prev: WyGoldSet = JSON.parse(fs.readFileSync(GOLD, "utf8"));
  if (prev.status === "approved") throw new Error("Bộ nhãn đã khoá — không ghi đè.");
  let bad = 0, asOf = "";
  const symbols = [];
  for (const sym of Object.keys(REVIEW).filter((s) => !ONLY || ONLY.includes(s))) {
    const frames = {} as { D: GoldFrame; W: GoldFrame };
    for (const tf of ["D", "W"] as const) {
      const r = await rows(sym, tf);
      asOf = asOf > r.at(-1)![0] ? asOf : r.at(-1)![0];
      const P = DRAFT_PARAMS[tf];
      const ss = REVIEW[sym][tf].map((s) => resolveStructure(r, tf, s)).sort((a, b) => (a.start < b.start ? -1 : 1));
      // Quy ước: nến climax mở cấu trúc sau cũng là đỉnh/đáy kết thúc Phase E của cấu trúc trước → cấu trúc trước dừng ở nến liền trước.
      ss.forEach((s, k) => { const nx = ss[k + 1]; if (nx && s.end && s.end >= nx.start) { const i = r.findIndex((x) => x[0] >= nx.start); s.end = r[i - 1][0]; } });
      const f: GoldFrame = { tf, from: P.from, inSampleUntil: P.inSampleUntil, structures: ss };
      const v = goldViolations(f);
      if (v.length) { bad += v.length; console.log(`${sym} ${tf} VI PHẠM:\n  ${v.join("\n  ")}`); }
      frames[tf] = f;
    }
    symbols.push({ symbol: sym, frames });
    console.log(`${sym}: D ${frames.D.structures.length}, W ${frames.W.structures.length}`);
  }
  const dump = args.find((a) => a.startsWith("--dump="));
  if (dump) fs.writeFileSync(dump.slice(7), JSON.stringify({ ...prev, ...REVIEW_META, asOf, symbols }, null, 1));
  if (args.includes("--write")) {
    if (bad) throw new Error(`${bad} vi phạm — không ghi.`);
    const set: WyGoldSet = { ...prev, ...REVIEW_META, asOf, symbols };
    if (args.includes("--lock")) {
      // Khoá: mã băm SHA-256 của khối symbols (cùng cách tính với scripts/wyckoff-wp0-baseline.ts). Từ đây không ghi đè được nữa.
      set.status = "approved";
      set.approvedBy = "AI (Claude duyệt, người dùng uỷ quyền 04/12/2026; GPT kiểm toán sau khoá — docs/wyckoff-pro/10_DUYET_AI.md)";
      set.approvedAt = new Date().toISOString().slice(0, 10);
      set.sha256 = createHash("sha256").update(JSON.stringify(JSON.parse(JSON.stringify(symbols)))).digest("hex");
    }
    fs.writeFileSync(GOLD, JSON.stringify(set, null, 1) + "\n");
    console.log(`Đã ghi ${path.relative(process.cwd(), GOLD)}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
