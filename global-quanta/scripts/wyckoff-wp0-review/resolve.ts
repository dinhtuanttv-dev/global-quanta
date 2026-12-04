// Wyckoff Pro · WP0 — dựng bộ nhãn từ BẢN MÔ TẢ DUYỆT (spec.ts) + lịch sử dài Gateway.
// Mỗi sự kiện ghi ngày gần đúng (hoặc cửa sổ "a..b"); resolver lấy đúng nến cực trị trong cửa sổ (đáy/đỉnh theo vai trò),
// suy ra pha A–E, biên range (SC/BC + AR), rồi kiểm tiêu chí bằng goldViolations.
//   npx vite-node scripts/wyckoff-wp0-review/resolve.ts [histDir] [--stage=2] [--only=MÃ,..] [--dump=tệp.json] [--write [--lock]]
//   --stage=2: bộ nhãn giai đoạn 2 (20 mã, spec-s2.ts → gold/wp0s2.gold.json, tệp riêng — mã băm giai đoạn 1 không đổi).
//   --stage=3: bộ nhãn giai đoạn 3 (20 mã MỚI cho WY-r2, spec-s3.ts → gold/wp0s3.gold.json; engine không chạy trên các mã này trước khi khoá).
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { EVENT_GROUP, goldViolations, sideOf, type GoldEvent, type GoldFrame, type GoldStructure, type WyEventType, type WyGoldSet, type WyPhase } from "../../src/lib/quant-core/wyckoffPro/eval/gold";
import { DRAFT_PARAMS } from "../../src/lib/quant-core/wyckoffPro/eval/draft";
import { REVIEW as REVIEW_S1, REVIEW_APPROVED_BY as BY_S1, REVIEW_META as META_S1, type SpecStructure } from "./spec";
import { REVIEW_S2, REVIEW_APPROVED_BY_S2, REVIEW_META_S2 } from "./spec-s2";
import { REVIEW_S3, REVIEW_APPROVED_BY_S3, REVIEW_META_S3 } from "./spec-s3";

type Row = [string, number, number, number, number, number];
const args = process.argv.slice(2);
const STAGE = args.includes("--stage=3") ? 3 : args.includes("--stage=2") ? 2 : 1;
const GOLD = path.resolve(__dirname, `../../src/lib/quant-core/wyckoffPro/gold/${STAGE === 3 ? "wp0s3" : STAGE === 2 ? "wp0s2" : "wp0"}.gold.json`);
const REVIEW = STAGE === 3 ? REVIEW_S3 : STAGE === 2 ? REVIEW_S2 : REVIEW_S1;
const REVIEW_META = STAGE === 3 ? REVIEW_META_S3 : STAGE === 2 ? REVIEW_META_S2 : META_S1;
const REVIEW_APPROVED_BY = STAGE === 3 ? REVIEW_APPROVED_BY_S3 : STAGE === 2 ? REVIEW_APPROVED_BY_S2 : BY_S1;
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

/** Nhật ký các thay đổi do quy tắc tự động (gold-ai-2) — in ra khi chạy, ghi vào tệp 12. */
export const RULE_LOG: string[] = [];
const TEST_TYPES: WyEventType[] = ["SC", "BC", "AR", "ST", "ST-B", "UA", "UT", "UTAD", "Spring", "Shakeout", "Test"];

function start0(s: SpecStructure, ev: GoldEvent[], r?: Row[], idxOf?: (d: string) => number): string {
  return s.start && r && idxOf ? r[idxOf(s.start)][0] : s.start ?? ev[0].date;
}

export function resolveStructure(r: Row[], tf: "D" | "W", s: SpecStructure): GoldStructure {
  const long = sideOf(s.kind) !== "short";
  const pad = tf === "D" ? 4 : 2;
  const idxOf = (d: string) => { const i = r.findIndex((x) => x[0] >= d); return i < 0 ? r.length - 1 : i; };
  const tag = `${tf} ${s.start ?? s.ev[0][1]}`;
  const autoBreak = new Set<GoldEvent>();
  let ev: GoldEvent[] = s.ev.map(([type, when, edge]) => {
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
    const out: GoldEvent = { type, date: r[best][0], price };
    if (type === "SOS" || type === "SOW") autoBreak.add(out); // ghi bằng cửa sổ → quy tắc phá vỡ (gold-ai-2) xử lý dưới
    return out;
  }).sort((x, y) => (x.date < y.date ? -1 : 1));
  // gold-ai-2 · Test phải ở SAU Spring/Shakeout (không trùng nến): lấy đáy thấp nhất trong cửa sổ, chỉ từ nến sau Spring.
  const spring = ev.find((e) => e.type === "Spring" || e.type === "Shakeout");
  for (const t of ev.filter((e) => e.type === "Test" && spring && e.date <= spring.date)) {
    const i0 = idxOf(spring!.date) + 1, i1 = Math.min(r.length - 1, i0 + 3 * pad);
    let b = i0; for (let i = i0; i <= i1; i++) if (r[i][3] < r[b][3]) b = i;
    RULE_LOG.push(`${tag}: Test ${t.date} trùng/trước Spring → ${r[b][0]}`);
    t.date = r[b][0]; t.price = r[b][3];
  }
  const start = start0(s, ev, r, idxOf);
  const climax = ev.find((e) => e.type === (long ? "SC" : "BC")) ?? ev.find((e) => e.type === (long ? "PS" : "PSY"));
  const ar = ev.find((e) => e.type === "AR");
  const support = s.support ?? (long ? climax?.price : ar?.price);
  const resistance = s.resistance ?? (long ? ar?.price : climax?.price);
  if (support == null || resistance == null) throw new Error(`${tf} ${s.start ?? s.ev[0][1]}: thiếu climax/AR để dựng biên`);
  // gold-ai-2 · SOS/SOW = NẾN ĐÓNG CỬA ĐẦU TIÊN vượt biên, tính từ sau lần kiểm tra cuối (ST/ST-B/UA/UT/Spring/Test…) trước nhãn cũ.
  //   Nhãn cũ đóng cửa còn trong range → đổi thành SOS-minor / SOW-minor (yếu/mạnh nội bộ); nhãn cũ ở sau lần phá thật → thay bằng lần phá thật.
  for (const e of [...autoBreak]) {
    const up = e.type === "SOS", lv = up ? resistance : support;
    const base = [...ev].filter((x) => x !== e && TEST_TYPES.includes(x.type) && x.date < e.date).map((x) => x.date).sort().pop() ?? start0(s, ev);
    const bi = idxOf(base);
    const X = r.findIndex((b, i) => i > bi && (up ? b[4] > lv : b[4] < lv));
    const ei = idxOf(e.date), eOut = up ? r[ei][4] > lv : r[ei][4] < lv;
    if (X < 0) { if (!eOut) { RULE_LOG.push(`${tag}: ${e.type} ${e.date} đóng cửa trong range, không có lần phá → ${e.type}-minor`); e.type = up ? "SOS-minor" : "SOW-minor"; } continue; }
    if (r[X][0] === e.date) continue;
    const main: GoldEvent = { type: e.type, date: r[X][0], price: up ? r[X][2] : r[X][3] };
    if (eOut && X < ei) { RULE_LOG.push(`${tag}: ${e.type} ${e.date} → lần đóng cửa đầu vượt ${lv} là ${main.date}`); e.date = main.date; e.price = main.price; }
    else if (!eOut) { RULE_LOG.push(`${tag}: ${e.type} ${e.date} đóng cửa trong range → ${e.type}-minor; phá thật ${main.date}`); e.type = up ? "SOS-minor" : "SOW-minor"; ev.push(main); }
    else { RULE_LOG.push(`${tag}: ${e.type} ${e.date} → ${main.date}`); e.date = main.date; e.price = main.price; }
  }
  // Bỏ sự kiện trùng nhóm + ngày (VD SOW và phá ICE cùng nến).
  const seen = new Set<string>();
  ev = ev.sort((x, y) => (x.date < y.date ? -1 : 1)).filter((e) => { const k = `${EVENT_GROUP[e.type]}|${e.date}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const phases: { phase: WyPhase; from: string }[] = [{ phase: "A", from: start }];
  const bFrom = s.B ?? ev.find((e) => e.type === "ST" && e.date > (ar?.date ?? start))?.date ?? (ar ? r[Math.min(idxOf(ar.date) + 1, r.length - 1)][0] : undefined);
  if (bFrom) phases.push({ phase: "B", from: bFrom });
  const cFrom = s.C === null ? undefined : s.C ?? ev.find((e) => C_EVENTS.includes(e.type) && e.date > (bFrom ?? start))?.date;
  if (cFrom) phases.push({ phase: "C", from: cFrom });
  const dFrom = s.D === null ? undefined : s.D ?? ev.find((e) => D_EVENTS.includes(e.type) && e.date > (cFrom ?? bFrom ?? start))?.date;
  if (dFrom) phases.push({ phase: "D", from: dFrom });
  // gold-ai-2 · Kết thúc (up/down) theo QUY TẮC, không đặt tay: sau Phase D, nến đầu chạm mục tiêu 1× chiều cao; từ đó theo cực trị chạy,
  //   kết thúc ở cực trị khi giá lùi ≥ ½ chiều cao. Chưa đạt mục tiêu → null (main() cắt ở nến liền trước cấu trúc kế tiếp).
  const h = resistance - support;
  let end: string | null = s.end ? r[idxOf(s.end)][0] : null;
  if ((s.outcome === "up" || s.outcome === "down") && sideOf(s.kind)) {
    end = null;
    const di = dFrom ? idxOf(dFrom) : -1;
    const T = di < 0 ? -1 : r.findIndex((b, i) => i >= di && (long ? b[2] >= resistance + h : b[3] <= support - h));
    if (T >= 0) {
      let m = T;
      for (let j = T; j < r.length; j++) {
        if (long ? r[j][2] > r[m][2] : r[j][3] < r[m][3]) m = j;
        if (long ? r[j][3] <= r[m][2] - 0.5 * h : r[j][2] >= r[m][3] + 0.5 * h) { end = r[m][0]; break; }
      }
    }
    if ((s.end ?? null) !== end) RULE_LOG.push(`${tag}: kết thúc ${s.end ?? "null"} → ${end ?? "null (chưa đạt mục tiêu / chưa đảo chiều)"}`);
  }
  // Phase E: luôn tự suy — nến đầu tiên sau khi vào Phase D đóng cửa vượt biên thêm ≥ 25% chiều cao, và không sau ngày kết thúc.
  let eFrom: string | undefined;
  if (dFrom && s.outcome !== "open" && sideOf(s.kind)) {
    const endD = end ?? "9999";
    const k = r.findIndex((b) => b[0] > dFrom && b[0] <= endD && (long ? b[4] >= resistance + 0.25 * h : b[4] <= support - 0.25 * h));
    if (k >= 0) eFrom = r[k][0];
  }
  if (s.E && s.E !== eFrom) RULE_LOG.push(`${tag}: Phase E ghi tay ${s.E} → ${eFrom ?? "không có"} (quy tắc 25%)`);
  if (eFrom) phases.push({ phase: "E", from: eFrom });
  if (end) { const drop = ev.filter((e) => e.date > end!); if (drop.length) RULE_LOG.push(`${tag}: bỏ sự kiện sau kết thúc: ${drop.map((e) => `${e.type} ${e.date}`).join(", ")}`); ev = ev.filter((e) => e.date <= end!); }
  return {
    id: `${tf}-${start}`, kind: s.kind, schematic: s.schematic ?? (cFrom ? 1 : 2), slope: s.slope ?? "flat",
    start, end, support, resistance,
    creek: s.creek ?? null, ice: s.ice ?? null, phases, events: ev, outcome: s.outcome, confidence: s.conf,
    note: [s.note, `src:${s.src}`].filter(Boolean).join(" · "),
  };
}

async function main() {
  const prev: WyGoldSet = fs.existsSync(GOLD) ? JSON.parse(fs.readFileSync(GOLD, "utf8"))
    : { stage: STAGE, draftMethod: "không dùng bản nháp tự động làm đầu vào ghi nhãn; nhãn viết trực tiếp từ zigzag + bản nháp wp0-draft-1 để tham khảo" } as unknown as WyGoldSet;
  // Bộ nhãn đã khoá chỉ được THAY bằng phiên bản mới (--supersede, version khác), ghi lại phiên bản trước + mã băm.
  const locked = prev.status === "approved" && !(args.includes("--supersede") && prev.version !== REVIEW_META.version);
  if (locked && args.includes("--write")) throw new Error("Bộ nhãn đã khoá — không ghi đè (dùng --supersede với version mới).");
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
      ss.forEach((s, k) => {
        const nx = ss[k + 1];
        // Chưa kết thúc theo quy tắc (null) hoặc chồng lên cấu trúc kế → dừng ở nến liền trước cấu trúc kế (gold-ai-2).
        if (nx && s.outcome !== "open" && (!s.end || s.end >= nx.start)) { const i = r.findIndex((x) => x[0] >= nx.start); s.end = r[i - 1][0]; s.events = s.events.filter((e) => e.date <= s.end!); s.phases = s.phases.filter((p) => p.from <= s.end!); }
      });
      const f: GoldFrame = { tf, from: P.from, inSampleUntil: P.inSampleUntil, structures: ss };
      const v = goldViolations(f);
      if (v.length) { bad += v.length; console.log(`${sym} ${tf} VI PHẠM:\n  ${v.join("\n  ")}`); }
      frames[tf] = f;
    }
    symbols.push({ symbol: sym, frames });
    console.log(`${sym}: D ${frames.D.structures.length}, W ${frames.W.structures.length}`);
  }
  if (RULE_LOG.length) console.log(`\nQUY TẮC gold-ai-2 (${RULE_LOG.length} thay đổi):\n  ${RULE_LOG.join("\n  ")}`);
  const logOut = args.find((a) => a.startsWith("--log="));
  if (logOut) fs.writeFileSync(logOut.slice(6), RULE_LOG.join("\n") + "\n");
  const dump = args.find((a) => a.startsWith("--dump="));
  if (dump) fs.writeFileSync(dump.slice(7), JSON.stringify({ ...prev, ...REVIEW_META, asOf, symbols }, null, 1));
  if (args.includes("--write")) {
    if (bad) throw new Error(`${bad} vi phạm — không ghi.`);
    const set: WyGoldSet = { ...prev, ...REVIEW_META, asOf, symbols };
    if (prev.status === "approved" && prev.sha256) set.previous = { version: prev.version, sha256: prev.sha256, approvedAt: prev.approvedAt };
    if (args.includes("--lock")) {
      // Khoá: mã băm SHA-256 của khối symbols (cùng cách tính với scripts/wyckoff-wp0-baseline.ts). Từ đây không ghi đè được nữa.
      set.status = "approved";
      set.approvedBy = REVIEW_APPROVED_BY;
      set.approvedAt = new Date().toISOString().slice(0, 10);
      set.sha256 = createHash("sha256").update(JSON.stringify(JSON.parse(JSON.stringify(symbols)))).digest("hex");
    }
    fs.writeFileSync(GOLD, JSON.stringify(set, null, 1) + "\n");
    console.log(`Đã ghi ${path.relative(process.cwd(), GOLD)}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
