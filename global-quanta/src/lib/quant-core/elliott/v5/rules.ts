// Elliott Pro v5 · EV1 — luật cứng (DÙNG LẠI bộ phân loại của patterns.ts, không viết luật mới), vô hiệu cứng của cả cách đếm,
//   và đặc tả "sóng kế tiếp" (điểm gốc đo, độ dài tham chiếu, loại dải VN) dùng chung cho chiếu sóng + trạng thái kéo giãn.
import type { Token } from "../eval/gold";
import { classifyMotive, classifyThreeLeg, classifyTriangle, type PatternPoint, type PatternTag, type RuleCheck } from "../patterns";
import { invalidationOf } from "../v4/panelModel";
import type { BandKind } from "./bands";
import { lenOf, pointsOf, toWaveNode } from "./structure";
import type { HardLevel, Pt, StructKind, StructNode, WaveCount } from "./types";

const TRI = new Set<PatternTag>(["TR", "RTR", "ETR", "T3"]);
const DIAG = new Set<PatternTag>(["LD", "ED"]);
const dayNum = (t: string) => Math.round(Date.parse(`${t.slice(0, 10)}T00:00:00Z`) / 86400000);
const P = (p: Pt, k: number): PatternPoint => ({ i: Number.isFinite(dayNum(p.time)) ? dayNum(p.time) : k, price: p.price, time: p.time });
const dirOf = (a: Pt, b: Pt) => (b.price >= a.price ? 1 : -1);

/**
 * Luật CỨNG bị vi phạm của một cấu trúc (có thể dở dang) với các điểm 0..k. Trả mảng rỗng = không vi phạm.
 * Đủ điểm thì dùng nguyên bộ phân loại của sách (classifyMotive / classifyThreeLeg / classifyTriangle);
 * dở dang thì chỉ kiểm các luật đã xác định được với số điểm hiện có (cùng mã luật, cùng câu chữ).
 */
export function checkRules(kind: StructKind, pattern: PatternTag | null, pts: Pt[], sub: { aWaves?: number | null; cWaves?: number | null } = {}): RuleCheck[] {
  if (pts.length < 3 || kind === "leg") return [];
  const pp = pts.map(P);
  const bad = (r: RuleCheck[]) => r.filter((x) => x.severity === "hard" && x.pass === false);
  if (kind === "motive") {
    if (pp.length >= 6) {
      const fits = classifyMotive(pp.slice(0, 6), pattern && DIAG.has(pattern) ? (pattern === "LD" ? "first" : "last") : "unknown");
      const f = fits.find((x) => x.tag === (pattern ?? "IM")) ?? fits.find((x) => x.valid) ?? fits[0];
      return f ? bad(f.rules) : [];
    }
    const s = dirOf(pts[0], pts[1]), out: RuleCheck[] = [];
    const L = (a: number, b: number) => lenOf(pts[a], pts[b]);
    if (L(1, 2) >= L(0, 1)) out.push({ id: "w2-origin", severity: "hard", pass: false, text: "Sóng 2 không vượt gốc sóng 1" });
    if (pts.length >= 4 && s * (pts[3].price - pts[1].price) <= 0) out.push({ id: "w3-beyond-w1", severity: "hard", pass: false, text: "Sóng 3 vượt điểm cuối sóng 1" });
    if (pts.length >= 5 && !(pattern && DIAG.has(pattern)) && s * (pts[4].price - pts[1].price) <= 0)
      out.push({ id: "w4-no-overlap", severity: "hard", pass: false, text: "Sóng 4 không lấn vào vùng giá sóng 1" });
    return out;
  }
  // T-227: T3 (W-X-Y-X-Z) KHÔNG phải tam giác và bộ phân loại chưa có luật riêng cho T3 -> không chấm bằng luật tam giác (trước đây chấm nhầm "etr-grow").
  if (pattern === "T3") return [];
  if (pattern && TRI.has(pattern)) {
    if (pp.length < 6) return [];
    const fits = classifyTriangle(pp.slice(0, 6));
    const f = fits.find((x) => x.tag === pattern) ?? fits.find((x) => x.valid) ?? fits[0];
    return f ? bad(f.rules) : [];
  }
  const fits = classifyThreeLeg(pp[0], pp[1], pp[2], pp[3] ?? null, sub);
  const f = (pattern ? fits.find((x) => x.tag === pattern) : null) ?? fits.find((x) => x.valid) ?? fits[0];
  // T-227: "W / Y là điều chỉnh 3 sóng" chỉ chấm được khi BIẾT số sóng con; chưa biết (VD sóng Y đang chiếu) không phải vi phạm.
  const unknown = new Set<string>([...(sub.aWaves == null ? ["d3-w3"] : []), ...(sub.cWaves == null ? ["d3-y3"] : [])]);
  return f ? bad(f.rules).filter((r) => !unknown.has(r.id)) : [];
}

/** Vô hiệu cứng của CẢ cách đếm = luật giá của cấu trúc gốc (sách tr. 10–11). Phá vỡ đường kênh không vô hiệu (Neely). */
export function hardInvalidation(count: Pick<WaveCount, "structure">): HardLevel | null {
  const lv = invalidationOf(toWaveNode(count.structure));
  return lv ? { price: lv.price, side: lv.side, text: lv.text } : null;
}

export interface WaveSpec {
  /** Sóng (1-based) trong cấu trúc làm việc. */
  index: number;
  token: Token;
  kind: BandKind | null;
  from: Pt;
  refLen: number;
  dir: 1 | -1;
  /** true = sóng đang chạy (sóng con cuối chưa xong); false = sóng kế tiếp sau sóng con cuối. */
  running: boolean;
}
const MOTIVE_TOK: Token[] = ["1", "2", "3", "4", "5"], CORR_TOK: Token[] = ["A", "B", "C", "D", "E"];

/** Đặc tả sóng thứ `index` của cấu trúc (điểm gốc đo = điểm cuối sóng trước, độ dài tham chiếu theo sách). */
export function waveSpec(s: StructNode, index: number, running = false): WaveSpec | null {
  const pts = pointsOf(s);
  if (!s.children.length || index < 2 || index > pts.length) return null;
  const d = s.children[0].dir, odd = index % 2 === 1;
  const dir = (odd ? d : -d) as 1 | -1, from = pts[index - 1];
  const L = (a: number, b: number) => lenOf(pts[a], pts[b]);
  if (s.kind === "motive") {
    if (index > 5) return null;
    const ref = index === 4 ? L(2, 3) : L(0, 1);
    const kind: BandKind = (["", "", "W2/W1", "W3/W1", "W4/W3", "W5/W1"] as const)[index] as BandKind;
    return { index, token: MOTIVE_TOK[index - 1], kind, from, refLen: ref, dir, running };
  }
  if (s.kind !== "corrective") return null;
  if (s.pattern && TRI.has(s.pattern)) {
    if (index > 5) return null;
    return { index, token: CORR_TOK[index - 1], kind: null, from, refLen: L(index - 2, index - 1), dir, running };
  }
  if (index > 3) return null;
  const kind: BandKind | null = index === 3 ? "C/A" : s.pattern === "ZZ" || s.pattern === "DZ" || s.pattern == null ? "B/A" : null;
  return { index, token: CORR_TOK[index - 1], kind, from, refLen: L(0, 1), dir, running };
}

/** Sóng cần chiếu của cấu trúc làm việc: sóng con cuối nếu nó chưa xong, ngược lại là sóng kế tiếp. */
export function nextWaveSpec(s: StructNode): WaveSpec | null {
  const k = s.children.length;
  if (!k) return null;
  const last = s.children[k - 1];
  return !last.complete && k >= 2 ? waveSpec(s, k, true) : waveSpec(s, k + 1, false);
}
