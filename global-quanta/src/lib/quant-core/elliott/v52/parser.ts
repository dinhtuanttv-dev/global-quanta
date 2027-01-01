// Elliott Pro v5.2 (EW-52) — bộ đếm theo NGỮ PHÁP CỨNG (docs/elliott-pro-v52). Hàm thuần, không gọi mạng.
//   Khác bộ v4.2: sóng con được dùng để BÁC sóng cha (bài 4, 5, 17, 19, 23), không phải để cộng điểm.
//   1. Pivot: zigzag đối xứng theo TỶ LỆ giá, ngưỡng CỐ ĐỊNH (không phụ thuộc cửa sổ nến; bộ cũ cần tăng nhiều hơn giảm). Trong mỗi đoạn, bỏ dần dao động nhỏ nhất theo log giá.
//   2. solve(i, j, d) = cách đếm tốt nhất của đoạn cho TỪNG dạng. Cha chọn con theo (dạng được phép, vị trí) -> quy hoạch động
//      cho đúng nghiệm tốt nhất của ngữ pháp, không chốt sớm một lời giải.
//   3. Ba trạng thái: đúng loại / sai loại (loại cả cha) / chưa biết (đoạn quá ngắn để thấy cấu trúc; bị trừ điểm, không coi là đạt).
//   4. Chân chưa đếm được phải "sạch" (không có giá vượt hai đầu). Nhờ vậy điểm cuối sóng được phép khác cực trị (bài 20: sóng 5 cụt,
//      B vượt đỉnh, tam giác) nhưng chỉ khi có cấu trúc giải thích.
//   5. Điểm là TRUNG BÌNH nên mẫu 5 chân không được lợi hơn mẫu 3 chân. Điểm chỉ để xếp hạng, KHÔNG phải xác suất.
import type { ElliottCandle } from "../elliottGet.js";
import type { PatternTag } from "../patterns";
import { MAX_B_55, MAX_ETR_55 } from "./official";

/** Quy ước của dự án, chốt trước khi đo; không hiệu chỉnh theo kết quả giá. */
export const CFG52 = Object.freeze({
  basePct: 0.04, maxInner: 8, depth: 5,
  /** EW-55: cấu trúc ĐANG CHẠY giữ nhiều điểm hơn; chỉ đoạn này nhận thêm điểm xoay mới nên rút về 8 làm cách chia nhảy qua lại. */
  maxOpen: 12,
  /** Điểm của chân chưa biết: quá ngắn để đếm / dài nhưng không dạng nào khớp. */
  unknown: 0.35, unresolved: 0.15,
  /** Đoạn phải có ít nhất số chặng này thì mới đủ rõ để kết luận "sai loại". */
  condemnLegs: 5,
  /** "Find the five first" (bài 2): khi điểm gần ngang nhau, gốc là xung lực được xét trước. */
  fiveFirst: 0.03,
  /** EW-53, chỉ khi bật `capY`: Y không quá 161,8% W, đo log (Elliottwave Forecast). */
  maxY: 1.618,
});

export interface Pivot52 { i: number; price: number; type: "H" | "L"; confirmed: boolean }
export interface Node52 {
  kind: "motive" | "corrective" | "leg";
  pattern: PatternTag | null;
  dir: 1 | -1;
  start: Pivot52;
  end: Pivot52;
  complete: boolean;
  children: Node52[];
  score: number;
}
type Best = Map<PatternTag, Node52>;
type Queue = { tag: PatternTag; p: Pivot52[]; ub: number }[];

const MOTIVE = new Set<PatternTag>(["IM", "LD", "ED"]);
const TRI: PatternTag[] = ["TR", "RTR", "ETR"];
const CORR: PatternTag[] = ["ZZ", "FL", "EX-FL", "RFL", "D3", ...TRI];
/** Sóng 2 không là tam giác đơn (Frost & Prechter; không có trong bài học). */
const CORR2 = CORR.filter((t) => !TRI.includes(t));
const FIRST: PatternTag[] = ["IM", "LD"], THIRD: PatternTag[] = ["IM"], LAST: PatternTag[] = ["IM", "ED"];

/** Điều chỉnh đơn. W và Y phải là dạng đơn: W-X-Y lồng trong W-X-Y khớp được với gần như mọi đồ thị nên không nói lên điều gì. */
const SIMPLE: PatternTag[] = ["ZZ", "FL", "EX-FL", "RFL"], ZIG: PatternTag[] = ["ZZ", "D3"];
/** Gốc chỉ được là dạng tự đứng được. Nêm kết thúc cần bốn sóng trước nó; tam giác chỉ có ở sóng 4 / B / X (bài 23, sách). */
const ROOTS = new Set<PatternTag>(["IM", "LD", "ZZ", "FL", "EX-FL", "D3"]);

/** Dạng được phép của từng sóng con, theo dạng của sóng cha. Có hai dòng khi sách cho hai cấu trúc (nêm mở đầu). */
const GRAMMAR: Partial<Record<PatternTag, PatternTag[][][]>> = {
  IM: [[FIRST, CORR2, THIRD, CORR, LAST]],
  LD: [[ZIG, ZIG, ZIG, ZIG, ZIG], [FIRST, CORR2, THIRD, CORR, THIRD]],
  ED: [[ZIG, ZIG, ZIG, ZIG, ZIG]],
  ZZ: [[FIRST, CORR, LAST]],
  FL: [[CORR2, CORR, LAST]], "EX-FL": [[CORR2, CORR, LAST]], RFL: [[CORR2, CORR, LAST]],
  D3: [[SIMPLE, [...SIMPLE, ...TRI], [...SIMPLE, ...TRI]]],
  TR: [[CORR2, CORR2, CORR2, CORR2, CORR]], RTR: [[CORR2, CORR2, CORR2, CORR2, CORR]], ETR: [[CORR2, CORR2, CORR2, CORR2, CORR]],
};
export const grammarOf = (tag: PatternTag) => GRAMMAR[tag] ?? [];
const FIVE: PatternTag[] = ["IM", "LD", "ED", ...TRI], THREE: PatternTag[] = ["ZZ", "FL", "EX-FL", "RFL", "D3"];

const len = (a: Pivot52, b: Pivot52) => Math.abs(b.price - a.price);
const amp = (a: Pivot52, b: Pivot52) => Math.abs(Math.log(b.price / a.price));
/** 1 khi v nằm trong [lo, hi], giảm dần theo khoảng cách log. */
const within = (v: number, lo: number, hi: number) => (v <= 0 ? 0 : Math.exp(-3 * Math.max(0, Math.log(lo / v), Math.log(v / hi))));
const near = (v: number, xs: readonly number[]) => Math.max(...xs.map((x) => within(v, x * 0.9, x * 1.1)));

/** Zigzag đối xứng: đảo chiều khi giá đi ngược cực trị một tỷ lệ (1 + pct), lên hay xuống như nhau. Cực trị cuối chưa xác nhận. */
export function logZigzag(c: ElliottCandle[], pct: number): Pivot52[] {
  const out: Pivot52[] = [], f = 1 + pct;
  if (c.length < 3) return out;
  let dir = 0, hi = 0, lo = 0;
  const push = (i: number, type: "H" | "L", confirmed: boolean) => out.push({ i, price: type === "H" ? c[i].high : c[i].low, type, confirmed });
  for (let i = 1; i < c.length; i++) {
    if (dir >= 0 && c[i].high >= c[hi].high) hi = i;
    if (dir <= 0 && c[i].low <= c[lo].low) lo = i;
    if (dir === 0) {
      if (hi > lo && c[hi].high >= c[lo].low * f) { push(lo, "L", true); dir = 1; }
      else if (lo > hi && c[hi].high >= c[lo].low * f) { push(hi, "H", true); dir = -1; }
    } else if (dir > 0) {
      if (hi !== i && c[hi].high >= c[i].low * f) { push(hi, "H", true); dir = -1; lo = i; }
    } else if (lo !== i && c[i].high >= c[lo].low * f) { push(lo, "L", true); dir = 1; hi = i; }
  }
  if (dir) push(dir > 0 ? hi : lo, dir > 0 ? "H" : "L", false);
  return out;
}

/**
 * Luật cứng của cấu trúc ĐÃ XONG (6 hoặc 4 điểm; giá các chân đã đổi chiều đúng). Cùng kết quả với classifyMotive / classifyThreeLeg /
 * classifyTriangle của patterns.ts (test đối chiếu từng luật), chỉ bỏ phần dựng câu chữ vì hàm này chạy hàng trăm nghìn lần.
 */
export function closedLegal(tag: PatternTag, p: readonly { x: number; price: number }[], official = false): boolean {
  const s = p[1].price > p[0].price ? 1 : -1, L = p.slice(1).map((q, m) => Math.abs(q.price - p[m].price));
  const slope = (a: number, b: number) => (p[b].price - p[a].price) / Math.max(1, p[b].x - p[a].x);
  if (MOTIVE.has(tag)) {
    if (L[1] >= L[0] || (L[2] < L[0] && L[2] < L[4]) || s * (p[3].price - p[1].price) <= 0) return false;
    const overlap = s * (p[4].price - p[1].price) <= 0;
    if (tag === "IM") return !overlap;
    const bend = s * (slope(1, 3) - slope(2, 4));
    return overlap && ((L[2] < L[0] && L[4] < L[2] && L[3] < L[1] && bend < 0) || (L[2] > L[0] && L[4] > L[2] && L[3] > L[1] && bend > 0));
  }
  if (TRI.includes(tag)) {
    const ac = slope(1, 3), bd = slope(2, 4), from = Math.abs(p[1].price - p[2].price);
    const to = Math.abs(p[1].price + ac * (p[5].x - p[1].x) - (p[2].price + bd * (p[5].x - p[2].x)));
    if (official && tag === "RTR" && L[1] > MAX_B_55 * L[0]) return false;
    if (official && tag === "ETR" && [1, 2, 3, 4].some((m) => L[m] > MAX_ETR_55 * L[m - 1])) return false;
    if (tag === "ETR") return L[2] > L[1] && L[3] > L[2] && L[4] > L[3] && to > from;
    return L[1] > L[0] === (tag === "RTR") && L[2] <= L[1] && L[3] <= L[2] && L[4] <= L[3] && to < from;
  }
  const b = L[1] / L[0], past = s * (p[3].price - p[1].price) > 0;
  if (tag === "ZZ") return b < 1 && past;
  if (tag === "FL") return b >= 0.9 && b <= 1.05;
  if (tag === "D3") return b < 1;
  return b > 1 && (!official || b <= MAX_B_55) && past === (tag === "EX-FL");
}

/** Bảng cực trị thưa: max high / min low của đoạn nến bất kỳ trong O(1). */
function rangeTable(c: ElliottCandle[]) {
  const n = c.length, hi: Float64Array[] = [Float64Array.from(c, (b) => b.high)], lo: Float64Array[] = [Float64Array.from(c, (b) => b.low)];
  for (let w = 1; 2 * w <= n; w *= 2) {
    const H = hi[hi.length - 1], L = lo[lo.length - 1], m = n - 2 * w + 1;
    hi.push(Float64Array.from({ length: m }, (_, i) => Math.max(H[i], H[i + w])));
    lo.push(Float64Array.from({ length: m }, (_, i) => Math.min(L[i], L[i + w])));
  }
  const q = (t: Float64Array[], f: (a: number, b: number) => number, a: number, b: number) => { const k = 31 - Math.clz32(b - a + 1); return f(t[k][a], t[k][b - (1 << k) + 1]); };
  return { hi: (a: number, b: number) => (a > b ? -Infinity : q(hi, Math.max, a, b)), lo: (a: number, b: number) => (a > b ? Infinity : q(lo, Math.min, a, b)) };
}

/**
 * Rút gọn chuỗi pivot xen kẽ về ≤ max điểm bên trong: lần lượt bỏ chặng nhỏ nhất (theo log) mà hai chặng kề đều lớn hơn.
 * Hai đầu luôn giữ. Chỉ phụ thuộc đoạn đang xét, nên cùng một đoạn luôn cho cùng điểm chia dù cửa sổ nến thay đổi.
 */
export function reducePivots(p: Pivot52[], max: number, official = false): Pivot52[] {
  let xs = p.slice();
  while (official && xs.length - 2 > max) {
    // Làm tròn để đổi đơn vị giá không đổi thứ tự bỏ. Biên độ bằng nhau vẫn rút được; dãy chỉ tăng hoặc chỉ giảm thì bỏ chặng trong nhỏ nhất.
    const A = xs.slice(1).map((q, k) => Math.round(amp(xs[k], q) * 1e9)), inner = A.slice(1, -1).map((_, k) => k + 1);
    const mins = inner.filter((k) => A[k] <= A[k - 1] && A[k] <= A[k + 1]).sort((a, b) => A[a] - A[b] || a - b);
    const todo = mins.length ? mins : [inner.reduce((a, b) => (A[b] < A[a] ? b : a))], take = Math.max(1, Math.min(todo.length, Math.floor((xs.length - 2 - max) / 4)));
    const drop = new Set<number>();
    for (const k of todo) { if (drop.size >= 2 * take) break; if (!drop.has(k) && !drop.has(k + 1)) { drop.add(k); drop.add(k + 1); } }
    xs = xs.filter((_, k) => !drop.has(k));
  }
  while (!official && xs.length - 2 > max) {
    const A = xs.slice(1).map((q, k) => amp(xs[k], q));
    const mins: number[] = [];
    for (let k = 1; k < A.length - 1; k++) if (A[k] <= A[k - 1] && A[k] < A[k + 1]) mins.push(k);
    if (!mins.length) break;
    mins.sort((a, b) => A[a] - A[b]);
    // Còn dư nhiều thì bỏ nhiều đáy cục bộ một lượt; gần tới hạn thì bỏ từng cái để đúng thứ tự.
    const take = Math.max(1, Math.min(mins.length, Math.floor((xs.length - 2 - max) / 4)));
    const drop = new Set<number>();
    for (const k of mins.slice(0, take)) { drop.add(k); drop.add(k + 1); }
    xs = xs.filter((_, k) => !drop.has(k));
  }
  return xs;
}

export interface Parser52 { pivots: Pivot52[]; roots: Node52[]; candidates: number }

/** Giá quy về cùng một thang (lũy thừa 10) và cùng số chữ số trước khi so sánh: 10,35 nghìn và 10.350 đồng phải cho cùng một phép tính. */
function canonical(c: ElliottCandle[]): ElliottCandle[] {
  const k = c.length && c[0].close > 0 ? -Number(c[0].close.toExponential(11).split("e")[1]) : 0;
  const f = (v: number) => { const [m, e] = v.toExponential(11).split("e"); return Number(`${m}e${Number(e) + k}`); };
  return c.map((b) => ({ ...b, open: f(b.open), high: f(b.high), low: f(b.low), close: f(b.close) }));
}

export function parse52(raw: ElliottCandle[], opts: { basePct?: number; depth?: number; capY?: boolean; /** EW-55: một bộ luật thống nhất, tìm kiếm có giới hạn, không phụ thuộc đơn vị giá. */ official?: boolean } = {}): Parser52 {
  const c = opts.official ? canonical(raw) : raw;
  const basePct = opts.basePct ?? CFG52.basePct, depth = opts.depth ?? CFG52.depth;
  const P = logZigzag(c, basePct);
  const none: Parser52 = { pivots: P, roots: [], candidates: 0 };
  const official = opts.official === true;
  if (P.length < (official ? 3 : 4)) return none;
  const R = rangeTable(c), lastBar = c.length - 1, E = P.length - 1;
  const at = new Map(P.map((p, k) => [p, k]));
  let candidates = 0;
  // Độ dốc tính theo NGÀY LỊCH như bộ kiểm luật v5.1, để hai bên không lệch nhau ở nêm và tam giác.
  const days = c.map((b, i) => { const t = Date.parse(`${String(b.time).slice(0, 10)}T00:00:00Z`); return Number.isFinite(t) ? Math.round(t / 864e5) : i; });
  const dated = (p: Pivot52[]) => p.map((q) => ({ x: days[q.i], price: q.price }));

  /** Không có giá nào giữa hai đầu vượt ra ngoài hai đầu. */
  const clean = (a: Pivot52, b: Pivot52) => {
    const hi = Math.max(a.price, b.price), lo = Math.min(a.price, b.price);
    return R.hi(a.i + 1, b.i - 1) <= hi && R.lo(a.i + 1, b.i - 1) >= lo;
  };
  /** Cực trị đã đi được của sóng đang chạy từ a (gồm mọi nến tới nay). null = chưa đi đúng hướng hoặc đã phá gốc. */
  const running = (a: Pivot52): Pivot52 | null => {
    if (a.i >= lastBar) return null;
    const up = a.type === "L";
    if (up ? R.lo(a.i + 1, lastBar) < a.price : R.hi(a.i + 1, lastBar) > a.price) return null;
    return extreme(a);
  };
  const extreme = (a: Pivot52): Pivot52 | null => {
    const up = a.type === "L", v = up ? R.hi(a.i + 1, lastBar) : R.lo(a.i + 1, lastBar);
    if (up ? v <= a.price : v >= a.price) return null;
    let i = lastBar;
    while (i > a.i && (up ? c[i].high : c[i].low) !== v) i--;
    return { i, price: v, type: up ? "H" : "L", confirmed: false };
  };
  const leg = (a: Pivot52, b: Pivot52, complete: boolean, score: number): Node52 =>
    ({ kind: "leg", pattern: null, dir: b.type === "H" ? 1 : -1, start: a, end: b, complete, children: [], score });

  const redMemo = new Map<number, Pivot52[]>();
  const reduced = (i: number, j: number, max: number = CFG52.maxInner) => {
    const key = (i * 100003 + j) * 2 + (max === CFG52.maxInner ? 0 : 1), hit = redMemo.get(key);
    if (hit) return hit;
    const r = reducePivots(P.slice(i, j + 1), max, official);
    redMemo.set(key, r);
    return r;
  };

  /** Độ dốc đường 1–3 trừ độ dốc đường 2–4, theo ngày lịch. */
  const bend = (p: Pivot52[]) => { const v = (a: number, b: number) => (p[b].price - p[a].price) / Math.max(1, days[p[b].i] - days[p[a].i]); return v(1, 3) - v(2, 4); };
  /** Luật cứng về giá của cấu trúc có các điểm p; open = sóng cuối còn chạy (điểm cuối là cực trị tạm). */
  function legal(tag: PatternTag, p: Pivot52[], open: boolean): boolean {
    const s = p[1].type === "H" ? 1 : -1, k = p.length - 1, beyond = (a: Pivot52, b: Pivot52) => s * (a.price - b.price) > 0;
    // Đỉnh và đáy xen kẽ chưa đủ: giá của từng chân cũng phải đổi chiều.
    for (let m = 0; m < k; m++) if (s * (m % 2 ? -1 : 1) * (p[m + 1].price - p[m].price) <= 0) return false;
    const L = p.slice(1).map((q, m) => len(p[m], q));
    if (MOTIVE.has(tag)) {
      const diag = tag !== "IM";
      // Mọi nến của sóng 2 / 4, không chỉ điểm chốt (bài 12).
      const worst = (m: number) => { const a = p[m - 1].i, b = open && m === k ? lastBar : p[m].i; return s > 0 ? R.lo(a + 1, b) : R.hi(a + 1, b); };
      if (s * (worst(2) - p[0].price) <= 0) return false;
      if (k >= 4 && !beyond(p[3], p[1])) return false;
      if (k >= 4 && s * (worst(4) - (diag ? p[2] : p[1]).price) <= 0) return false;
      if (k === 5 && L[2] < L[0] && L[2] < L[4]) return false;
      if (diag) {
        if (k < 4) return false; // chưa đủ sóng để nhận ra nêm: không đoán trước
        const con = L[2] < L[0] && L[3] < L[1] && (k < 5 || L[4] < L[2]), exp = L[2] > L[0] && L[3] > L[1];
        if (!con && !exp) return false;
        if (k === 5 && s * (p[4].price - p[1].price) > 0) return false;
        // Bốn sóng đầu đã chốt thì hai đường biên cũng đã chốt: sai chiều hội tụ là không thể hoàn tất, dù sóng 5 đi thế nào.
        if (official && open && k === 5) { const b = s * bend(p); if (!((con && b < 0) || (exp && b > 0))) return false; }
      }
      if (k === 5 && !open) return closedLegal(tag, dated(p), official);
      return true;
    }
    if (TRI.includes(tag)) {
      if (k < 4) return false;
      if (k === 5 && !open) return closedLegal(tag, dated(p), official);
      if (official) {
        if (tag === "RTR" && L[1] > MAX_B_55 * L[0]) return false;
        for (let m = 1; tag === "ETR" && m < k; m++) if (L[m] > MAX_ETR_55 * L[m - 1]) return false;
        if (k === 5) { const b = s * bend(p); if (tag === "ETR" ? b <= 0 : b >= 0) return false; }
      }
      if (tag !== "ETR" && L[1] > L[0] !== (tag === "RTR")) return false;
      for (let m = 2; m < k; m++) if (L[m] > L[m - 1] !== (tag === "ETR")) return false;
      if (open && tag !== "ETR" && L[k - 1] > L[k - 2]) return false;
      return true;
    }
    const b = L[1] / L[0];
    if (opts.capY && tag === "D3" && k === 3 && amp(p[2], p[3]) > CFG52.maxY * amp(p[0], p[1])) return false;
    if (k === 3 && !open) return closedLegal(tag, dated(p), official);
    if (tag === "RFL") return false; // chỉ biết là flat chạy khi C đã xong
    if (tag === "ZZ" || tag === "D3") return b < 1;
    if (tag === "FL") return b >= 0.9 && b <= 1.05;
    return b > 1.05 && b <= (official ? MAX_B_55 : 1.5);
  }

  /**
   * Hình nằm ĐÚNG vạch của một luật (B hồi đúng 90,0%; hai đường nêm song song) đạt hay không là do sai số số thực, nên đổi đơn vị giá là đổi
   * kết quả. Bản chính thức chỉ nhận hình vẫn hợp luật khi từng điểm xê dịch một phần tỉ.
   */
  const holds = (tag: PatternTag, p: Pivot52[], open: boolean) =>
    (!official || p.every((q, m) => [1 - 1e-9, 1 + 1e-9].every((k) => legal(tag, p.map((x, n) => (n === m ? { ...q, price: q.price * k } : x)), open))));

  const sharp = (x: Node52, r: number) => (x.pattern === "ZZ" ? 1 : x.pattern ? 0 : r >= 0.5 ? 1 : 0);
  /** Tỷ lệ đo trên LOG giá như hai tác giả (đoạn ngắn thì gần bằng đo thường). Hướng dẫn, chỉ để xếp hạng: trung bình các tiêu chí đo được, co về 0,5 khi ít bằng chứng. */
  function guide(tag: PatternTag, p: Pivot52[], open: boolean, kids: Node52[] | null): number {
    const L = p.slice(1).map((q, m) => amp(p[m], q)), T = p.slice(1).map((q, m) => Math.max(1, q.i - p[m].i));
    const n = open ? L.length - 1 : L.length; // sóng đang chạy chưa có độ dài cuối
    const g: number[] = [];
    if (MOTIVE.has(tag)) {
      const diag = tag !== "IM";
      if (n >= 2) g.push(diag ? within(L[1] / L[0], 0.5, 0.85) : within(L[1] / L[0], 0.382, 0.786));
      if (n >= 3 && !diag) g.push(L[2] >= L[0] ? near(L[2] / L[0], [1, 1.618, 2.618]) : 0.2);
      if (n >= 4) g.push(diag ? within(L[3] / L[2], 0.5, 0.85) : within(L[3] / L[2], 0.236, 0.5));
      if (n >= 4 && !diag) {
        g.push(!kids || sharp(kids[1], L[1] / L[0]) !== sharp(kids[3], L[3] / L[2]) ? 1 : 0.3); // luân phiên (chưa có con: cận trên)
      }
      if (n >= 5) g.push((p[5].price - p[3].price) * (p[1].price - p[0].price) > 0 ? 1 : 0.2);
      if (n >= 5 && !diag) g.push(near(L[4] / L[0], [0.618, 1, 1.618]));
    } else if (TRI.includes(tag)) {
      for (let m = 1; m < n; m++) g.push(tag === "ETR" ? within(L[m] / L[m - 1], 1.05, 1.6) : within(L[m] / L[m - 1], 0.5, 0.9));
    } else {
      if (n >= 2) g.push(tag === "ZZ" || tag === "D3" ? within(L[1] / L[0], 0.382, 0.786) : tag === "FL" ? 0.8 : within(L[1] / L[0], 1.05, 1.382));
      if (n >= 3) g.push(near(L[2] / L[0], tag === "ZZ" || tag === "D3" ? [0.618, 1, 1.618] : tag === "EX-FL" ? [1.618] : [1]));
      if (tag === "RFL") g.push(0); // rất hiếm: phải thắng rõ mới được chọn
    }
    // "Right look" (bài 15): các sóng kề nhau không lệch thời gian hay biên độ quá xa.
    const look: number[] = [];
    for (let m = 1; m < n; m++) look.push(Math.exp(-Math.max(0, Math.abs(Math.log(T[m] / T[m - 1])) - Math.log(4))) * within(amp(p[m], p[m + 1]) / amp(p[m - 1], p[m]), 0.15, 6.5));
    if (look.length) { const v = look.reduce((a, b) => a + b, 0) / look.length; g.push(v, v); }
    return (g.reduce((a, b) => a + b, 0) + 0.5) / (g.length + 1);
  }

  /** Sóng con hợp lệ tốt nhất cho một vị trí; null = sai loại hoặc không giải thích được -> cả sóng cha bị loại. */
  function child(best: Best, allow: PatternTag[], legs: number, bare: () => Node52 | null): Node52 | null {
    let top: Node52 | null = null, seen = false;
    for (const [t, n] of best) { seen = true; if (allow.includes(t) && (!top || n.score > top.score)) top = n; }
    if (top) return top;
    if (seen && legs >= CFG52.condemnLegs) return null;
    return bare();
  }
  const closedChild = (a: Pivot52, b: Pivot52, allow: PatternTag[], d: number) => {
    const i = at.get(a)!, j = at.get(b)!, best = d > 0 ? solve(i, j, d) : new Map() as Best, legs = d > 0 ? reduced(i, j).length - 1 : 1;
    return child(best, allow, legs, () => (clean(a, b) ? leg(a, b, true, legs >= CFG52.condemnLegs ? CFG52.unresolved : CFG52.unknown) : null));
  };
  const openChild = (a: Pivot52, allow: PatternTag[], d: number) => {
    const i = at.get(a)!, best = d > 0 ? solveOpen(i, d) : new Map() as Best;
    return child(best, allow, 1, () => { const e = running(a); return e ? leg(a, e, false, CFG52.unknown) : null; });
  };

  /**
   * Cắt nhánh theo cận trên: chấm hướng dẫn trước, xét từ cao xuống, dừng khi điểm tối đa còn đạt được không vượt lời giải đang có.
   * Không làm mất lời giải tốt nhất vì điểm sóng con luôn ≤ 1. Nhờ vậy phần lớn đoạn con không cần đếm.
   */
  function settle(best: Best, queue: Queue, open: boolean, d: number) {
    queue.sort((x, y) => y.ub - x.ub);
    for (const q of queue) { const old = best.get(q.tag); if (!old || 0.5 * q.ub + 0.5 > old.score) put(best, q.tag, q.p, open, d, q.ub); }
  }
  function put(best: Best, tag: PatternTag, p: Pivot52[], open: boolean, d: number, ub: number) {
    const k = p.length - 1;
    for (const row of GRAMMAR[tag]!) {
      const kids: Node52[] = [], floor = best.get(tag)?.score ?? -1;
      let sum = 0;
      for (let m = 0; m < k; m++) {
        const x = open && m === k - 1 ? openChild(p[m], row[m], d - 1) : closedChild(p[m], p[m + 1], row[m], d - 1);
        if (!x) break;
        kids.push(x); sum += x.score;
        if (0.5 * ub + (0.5 * (sum + k - 1 - m)) / k <= floor) break;
      }
      if (kids.length < k) continue;
      // Luân phiên phụ thuộc CẢ sóng 2 lẫn sóng 4: chọn riêng từng con tốt nhất có thể làm cha kém đi. Thử đổi một trong hai sang loại kia.
      if (official && tag === "IM" && k >= 4 && !(open && k === 4)) {
        const r = [amp(p[1], p[2]) / amp(p[0], p[1]), amp(p[3], p[4]) / amp(p[2], p[3])];
        if (sharp(kids[1], r[0]) === sharp(kids[3], r[1])) {
          let gain = -Infinity, swap: [number, Node52] | null = null;
          for (const [m, q] of [[1, r[0]], [3, r[1]]] as const) if (d > 1) for (const [t, x] of solve(at.get(p[m])!, at.get(p[m + 1])!, d - 1))
            if (row[m].includes(t) && sharp(x, q) !== sharp(kids[m], q) && x.score - kids[m].score > gain) { gain = x.score - kids[m].score; swap = [m, x]; }
          if (swap) { const alt = kids.slice(); alt[swap[0]] = swap[1]; if (0.5 * guide(tag, p, open, alt) + (0.5 * gain) / k > 0.5 * guide(tag, p, open, kids) + 1e-12) kids.splice(0, k, ...alt); }
        }
      }
      // W-X-Y chỉ khác zigzag ở chỗ W là điều chỉnh: phải ĐẾM được W, không suy từ "chưa biết". Flat cũng vậy khi A đã đủ rõ.
      if (tag === "D3" && kids[0].kind === "leg") continue;
      if (tag === "D3" && !open && kids[2].kind === "leg") continue;
      const own = guide(tag, p, open, kids), sub = kids.reduce((a, x) => a + x.score, 0) / k, raw = 0.5 * own + 0.5 * sub, score = official ? Math.round(raw * 1e9) / 1e9 : raw;
      const old = best.get(tag);
      if (old && old.score >= score) continue;
      if (!holds(tag, p, open)) return;
      best.set(tag, { kind: MOTIVE.has(tag) ? "motive" : "corrective", pattern: tag, dir: p[k].price >= p[0].price ? 1 : -1, start: p[0], end: p[k], complete: !open, children: kids, score });
    }
  }
  /** Chọn `need` điểm xen kẽ, chỉ số nến tăng dần, trong các điểm bên trong. */
  function choose(xs: Pivot52[], need: number, first: "H" | "L", visit: (pick: Pivot52[]) => void) {
    const pick: Pivot52[] = [];
    const rec = (from: number, prev: Pivot52 | null, type: "H" | "L") => {
      if (pick.length === need) { visit(pick); return; }
      for (let k = from; k < xs.length; k++) {
        if (xs[k].type !== type || (prev && xs[k].i <= prev.i)) continue;
        pick.push(xs[k]); rec(k + 1, xs[k], type === "H" ? "L" : "H"); pick.pop();
      }
    };
    rec(0, null, first);
  }

  const memo = new Map<number, Best>(), openMemo = new Map<number, Best>();
  function solve(i: number, j: number, d: number): Best {
    const key = (i * 100003 + j) * 8 + d, hit = memo.get(key);
    if (hit) return hit;
    const best: Best = new Map();
    memo.set(key, best);
    const F = reduced(i, j), a = F[0], b = F[F.length - 1];
    if (F.length < 4 || a.type === b.type) return best;
    const inner = F.slice(1, -1), first = b.type, queue: Queue = [];
    const add = (tag: PatternTag, p: Pivot52[]) => { candidates++; if (legal(tag, p, false)) queue.push({ tag, p, ub: guide(tag, p, false, null) }); };
    choose(inner, 2, first, ([x, y]) => { if (x.i > a.i && b.i > y.i) for (const t of THREE) add(t, [a, x, y, b]); });
    choose(inner, 4, first, (q) => { if (q[0].i > a.i && b.i > q[3].i) for (const t of FIVE) add(t, [a, ...q, b]); });
    settle(best, queue, false, d);
    return best;
  }
  function solveOpen(i: number, d: number): Best {
    const key = i * 8 + d, hit = openMemo.get(key);
    if (hit) return hit;
    const best: Best = new Map();
    openMemo.set(key, best);
    if (E - i < 1) return best;
    const F = reduced(i, E, official ? CFG52.maxOpen : CFG52.maxInner), a = F[0], inner = F.slice(1).filter((p) => p.confirmed), first = a.type === "L" ? "H" : "L", queue: Queue = [];
    const add = (tag: PatternTag, p: Pivot52[]) => { candidates++; if (legal(tag, p, true)) queue.push({ tag, p, ub: guide(tag, p, true, null) }); };
    for (const n of [1, 2, 3, 4]) choose(inner, n, first, (q) => {
      if (q[0].i <= a.i) return;
      const e = extreme(q[n - 1]);
      if (!e) return;
      for (const t of n < 3 ? [...FIVE, ...THREE] : FIVE) add(t, [a, ...q, e]);
    });
    settle(best, queue, true, d);
    return best;
  }

  // Gốc: các điểm xoay lớn nhất của toàn chuỗi (bài 16: bậc lớn trước). Ưu tiên nhẹ cho cấu trúc bao được nhiều lịch sử hơn.
  const starts = reducePivots(P, CFG52.maxInner, official).filter((p) => p.confirmed);
  const roots: Node52[] = [];
  for (const a of starts) for (const n of solveOpen(at.get(a)!, depth).values()) {
    if (!ROOTS.has(n.pattern!)) continue;
    const cover = Math.min(1, Math.max(0, Math.log2((lastBar - a.i + 1) / 60) / 6));
    roots.push({ ...n, score: 0.8 * n.score + 0.2 * cover });
    // Điểm hiển thị giữ nguyên; ưu tiên "năm sóng trước" chỉ dùng khi sắp thứ tự.
  }
  const order = (n: Node52) => n.score + (n.pattern === "IM" ? CFG52.fiveFirst : 0);
  roots.sort((a, b) => order(b) - order(a) || a.start.i - b.start.i);
  if (official) {
    // Trả lại giá gốc của nến để mọi nơi hiển thị và kiểm luật trên đúng đơn vị của chuỗi đầu vào.
    const real = (q: Pivot52) => { q.price = q.type === "H" ? raw[q.i].high : raw[q.i].low; }, walk = (n: Node52) => { real(n.start); real(n.end); n.children.forEach(walk); };
    P.forEach(real); roots.forEach(walk);
  }
  return { pivots: P, roots, candidates };
}
