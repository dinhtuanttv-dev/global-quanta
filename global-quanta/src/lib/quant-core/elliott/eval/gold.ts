// Elliott Pro v4 · EW0 (03/12/2026): kiểu dữ liệu bộ nhãn chuẩn + chuẩn hoá ký hiệu sóng (docs/elliott-pro-v4/02 §2).
//   Nhãn chuẩn ghi theo BẬC TUYỆT ĐỐI (cycle / primary / intermediate / minor …) và "token" vị trí (1–5, A–E, W–Y; 0 = gốc).
//   Ký hiệu hiển thị (I, ①, (1), 1, i …) suy ra từ bậc — không lưu trong tệp nhãn.

export const DEGREES = ["supercycle", "cycle", "primary", "intermediate", "minor", "minute", "minuette"] as const;
export type Degree = (typeof DEGREES)[number];
export type Token = "0" | "1" | "2" | "3" | "4" | "5" | "A" | "B" | "C" | "D" | "E" | "W" | "X" | "Y";
export type Confidence = "high" | "medium" | "low";

export interface GoldLabel { degree: Degree; label: Token; confidence?: Confidence }
export interface GoldPivot { date: string; price: number; type: "H" | "L"; labels: GoldLabel[]; note?: string }
export interface GoldAlternate { date: string; degree: Degree; label: Token; note?: string }
export interface GoldFrame {
  tf: "D" | "W";
  /** Ngày bắt đầu phạm vi gán nhãn. */
  from: string;
  /** Trong mẫu tới hết ngày này (tinh chỉnh chỉ được dùng phần này); sau đó là ngoài mẫu. */
  inSampleUntil: string;
  pivots: GoldPivot[];
  /** Sóng đang chạy sau pivot cuối, theo bậc. */
  inProgress: GoldLabel[];
  alternates: GoldAlternate[];
  /** Bậc dùng để chấm khung này (chốt cùng nhãn). Không có -> 2 bậc lớn nhất có ≥ 4 pivot. */
  scoreDegrees?: Degree[];
}
export interface GoldSet {
  version: string;
  symbol: string;
  status: "draft" | "approved";
  approvedBy: string | null;
  approvedAt: string | null;
  /** SHA-256 của khối frames lúc duyệt (khoá — engine không được nhìn nhãn khi chạy). */
  sha256: string | null;
  rubric: string;
  frames: { W: GoldFrame; D: GoldFrame };
}

export const degreeRank = (d: Degree) => DEGREES.indexOf(d);

const ROMAN: Record<string, Token> = { i: "1", ii: "2", iii: "3", iv: "4", v: "5" };

/** "iii" / "(3)" / "[3]" / "{3}" / "3" -> "3"; "a" / "(A)" / "C" -> "A"/"C"; "w" / "(W)" -> "W". Khác -> null. */
export function normalizeToken(raw: string | null | undefined): Token | null {
  const s = String(raw ?? "").replace(/[()[\]{}\s]/g, "");
  if (!s) return null;
  const lower = s.toLowerCase();
  if (ROMAN[lower]) return ROMAN[lower];
  if (/^[0-5]$/.test(s)) return s as Token;
  if (/^[a-e]$/i.test(s)) return s.toUpperCase() as Token;
  if (/^[wxy]$/i.test(s)) return s.toUpperCase() as Token;
  return null;
}

const CIRCLED_NUM = ["⓪", "①", "②", "③", "④", "⑤"];
const CIRCLED_LET: Record<string, string> = { A: "Ⓐ", B: "Ⓑ", C: "Ⓒ", D: "Ⓓ", E: "Ⓔ", W: "Ⓦ", X: "Ⓧ", Y: "Ⓨ" };
const ROMAN_UP = ["0", "I", "II", "III", "IV", "V"];

/** Ký hiệu hiển thị theo bậc (quy ước Frost & Prechter, rút gọn). */
export function degreeNotation(degree: Degree, token: Token): string {
  const num = /^[0-5]$/.test(token) ? Number(token) : null;
  switch (degree) {
    case "supercycle": return num != null ? `(${ROMAN_UP[num]})` : `(${token.toLowerCase()})`;
    case "cycle": return num != null ? ROMAN_UP[num] : token.toLowerCase();
    case "primary": return num != null ? CIRCLED_NUM[num] : CIRCLED_LET[token] ?? token;
    case "intermediate": return `(${token})`;
    case "minor": return token;
    case "minute": return num != null ? ["0", "i", "ii", "iii", "iv", "v"][num] : token.toLowerCase();
    default: return `(${num != null ? ["0", "i", "ii", "iii", "iv", "v"][num] : token.toLowerCase()})`;
  }
}

const NEXT: Partial<Record<Token, Token>> = { "0": "1", "1": "2", "2": "3", "3": "4", "4": "5", A: "B", B: "C", C: "D", D: "E", W: "X", X: "Y" };
const ENDS = new Set<Token>(["5", "C", "E", "Y"]);
const STARTS = new Set<Token>(["1", "A", "W"]);
/** Đổi nhãn "tự nhiên" (tiến sang sóng kế tiếp, hoặc hết cấu trúc -> cấu trúc mới). Ngược lại = cách đếm bị "lật". */
export function naturalStep(a: Token | null, b: Token | null): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a == null; // mới có nhãn: tự nhiên; mất nhãn: lật
  if (NEXT[a] === b) return true;
  // C của tam giác / flat có thể kết thúc cấu trúc 3 sóng; E kết thúc tam giác.
  return (ENDS.has(a) || a === "C") && STARTS.has(b);
}

/** Pivot (theo thứ tự thời gian) mang nhãn ở đúng bậc g. */
export const pivotsAtDegree = (f: GoldFrame, g: Degree) => f.pivots.filter((p) => p.labels.some((l) => l.degree === g));
export const labelAt = (p: GoldPivot, g: Degree) => p.labels.find((l) => l.degree === g) ?? null;

/** Bậc có mặt trong khung, từ lớn tới nhỏ. */
export function frameDegrees(f: GoldFrame): Degree[] {
  const s = new Set<Degree>();
  for (const p of f.pivots) for (const l of p.labels) s.add(l.degree);
  return DEGREES.filter((d) => s.has(d));
}

/**
 * Kiểm luật cứng của nhãn chuẩn (bản nháp phải sạch trước khi trình duyệt). Với mỗi chuỗi 1-2-3-4-5 ở bậc g, gốc = pivot gần nhất
 * TRƯỚC sóng 1 mang nhãn ở bậc g hoặc lớn hơn. Luật: sóng 2 không vượt gốc · sóng 3 không ngắn nhất · sóng 4 không chồng sóng 1
 * (xung lực) · đỉnh / đáy xen kẽ đúng chiều. Trả về danh sách vi phạm (rỗng = sạch).
 */
export function goldRuleViolations(f: GoldFrame): string[] {
  const out: string[] = [];
  for (const g of frameDegrees(f)) {
    const seq = pivotsAtDegree(f, g);
    for (let k = 0; k < seq.length; k++) {
      if (labelAt(seq[k], g)?.label !== "1") continue;
      const run = seq.slice(k, k + 5);
      if (run.length < 5 || run.map((p) => labelAt(p, g)!.label).join("") !== "12345") continue;
      const before = f.pivots.filter((p) => p.date < run[0].date && p.labels.some((l) => degreeRank(l.degree) <= degreeRank(g)));
      const origin = before[before.length - 1];
      if (!origin) continue;
      const P = [origin, ...run].map((p) => p.price);
      const d = Math.sign(P[1] - P[0]);
      const tag = `${g} ${run[0].date}→${run[4].date}`;
      if (!run.every((p, i) => p.type === ((i % 2 === 0) === d > 0 ? "H" : "L"))) out.push(`${tag}: đỉnh / đáy không xen kẽ đúng chiều`);
      if (d * (P[2] - P[0]) <= 0) out.push(`${tag}: sóng 2 vượt gốc sóng 1`);
      const L = [1, 3, 5].map((i) => Math.abs(P[i] - P[i - 1]));
      if (L[1] < L[0] && L[1] < L[2]) out.push(`${tag}: sóng 3 ngắn nhất`);
      if (d * (P[4] - P[1]) <= 0) out.push(`${tag}: sóng 4 chồng vùng giá sóng 1`);
      if (d * (P[3] - P[1]) <= 0) out.push(`${tag}: sóng 3 không vượt đỉnh sóng 1`);
    }
  }
  return out;
}
