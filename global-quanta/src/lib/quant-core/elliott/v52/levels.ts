// EW-54 — mốc vô hiệu theo TỪNG BẬC của đường đang chạy (docs/elliott-pro-v53/02-Moc-vo-hieu-theo-bac.md). Hàm thuần.
//   Mức của gốc thường rất xa giá (trung vị 39%), nên một mình nó ít giúp theo dõi. Phá mức của bậc nhỏ chỉ làm sai cách đếm của bậc đó;
//   cách đếm lớn chỉ sai khi mức của chính nó bị phá. Mỗi mức suy từ luật cứng, không phải dự báo và không phải mức dừng lỗ.
import { invalidationOf } from "../v4/panelModel";
import { invalidation55, past55 } from "./official";
import { lastTime, positionPath, toWaveNode, type StructNode } from "../v5";

export interface Level52 {
  /** Các bậc cùng dùng mức này, từ nhỏ tới lớn. */
  at: { degree: string; token: string }[];
  price: number; side: "below" | "above"; text: string;
  /** Khoảng cách tới giá đóng cửa cuối, theo % giá đó. */
  gap: number;
  /** Ngày nến đầu tiên phá mức sau điểm cuối của cấu trúc (cùng quy tắc với trạng thái cách đếm); null = chưa. */
  broken: string | null;
  /** Ngày giá từng xuyên mức NGAY TRONG cấu trúc: flat mở rộng, tam giác chạy được phép làm vậy nên cách đếm không sai. */
  passed: string | null;
  /** Mức này có làm sai cả cách đếm lớn không. */
  root: boolean;
}
export interface LevelBar { time: string; high: number; low: number; close: number }

/** Từ bậc nhỏ nhất tới gốc. Hai bậc chung một mức (cùng giá, cùng phía) thì gộp một dòng. */
export function levels52(root: StructNode, bars: readonly LevelBar[], official = false): Level52[] {
  const last = bars[bars.length - 1], path = positionPath(root), after = lastTime(root), out: Level52[] = [];
  if (!last || !(last.close > 0)) return out;
  for (let i = path.length - 1; i >= 0; i--) {
    const node = path[i], lv = official ? invalidation55(node) : invalidationOf(toWaveNode(node)), run = node.children[node.children.length - 1];
    if (!lv || !(lv.price > 0) || !run) continue;
    const at = { degree: node.degree, token: run.token ?? "?" }, same = out.find((x) => x.price === lv.price && x.side === lv.side);
    if (same) { same.at.push(at); same.root ||= i === 0; same.passed ??= cross(bars, run.start.time, after, lv); continue; }
    out.push({ at: [at], price: lv.price, side: lv.side, text: node.pattern === "D3" ? wxy(lv.text) : lv.text, gap: (lv.price / last.close - 1) * 100, broken: cross(bars, after, null, lv), passed: cross(bars, run.start.time, after, lv), root: i === 0 });
  }
  return out;
}
/** Luật dùng chung cho điều chỉnh ba sóng viết theo A-B-C; W-X-Y gọi đúng tên sóng của nó. */
const wxy = (t: string) => t.replace(/sóng ([ABC])(?![\p{L}\d])/gu, (_, k: "A" | "B" | "C") => `sóng ${{ A: "W", B: "X", C: "Y" }[k]}`);
const cross = (bars: readonly LevelBar[], from: string, to: string | null, lv: { price: number; side: "below" | "above"; touch?: true }) =>
  bars.find((b) => b.time > from && (to == null || b.time <= to) && past55(lv.side === "below" ? b.low : b.high, { ...lv, text: "" }))?.time ?? null;
