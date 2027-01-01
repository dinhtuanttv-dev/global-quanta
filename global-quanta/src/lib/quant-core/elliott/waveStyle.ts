// EW-56 — MỘT quy chuẩn ký hiệu và màu cho mọi lớp Elliott (docs/elliott-pro-official/EW-56.md).
//   Ba thứ tách riêng: BẬC = chữ số + kiểu bao + màu chữ + cỡ chữ; CHIỀU = màu đường nối và kênh; TRẠNG THÁI = nét liền (đã xong) / đứt (đang chạy).
//   Ký hiệu theo Frost & Prechter: La Mã đi với chữ thường, Ả Rập đi với chữ hoa; bậc Primary và Minute có vòng tròn.
import type { Degree, Token } from "./eval/gold";

export const DEGREE_ORDER: readonly Degree[] = ["supercycle", "cycle", "primary", "intermediate", "minor", "minute", "minuette"];
export const degreeRank = (d: Degree) => DEGREE_ORDER.indexOf(d);
export type WaveFrame = "circle" | "paren" | null;
export interface WaveMark { text: string; frame: WaveFrame }

const ROMAN = ["0", "I", "II", "III", "IV", "V"];
/** Ký hiệu của một sóng ở một bậc. Vòng tròn do lớp vẽ tự vẽ: ký tự khoanh sẵn (①) quá nhỏ để đọc và không có bản cho ii, iii, iv. */
export function waveMark(degree: Degree, token: Token): WaveMark {
  const n = /^[0-5]$/.test(token) ? Number(token) : null, k = degreeRank(degree);
  const roman = k < 2 || k > 4; // Supercycle, Cycle · Minute, Minuette
  const text = n == null ? (roman ? token.toLowerCase() : token) : !roman ? String(n) : k < 2 ? ROMAN[n] : ROMAN[n].toLowerCase();
  return { text, frame: degree === "primary" || degree === "minute" ? "circle" : degree === "supercycle" || degree === "intermediate" || degree === "minuette" ? "paren" : null };
}
/** Bản chữ, dùng trong câu: vòng tròn viết thành hai ngoặc ((3)) như Elliottwave Forecast. */
export function waveText(degree: Degree, token: Token): string {
  const m = waveMark(degree, token);
  return m.frame === "circle" ? `((${m.text}))` : m.frame === "paren" ? `(${m.text})` : m.text;
}

/** Màu chữ theo bậc: ba màu luân phiên nên hai bậc kề nhau không trùng; tương phản ≥ 6,9 trên nền biểu đồ. */
const INK = { blue: "#79a8ff", white: "#f2f5f7", gray: "#9aa5ae" } as const;
export const DEGREE_INK: Record<Degree, string> = { supercycle: INK.blue, cycle: INK.white, primary: INK.blue, intermediate: INK.white, minor: INK.gray, minute: INK.blue, minuette: INK.gray };
export const DEGREE_SIZE: Record<Degree, number> = { supercycle: 13, cycle: 13, primary: 12, intermediate: 12, minor: 11, minute: 10, minuette: 10 };
/** Màu theo chiều: sóng tăng / giảm, kênh dốc lên / xuống. Luôn đi kèm chữ hoặc mũi tên vì người mù màu lục khó tách hai màu này. */
export const DIR_INK = { up: "#34d399", down: "#fb7185", flat: "#9aa5ae" } as const;
export const dirInk = (d: number) => (d > 0 ? DIR_INK.up : d < 0 ? DIR_INK.down : DIR_INK.flat);
export const INVALID_INK = "#fb7185", TARGET_INK = "#9aa5ae";
