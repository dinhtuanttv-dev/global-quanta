// Elliott Pro v4 · EW5 — mô hình hiển thị cho panel + lớp chart từ MỘT cây (ew-v4.2, phân tích chung Tuần -> Ngày).
//   Thang vị trí theo bậc tuyệt đối (Cycle / Primary / Intermediate / Minor / Minute), mức vô hiệu theo luật cứng của sóng
//   đang chạy, vùng mục tiêu theo tỉ lệ Fibonacci trong sách (chỉ mô tả), ô kịch bản chính / thay thế với TỈ TRỌNG điểm
//   (không phải xác suất), danh sách kiểm hướng dẫn và nhãn sóng cho chart. Không gọi mạng; chỉ đọc cây.
import type { ElliottCandle } from "../elliottGet.js";
import { degreeNotation, type Degree, type Token } from "../eval/gold";
import { DW_FIB, PATTERN_NAME } from "../patterns";
import type { TreePivot, WaveNode } from "../v3/waveTree";
import { degreeOfRung } from "./degree";
import { buildJointV42, WAVE_TREE_V42_VERSION } from "./engineV42";
import { guidelineDetails, type GuidelineItem } from "./guidelines";
import type { ScaleTree } from "./scaleTree";

export const DEGREE_VI: Record<Degree, string> = {
  supercycle: "Supercycle", cycle: "Cycle", primary: "Primary", intermediate: "Intermediate", minor: "Minor", minute: "Minute", minuette: "Minuette",
};

export interface V4Level { price: number; side: "below" | "above"; text: string }
export interface V4Target { price: number; label: string }
export interface V4Row {
  level: number;
  frame: "Tuần" | "Ngày";
  degree: Degree;
  node: WaveNode;
  /** Mô hình của cấu trúc (VD "Xung lực ↑"). */
  title: string;
  /** Sóng con đang chạy (bậc thấp hơn một bậc), VD "Primary ④". */
  current: { degree: Degree; token: Token; text: string; dir: 1 | -1 } | null;
  invalidation: V4Level | null;
  targets: V4Target[];
}
export interface V4Card { id: "primary" | "alt1" | "alt2"; /** Bộ v5.3 chỉ có thứ hạng: để 0, không hiển thị. */ weight: number; text: string; invalidation: V4Level | null; /** v5.3: id, hạng thật của máy (null = ngoài ba hạng đầu, chỉ còn do ghim) và có đang ghim không. */ countId?: string; rank?: number | null; pinned?: boolean }
export interface V4Label { time: string; price: number; type: "H" | "L"; degree: Degree; level: number; token: Token; text: string }
/** EW-56: một sóng có hai đầu mút; `open` = điểm cuối còn có thể dời (đang chạy hoặc cực trị chưa xác nhận). */
export interface V4Wave { degree: Degree; token: Token; dir: 1 | -1; start: { time: string; price: number }; end: { time: string; price: number }; complete: boolean; open: boolean; /** Số khoảng nến Ngày từ đầu tới cuối sóng (sóng đang chạy: tới nến mới nhất). */ bars: number; /** Thời gian so với sóng tham chiếu (2/1, 3/1, 4/2, 5/1, B/A, C/A…); null = không có mẫu số. */ ratio: { of: Token; x: number } | null; /** EW-59: vị trí trong cây ("0.2.1" = con thứ 2 của con thứ 3 của sóng đầu) để lớp vẽ biết sóng mẹ, sóng con. */ path?: string }
export interface V4Model {
  /** Chỉ có ở mô hình v5.3: mọi sóng của cây, bậc lớn trước. */
  waves?: V4Wave[];
  version: string;
  /** EW-55: dựng từ cách đếm v5.3 (một kết quả cho mọi nơi). */
  official?: true;
  asOf: string;
  startDate: string;
  barCount: number;
  rows: V4Row[];
  cards: V4Card[];
  /** Sóng Ngày lồng trong sóng Tuần (cùng một cây — thay cờ "không nhất quán" giữa các engine). */
  nested: boolean;
  guide: { title: string; items: GuidelineItem[]; ok: number; total: number } | null;
  labels: V4Label[];
}

const isStruct = (n: WaveNode) => n.kind === "motive" || n.kind === "corrective";
const ROMAN: Record<string, string> = { i: "1", ii: "2", iii: "3", iv: "4", v: "5" };
/** Nhãn cây ("(3)", "iv", "[B]", "{5}", "w") -> ký hiệu chuẩn 1…5 / A…E / W X Y. */
export function tokenOf(label: string): Token | null {
  const s = label.replace(/[^0-9A-Za-z]/g, "");
  if (!s) return null;
  if (/^[0-5]$/.test(s)) return s as Token;
  if (ROMAN[s]) return ROMAN[s] as Token;
  const u = s.toUpperCase();
  return /^[A-EWXY]$/.test(u) ? (u as Token) : null;
}

const pts = (n: WaveNode): TreePivot[] => [n.children[0].start, ...n.children.map((ch) => ch.end)];
const side = (d: number): "below" | "above" => (d > 0 ? "below" : "above");

/** Mức vô hiệu của cách đếm khi sóng con cuối đang chạy (luật cứng trong sách). */
export function invalidationOf(n: WaveNode): V4Level | null {
  if (!isStruct(n) || !n.children.length) return null;
  const P = pts(n), k = n.children.length - 1, d = n.children[0].dir;
  const lb = n.childLabels;
  if (n.kind === "motive") {
    const diag = n.pattern === "LD" || n.pattern === "ED";
    if (k <= 1) return { price: P[0].price, side: side(d), text: `sóng 2 không vượt gốc sóng 1` };
    if (k === 2) return { price: P[2].price, side: side(d), text: `sóng 3 không về quá điểm kết thúc sóng 2` };
    if (k === 3) return diag ? { price: P[2].price, side: side(d), text: `sóng 4 (nêm) không vượt điểm kết thúc sóng 2` }
      : { price: P[1].price, side: side(d), text: `sóng 4 không lấn vùng giá sóng 1` };
    return { price: P[4].price, side: side(d), text: `sóng 5 không về quá điểm kết thúc sóng 4` };
  }
  // EW-51: tam giác mở rộng ĐÒI C, D, E vượt đầu sóng trước; tam giác chạy ĐÒI B vượt gốc A -> các mức dưới đây không phải mốc vô hiệu của chúng.
  if ((n.pattern === "ETR" && k >= 1) || (n.pattern === "RTR" && k <= 1)) return null;
  const tri = n.pattern === "TR" || n.pattern === "RTR" || n.pattern === "ETR";
  if (tri && k >= 3) { const cd = n.children[k].dir; return { price: P[k - 1].price, side: cd > 0 ? "above" : "below", text: `sóng ${lb[k] ?? ""} (tam giác) không vượt điểm kết thúc sóng ${lb[k - 2] ?? ""}` }; }
  if (k <= 1) {
    if (n.pattern === "FL" || n.pattern === "EX-FL" || n.pattern === "RFL") {
      const a = Math.abs(P[1].price - P[0].price);
      return { price: P[1].price - d * a * DW_FIB.flatB.expandedMax, side: side(d), text: `sóng B (flat) không vượt 138,2% sóng A` };
    }
    return { price: P[0].price, side: side(d), text: `sóng B không vượt gốc sóng A` };
  }
  return { price: P[2].price, side: side(d), text: `sóng C không về quá điểm kết thúc sóng B` };
}

/** Vùng mục tiêu theo tỉ lệ Fibonacci trong sách cho sóng con đang chạy (mô tả, không phải dự báo đã kiểm định). */
export function targetsOf(n: WaveNode): V4Target[] {
  if (!isStruct(n) || !n.children.length) return [];
  const P = pts(n), k = n.children.length - 1, d = n.children[0].dir;
  const L = (a: number, b: number) => Math.abs(P[b].price - P[a].price);
  const pct = (r: number) => `${(r * 100).toFixed(1).replace(".", ",").replace(",0", "")}%`;
  if (n.kind === "motive") {
    if (k === 1) return DW_FIB.zzB.typical.map((r) => ({ price: P[1].price - d * r * L(0, 1), label: `sóng 2 = ${pct(r)} sóng 1` }));
    if (k === 2) return DW_FIB.w3.slice(0, 2).map((r) => ({ price: P[2].price + d * r * L(0, 1), label: `sóng 3 = ${pct(r)} sóng 1` }));
    if (k === 3) return DW_FIB.w4.map((r) => ({ price: P[3].price - d * r * L(2, 3), label: `sóng 4 = ${pct(r)} sóng 3` }));
    if (k === 4) return [{ price: P[4].price + d * L(0, 1), label: "sóng 5 = sóng 1" }, { price: P[4].price + d * 0.618 * L(0, 3), label: "sóng 5 = 61,8% sóng 0→3" }];
    return [];
  }
  if (k === 1) {
    const flat = n.pattern === "FL" || n.pattern === "EX-FL" || n.pattern === "RFL";
    return (flat ? [DW_FIB.flatB.min, 1] : DW_FIB.zzB.typical).map((r) => ({ price: P[1].price - d * r * L(0, 1), label: `sóng B = ${pct(r)} sóng A` }));
  }
  if (k === 2) return DW_FIB.c.map((r) => ({ price: P[2].price + d * r * L(0, 1), label: `sóng C = ${pct(r)} sóng A` }));
  return [];
}

const degreeAt = (t: ScaleTree, level: number): Degree => degreeOfRung(t.kMin + level);
const arrow = (d: number) => (d > 0 ? "↑" : "↓");

function rowOf(t: ScaleTree, n: WaveNode, off: number): V4Row {
  const deg = degreeAt(t, n.level), childDeg = degreeAt(t, n.level - 1);
  const k = n.children.length - 1;
  const tok = k >= 0 ? tokenOf(n.childLabels[k] ?? "") : null;
  const last = n.children[k];
  return {
    level: n.level, frame: n.level > off ? "Tuần" : "Ngày", degree: deg, node: n,
    title: `${n.pattern ? PATTERN_NAME[n.pattern] : n.kind === "motive" ? "Sóng đẩy" : "Sóng điều chỉnh"} ${arrow(n.children[0]?.dir ?? n.dir)}`,
    current: tok && last ? { degree: childDeg, token: tok, text: `${DEGREE_VI[childDeg]} ${degreeNotation(childDeg, tok)}`, dir: last.dir } : null,
    invalidation: invalidationOf(n),
    targets: targetsOf(n),
  };
}

const cardText = (r: V4Row) => `${DEGREE_VI[r.degree]} · ${r.title}${r.current ? ` · đang ${r.current.text} ${arrow(r.current.dir)}` : ""}`;

/** Tỉ trọng tương đối giữa các cách đếm từ điểm cấu trúc (phần dương, chuẩn hoá tổng = 1). KHÔNG phải xác suất. */
export function relativeWeights(scores: number[]): number[] {
  const pos = scores.map((s) => Math.max(0, s));
  const sum = pos.reduce((a, b) => a + b, 0);
  return sum > 0 ? pos.map((s) => s / sum) : scores.map(() => 1 / scores.length);
}

/** Dựng mô hình hiển thị từ chuỗi Ngày (càng dài càng tốt: lịch sử Gateway). */
export function buildV4Model(daily: ElliottCandle[]): V4Model | null {
  if (daily.length < 120) return null;
  const j = buildJointV42(daily);
  const t = j.daily;
  if (!t || !j.weekly || !t.levels[0]?.length) return null;
  const off = j.weekly.kMin - t.kMin;
  const rows = t.position.filter((n) => n.level >= 1 && isStruct(n) && n.children.length).map((n) => rowOf(t, n, off));
  // Chỉ giữ mục tiêu còn ở phía trước theo hướng sóng đang chạy (mục tiêu đã vượt qua không còn ý nghĩa).
  const close = daily[daily.length - 1].close;
  for (const r of rows) r.targets = r.targets.filter((x) => r.current && (x.price - close) * r.current.dir > 0);
  // Ô kịch bản: cách đếm chính = cấu trúc bậc cao nhất; thay thế = lời giải thứ 2 của cùng bậc (tối đa 2).
  const cards: V4Card[] = [];
  if (rows[0]) {
    const alts = t.alternates.filter((a) => a.level === rows[0].level && isStruct(a.node)).slice(0, 2);
    const w = relativeWeights([rows[0].node.score, ...alts.map((a) => a.node.score)]);
    cards.push({ id: "primary", weight: w[0], text: cardText(rows[0]), invalidation: rows[0].invalidation });
    alts.forEach((a, i) => { const r = rowOf(t, a.node, off); cards.push({ id: i ? "alt2" : "alt1", weight: w[i + 1], text: cardText(r), invalidation: r.invalidation }); });
  }
  // Lồng khung: sóng Ngày cuối (bậc dưới thang Tuần) nằm trọn trong sóng Tuần nhỏ nhất đang chạy.
  const wLeaf = t.levels[off]?.[t.levels[off].length - 1];
  const nested = !!wLeaf && t.levels.slice(0, off).every((l) => { const x = l[l.length - 1]; return !x || x.start.i >= wLeaf.start.i; });
  // Hướng dẫn: cấu trúc ĐÃ XONG gần nhất (ưu tiên bậc cao khi cùng thời điểm kết thúc) có ít nhất một hướng dẫn áp dụng.
  let guide: V4Model["guide"] = null;
  let best: WaveNode | null = null;
  for (let lv = t.levels.length - 1; lv >= 1; lv--) for (const n of t.levels[lv]) {
    if (!isStruct(n) || !n.complete || n.children.length < 3) continue;
    if (!best || n.end.i > best.end.i) best = n;
  }
  if (best) {
    const items = guidelineDetails(daily.slice(daily.length - t.barCount), best);
    if (items.length) {
      const deg = degreeAt(t, best.level);
      guide = { title: `${DEGREE_VI[deg]} · ${best.pattern ? PATTERN_NAME[best.pattern] : best.kind} ${String(best.start.time).slice(0, 10)} → ${String(best.end.time).slice(0, 10)}`,
        items, ok: items.filter((x) => x.value > 0).length, total: items.filter((x) => x.value !== 0).length };
    }
  }
  // Nhãn sóng cho chart: mỗi điểm kết thúc sóng con của mọi cấu trúc, ký hiệu theo bậc tuyệt đối.
  const labels: V4Label[] = [];
  for (let lv = 1; lv < t.levels.length; lv++) for (const n of t.levels[lv]) {
    if (!isStruct(n)) continue;
    const deg = degreeAt(t, lv - 1);
    n.children.forEach((ch, k) => {
      const tok = tokenOf(n.childLabels[k] ?? "");
      if (tok) labels.push({ time: String(ch.end.time).slice(0, 10), price: ch.end.price, type: ch.end.type, degree: deg, level: lv - 1, token: tok, text: degreeNotation(deg, tok) });
    });
  }
  return { version: WAVE_TREE_V42_VERSION, asOf: String(t.asOf).slice(0, 10), startDate: String(t.levels[0][0].start.time).slice(0, 10), barCount: t.barCount, rows, cards, nested, guide, labels };
}
