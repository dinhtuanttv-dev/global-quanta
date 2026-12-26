// T-231 S1 — Đếm sóng Elliott cho mẫu hình Pattern Scanner v2 (Pring). Hàm thuần, chỉ đọc các điểm đổi chiều của mẫu.
// MÔ TẢ, CHƯA KIỂM ĐỊNH: nhãn sóng chỉ giải thích hình dạng; tín hiệu / dừng lỗ / mục tiêu vẫn theo luật Pring.
// Nguồn luật: tài liệu "Lý thuyết sóng Elliott" trong Tài liệu dự án của Phòng họp AI (trang 30–31 tam giác, 41–43 nêm chéo),
// đối chiếu với quant-core/elliott/patterns.ts (DW4). Kế hoạch và quyết định: docs/pring/t231/00_KE_HOACH.md.
//   - Tam giác đối xứng / tăng / giảm -> tam giác thu hẹp 0·A·B·C·D·E; mở rộng -> tam giác mở rộng.
//   - Nêm -> nêm chéo 0·1·2·3·4·5 (kết thúc khi mẫu đảo chiều, mở đầu khi tiếp diễn).
//   - Chữ nhật -> THỬ phẳng 0·A·B·C (4 điểm cuối) hoặc W-X-Y (8 điểm) — người dùng chọn Q4 ngày 25/12.
//   - Mẫu khác, hoặc vi phạm luật cứng -> null (giao diện giữ nhãn Đỉnh/Đáy như cũ).
import { degreeNotation, type Token } from "../quant-core/elliott/eval/gold";
import { classifyMotive, classifySevenLeg, classifyThreeLeg, type PatternFit, type PatternPoint, type PatternTag } from "../quant-core/elliott/patterns";

export interface WavePointIn { name: string; i: number; date: string; price: number }
export interface WaveInput { type: string; family: string; dir: "bull" | "bear"; role: string; timeframe: "D" | "W"; points: WavePointIn[] }
export interface WaveRule { id: string; hard: boolean; ok: boolean | null; text: string; page?: number }
export interface WaveLevel { price: number; label: string }
export interface PatternWaves {
  tag: PatternTag;
  name: string;
  /** Song song với `points`: chữ sóng theo ký hiệu bậc ("" = điểm không thuộc cách đếm, giữ trống). */
  labels: string[];
  /** Chữ sóng gốc (không ký hiệu bậc), song song với `points`. */
  tokens: string[];
  /** true khi tam giác mới có 5 điểm (0·A·B·C·D): sóng E chưa hình thành; giao diện có thể ghi "E?" ở nến hiện tại. */
  pending: boolean;
  /** Chữ nhật: cách đếm thử, độ tin thấp. */
  trial: boolean;
  rules: WaveRule[];
  /** Mức vô hiệu của cách đếm (giá đi qua mức này thì cách đếm sai). */
  invalidation: WaveLevel | null;
  /** Mục tiêu tham khảo theo Elliott (tam giác: cú đẩy ≈ chân rộng nhất; nêm: về vùng sóng 2). */
  target: WaveLevel | null;
  /** Hướng Elliott kỳ vọng sau mẫu: +1 lên, −1 xuống. */
  expectDir: 1 | -1 | null;
  context: string;
  /** Cảnh báo khi hướng phá vỡ Pring ngược với hướng Elliott kỳ vọng (mẫu cổ điển vẫn thắng). */
  conflict: string | null;
}

const TRI = new Set(["SYM_TRIANGLE", "ASC_TRIANGLE", "DESC_TRIANGLE"]);
const BROAD = new Set(["BROADENING", "BROAD_FLAT_TOP", "BROAD_FLAT_BOTTOM"]);
const WEDGE = new Set(["RISING_WEDGE", "FALLING_WEDGE"]);
const BROAD_WEDGE = new Set(["BROAD_WEDGE_UP", "BROAD_WEDGE_DOWN"]);
/** Dung sai cạnh ngang của tam giác tăng/giảm (barrier): chặng sau dài hơn chặng trước tới 5% vẫn tính là "không vượt". Đặt trước, không chỉnh theo dữ liệu. */
export const BARRIER_TOL = 0.05;

const len = (a: PatternPoint, b: PatternPoint) => Math.abs(b.price - a.price);
const sgn = (a: PatternPoint, b: PatternPoint): 1 | -1 => (b.price >= a.price ? 1 : -1);
const slope = (a: PatternPoint, b: PatternPoint) => (b.price - a.price) / Math.max(1, b.i - a.i);
const fmt = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: 2 });

/** Ký hiệu theo bậc của dự án (Q1): khung tuần = Intermediate "(A)", khung ngày = Minor "A". */
export function waveNotation(tf: "D" | "W", token: string): string {
  if (!token || token === "0") return "";
  if (!/^[0-5A-EWXY]$/.test(token)) return "";
  return degreeNotation(tf === "W" ? "intermediate" : "minor", token as Token);
}

/** Giữ dãy điểm xen kẽ đỉnh/đáy theo thứ tự nến (điểm Pring đã xen kẽ; đây là lưới an toàn). */
function alternating(points: WavePointIn[]): boolean {
  for (let k = 2; k < points.length; k++) if (Math.sign(points[k - 1].price - points[k - 2].price) === Math.sign(points[k].price - points[k - 1].price)) return false;
  return points.every((p, k) => k === 0 || p.i > points[k - 1].i);
}

/**
 * Luật tam giác theo tài liệu trang 31 (6 điểm o,A,B,C,D,E; 5 điểm = E chưa hình thành).
 * Cứng: 5 sóng; A và D chồng nhau; D không vượt điểm đầu C; C không ngắn nhất; thu hẹp: mỗi chặng C, D, E không vượt điểm đầu
 * chặng trước (dung sai barrier) và hai đường A-C, B-D hội tụ; mở rộng: ngược lại.
 * Hướng dẫn: A dài nhất / E ngắn nhất (thu hẹp) — người dùng chưa quyết là luật cứng (F-Q6) nên để hướng dẫn.
 */
export function triangleRules(p: PatternPoint[], expanding: boolean): WaveRule[] {
  const [o, a, b, c, d] = p;
  const e = p[5] ?? null;
  const L = [len(o, a), len(a, b), len(b, c), len(c, d), ...(e ? [len(d, e)] : [])];
  const beyond = (k: number) => L[k] > L[k - 1] * (1 + BARRIER_TOL);
  const grow = (k: number) => L[k] > L[k - 1];
  // A và D chồng nhau: vùng giá chặng A [o,a] và chặng D [c,d] giao nhau.
  const overlapAD = Math.min(Math.max(o.price, a.price), Math.max(c.price, d.price)) > Math.max(Math.min(o.price, a.price), Math.min(c.price, d.price));
  const dNotBeyondC = expanding ? true : !beyond(3);                // D không vượt điểm đầu C (= điểm B)
  const cNotShortest = !(L[2] < L[0] && L[2] < L[1] && L[2] < L[3] && (!e || L[2] < L[4]));
  const legs = e ? [2, 3, 4] : [2, 3];
  const shape = expanding ? legs.every(grow) : legs.every((k) => !beyond(k));
  const sAC = slope(a, c), sBD = slope(b, d);
  const xEnd = (e ?? d).i;
  const gap0 = Math.abs(a.price - b.price), gap1 = Math.abs((a.price + sAC * (xEnd - a.i)) - (b.price + sBD * (xEnd - b.i)));
  const lines = expanding ? gap1 > gap0 : gap1 < gap0;
  const rules: WaveRule[] = [
    { id: "tri-5", hard: true, ok: e ? true : null, text: e ? "Đủ 5 sóng A-B-C-D-E" : "Sóng E chưa hình thành", page: 31 },
    { id: "tri-ad", hard: true, ok: overlapAD, text: "Sóng A và sóng D chồng nhau", page: 31 },
    { id: "tri-c-short", hard: true, ok: cNotShortest, text: "Sóng C không phải sóng ngắn nhất", page: 31 },
    expanding
      ? { id: "tri-grow", hard: true, ok: shape, text: "Mỗi sóng C, D, E dài hơn sóng trước (mở rộng)", page: 31 }
      : { id: "tri-d", hard: true, ok: dNotBeyondC, text: "Sóng D không vượt điểm khởi đầu sóng C", page: 31 },
    ...(expanding ? [] : [{ id: "tri-shrink", hard: true, ok: shape, text: "C, D, E không vượt điểm đầu sóng trước (thu hẹp)", page: 31 }]),
    { id: "tri-lines", hard: true, ok: lines, text: expanding ? "Hai đường A-C và B-D phân kỳ" : "Hai đường A-C và B-D hội tụ", page: 30 },
    expanding
      ? { id: "tri-ae", hard: false, ok: e ? L[0] <= Math.min(...L) && L[4] >= Math.max(...L) : null, text: "Sóng A ngắn nhất, sóng E dài nhất", page: 31 }
      : { id: "tri-ae", hard: false, ok: e ? L[0] >= Math.max(...L) && L[4] <= Math.min(...L) : null, text: "Sóng A dài nhất, sóng E ngắn nhất", page: 31 },
    { id: "tri-pos", hard: false, ok: null, text: "Tam giác xuất hiện ở sóng 4, B hoặc X — không bao giờ ở sóng 2 hay A", page: 31 },
  ];
  return rules;
}

const hardOk = (rules: WaveRule[]) => rules.every((r) => !r.hard || r.ok !== false);
const fromFit = (f: PatternFit): WaveRule[] => f.rules.map((r) => ({ id: r.id, hard: r.severity === "hard", ok: r.pass, text: r.text }));

/** Chỉ cửa sổ kết thúc ở điểm cuối của mẫu (điểm gần hiện tại nhất); cửa sổ sớm hơn sẽ để điểm mới nằm ngoài cách đếm. */
function windows(n: number, size: number): number[] {
  return n >= size ? [n - size] : [];
}

/** Chiều chuyển động của nêm: nêm tăng (kể cả nêm mở rộng tăng) đi lên, nêm giảm đi xuống. */
const wedgeMotion = (type: string): 1 | -1 => (type === "RISING_WEDGE" || type === "BROAD_WEDGE_UP" ? 1 : -1);

/**
 * T-237 F5 (N8): cửa sổ 6 điểm MỚI NHẤT có sóng 1 cùng chiều nêm (kế hoạch T-231: "6 điểm hợp lệ cuối cùng"). Trước đây luôn lấy
 * 6 điểm cuối: nêm giảm kết thúc ở một đỉnh hồi thì điểm 0 rơi vào đáy, sóng 1 đi lên trong nêm đi xuống -> 0% đếm được.
 * Điểm sau sóng 5 (nhịp hồi) nằm ngoài cách đếm. Null khi không đủ điểm.
 */
function wedgeWindow(P: PatternPoint[], type: string): number | null {
  const dir = wedgeMotion(type);
  for (const s of [P.length - 6, P.length - 7]) if (s >= 0 && sgn(P[s], P[s + 1]) === dir) return s;
  return null;
}

/** Chỉ số (trong `points`) của điểm cuối thuộc cách đếm — điểm sau đó (nếu có) nằm ngoài cách đếm. */
export function countedEnd(w: Pick<PatternWaves, "tokens">): number {
  for (let k = w.tokens.length - 1; k >= 0; k--) if (w.tokens[k]) return k;
  return -1;
}

function pad(n: number, start: number, toks: string[]): string[] {
  const out = new Array<string>(n).fill("");
  toks.forEach((t, k) => { out[start + k] = t; });
  return out;
}

function finish(inp: WaveInput, tag: PatternTag, name: string, tokens: string[], rest: Omit<PatternWaves, "tag" | "name" | "labels" | "tokens">): PatternWaves {
  const labels = tokens.map((t) => waveNotation(inp.timeframe, t));
  return { tag, name, labels, tokens, ...rest };
}

/** Đếm sóng cho một mẫu. Trả null khi mẫu không thuộc họ có tương ứng Elliott hoặc không cách đếm nào qua luật cứng. */
export function patternWaves(inp: WaveInput): PatternWaves | null {
  const pts = inp.points ?? [];
  if (pts.length < 4 || !alternating(pts)) return null;
  const P: PatternPoint[] = pts.map((x) => ({ i: x.i, price: x.price }));
  const pringDir: 1 | -1 = inp.dir === "bear" ? -1 : 1;
  const n = P.length;

  if (TRI.has(inp.type) || BROAD.has(inp.type)) {
    const expanding = BROAD.has(inp.type);
    const tryWin = (start: number, size: 5 | 6) => {
      const w = P.slice(start, start + size);
      const rules = triangleRules(w, expanding);
      return hardOk(rules) ? { start, w, rules, size } : null;
    };
    let hit: { start: number; w: PatternPoint[]; rules: WaveRule[]; size: 5 | 6 } | null = null;
    if (n >= 6) for (const s of windows(n, 6)) { hit = tryWin(s, 6); if (hit) break; }
    // Đúng 5 điểm: E đang hình thành (6 điểm trở lên mà cửa sổ 6 điểm cuối không hợp lệ -> không đếm).
    if (!hit && n === 5) hit = tryWin(0, 5);
    if (!hit) return null;
    const { start, w, rules, size } = hit;
    const pending = size === 5;
    const toks = ["0", "A", "B", "C", "D", "E"].slice(0, size);
    const o = w[0], a = w[1], c = w[3], last = w[size - 1];
    const thrust: 1 | -1 = (-sgn(o, a)) as 1 | -1;                 // chặng A đi ngược xu hướng trước -> cú đẩy theo xu hướng trước
    const widest = Math.max(...w.slice(1).map((pt, k) => len(w[k], pt)));
    const target = !expanding && !pending ? { price: last.price + thrust * widest, label: `Elliott · cú đẩy ≈ chân rộng nhất ${fmt(last.price + thrust * widest)} (tham khảo)` } : null;
    // T-237 F5 (N9b): tam giác MỞ RỘNG chờ E thì E PHẢI vượt điểm cuối C mới hợp lệ (mỗi sóng dài hơn sóng trước) — câu "vô hiệu khi
    // E vượt C" chỉ đúng cho tam giác thu hẹp. Mở rộng: không có mức vô hiệu theo giá lúc chờ E, ghi điều kiện vào context.
    const invalidation = pending
      ? (expanding ? null : { price: c.price, label: `Vô hiệu đếm sóng: E vượt điểm cuối C ${fmt(c.price)}` })
      : { price: last.price, label: `Vô hiệu đếm sóng: quay lại qua E ${fmt(last.price)}` };
    // T-237 (T7): cách đếm bắt đầu giữa mẫu thì "xu hướng trước" suy từ chặng đầu cửa sổ không đáng tin — ngược hướng Pring thì
    // ghi chưa xác định, không khẳng định mâu thuẫn và không vẽ mục tiêu theo hướng đó.
    const unsure = start > 0 && thrust !== pringDir;
    const conflict = unsure ? "Chiều cú đẩy chưa xác định: cách đếm bắt đầu giữa mẫu nên không suy được xu hướng trước." : thrust !== pringDir ? `Mâu thuẫn với Elliott: cú đẩy sau tam giác kỳ vọng ${thrust > 0 ? "đi lên" : "đi xuống"} theo chặng trước, bộ lọc Pring xét hướng ${pringDir > 0 ? "lên" : "xuống"}. Mẫu cổ điển vẫn được ưu tiên.` : null;
    return finish(inp, expanding ? "ETR" : "TR", expanding ? "Tam giác mở rộng" : "Tam giác thu hẹp", pad(n, start, toks), {
      pending, trial: false, rules, invalidation, target: unsure ? null : target, expectDir: unsure ? pringDir : thrust, conflict,
      context: `Elliott: tam giác thường là sóng 4, B hoặc X — sau sóng E là cú đẩy theo xu hướng trước (tài liệu trang 31).${pending && expanding ? ` Tam giác mở rộng: sóng E phải vượt điểm cuối C ${fmt(c.price)} thì cách đếm mới hợp lệ.` : ""}`,
    });
  }

  if (WEDGE.has(inp.type) || BROAD_WEDGE.has(inp.type)) {
    if (n < 6) return null;
    const position = inp.role === "continuation" ? "first" : "last";
    const ws = wedgeWindow(P, inp.type);
    for (const s of ws == null ? [] : [ws]) {
      const w = P.slice(s, s + 6);
      const fits = classifyMotive(w, position).filter((f) => (f.tag === "ED" || f.tag === "LD") && f.valid);
      const f = fits[0];
      if (!f) continue;
      const rules = fromFit(f).map((r) => (r.id.startsWith("diag") ? { ...r, page: 41 } : r));
      const w5 = w[5], w2 = w[2], w0 = w[0];
      const after: 1 | -1 = (-sgn(w0, w5)) as 1 | -1;
      const ending = f.tag === "ED";
      const conflict = ending && after !== pringDir ? `Mâu thuẫn với Elliott: sau nêm chéo kết thúc giá thường đảo chiều ${after > 0 ? "đi lên" : "đi xuống"}, bộ lọc Pring xét hướng ${pringDir > 0 ? "lên" : "xuống"}. Mẫu cổ điển vẫn được ưu tiên.` : null;
      return finish(inp, f.tag, ending ? "Nêm chéo kết thúc" : "Nêm chéo mở đầu", pad(n, s, ["0", "1", "2", "3", "4", "5"]), {
        pending: false, trial: false, rules,
        invalidation: { price: w5.price, label: `Vô hiệu đếm sóng: vượt điểm cuối sóng 5 ${fmt(w5.price)}` },
        target: ending ? { price: w2.price, label: `Elliott · về vùng sóng 2 ${fmt(w2.price)} (tham khảo, tài liệu trang 42)` } : null,
        expectDir: ending ? after : ((-after) as 1 | -1), conflict,
        context: ending ? "Elliott: nêm chéo kết thúc xuất hiện ở sóng 5 hoặc C — sau đó giá thường đảo chiều mạnh (tài liệu trang 41–42)." : "Elliott: nêm chéo mở đầu xuất hiện ở sóng 1 hoặc A (tài liệu trang 43).",
      });
    }
    return null;
  }

  if (inp.type === "RECTANGLE") {
    // THỬ (Q4): 8 điểm -> W-X-Y (hai điều chỉnh nối bằng X); còn lại -> phẳng / zigzag trên 4 điểm cuối.
    if (n >= 8) {
      const s = n - 8, w = P.slice(s);
      const f = classifySevenLeg(w).find((x) => x.valid && x.tag === "D3");
      if (f) {
        const toks = ["0", "", "", "W", "X", "", "", "Y"];
        return finish(inp, "D3", "Điều chỉnh kép W-X-Y (thử)", pad(n, s, toks), {
          pending: false, trial: true, rules: fromFit(f), invalidation: { price: w[7].price, label: `Vô hiệu đếm sóng: vượt điểm cuối Y ${fmt(w[7].price)}` },
          target: null, expectDir: (-sgn(w[0], w[7])) as 1 | -1, conflict: null,
          context: "Elliott (thử): chữ nhật có thể là điều chỉnh kép W-X-Y. Tài liệu không có mẫu chữ nhật — độ tin thấp.",
        });
      }
    }
    const s = n - 4, w = P.slice(s);
    const f = classifyThreeLeg(w[0], w[1], w[2], w[3]).find((x) => x.valid && x.tag !== "D3");
    if (!f) return null;
    return finish(inp, f.tag, `${f.name} (thử)`, pad(n, s, ["0", "A", "B", "C"]), {
      pending: false, trial: true, rules: fromFit(f), invalidation: { price: w[3].price, label: `Vô hiệu đếm sóng: vượt điểm cuối C ${fmt(w[3].price)}` },
      target: null, expectDir: (-sgn(w[0], w[1])) as 1 | -1, conflict: null,
      context: "Elliott (thử): chữ nhật có thể là sóng phẳng A-B-C. Tài liệu không có mẫu chữ nhật — độ tin thấp.",
    });
  }
  return null;
}

/**
 * Khi patternWaves trả null cho tam giác / mở rộng / nêm: luật cứng nào vi phạm trên cửa sổ điểm cuối — để Smart Note giải thích
 * vì sao mẫu cổ điển này KHÔNG khớp cách đếm Elliott (thay vì im lặng). Null khi mẫu ngoài phạm vi hoặc đã đếm được.
 */
export function wavesMismatch(inp: WaveInput): { family: string; failed: WaveRule[] } | null {
  if (patternWaves(inp)) return null;
  const pts = inp.points ?? [];
  if (pts.length < 5 || !alternating(pts)) return null;
  const P: PatternPoint[] = pts.map((x) => ({ i: x.i, price: x.price }));
  if (TRI.has(inp.type) || BROAD.has(inp.type)) {
    const size = P.length >= 6 ? 6 : 5;
    const failed = triangleRules(P.slice(P.length - size), BROAD.has(inp.type)).filter((r) => r.hard && r.ok === false);
    return failed.length ? { family: BROAD.has(inp.type) ? "Tam giác mở rộng" : "Tam giác thu hẹp", failed } : null;
  }
  if ((WEDGE.has(inp.type) || BROAD_WEDGE.has(inp.type)) && P.length >= 6) {
    const s = wedgeWindow(P, inp.type);
    if (s == null) return null;
    const f = classifyMotive(P.slice(s, s + 6), inp.role === "continuation" ? "first" : "last").find((x) => x.tag === "ED" || x.tag === "LD");
    const failed = f ? fromFit(f).filter((r) => r.hard && r.ok === false) : [];
    return failed.length ? { family: "Nêm chéo", failed } : null;
  }
  return null;
}
