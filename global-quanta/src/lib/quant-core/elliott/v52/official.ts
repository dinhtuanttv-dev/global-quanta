// EW-55 — phần luật dùng chung của bản chính thức: bộ đếm, mốc vô hiệu, bảng mốc theo bậc và phép chiếu phải nói CÙNG một điều.
//   Trước đây mỗi nơi một quy ước (sóng B của flat: 1,5 lần khi đang chạy, không trần khi đã xong, 1,382 ở mốc vô hiệu), nên có cách đếm
//   vừa "hợp luật" vừa nằm ngoài chính mốc vô hiệu của nó. Chỉ có tác dụng khi bật `official`.
import { invalidationOf } from "../v4/panelModel";
import { positionPath, toWaveNode, type HardLevel, type StructNode } from "../v5";

/** Sóng B dài tối đa so với A, theo giá thường, cho flat mở rộng và tam giác chạy. Sách coi đây là giới hạn thường gặp; dự án chọn làm trần cứng. */
export const MAX_B_55 = 1.382;
/** Mỗi sóng của tam giác mở rộng không dài quá ngần này lần sóng trước. Quy ước dự án. */
export const MAX_ETR_55 = 1.618;
const TRI = new Set(["TR", "RTR", "ETR"]);

/** Luật dùng chung cho điều chỉnh ba sóng viết theo A-B-C; W-X-Y gọi đúng tên sóng của nó. */
export const wxy = (t: string) => t.replace(/sóng ([ABC])(?![\p{L}\d])/gu, (_, k: "A" | "B" | "C") => `sóng ${{ A: "W", B: "X", C: "Y" }[k]}`);
const clean = (t: string) => t.replace(/\[([A-E])\]/g, "$1");
/** Mốc vô hiệu của một nút. `touch` = chạm đúng mức đã là sai (luật vận động không cho bằng). */
export function invalidation55(n: StructNode): HardLevel | null {
  const w = toWaveNode(n), d = n.children[0]?.dir;
  // Chiều của sóng trong tam giác suy từ thứ tự sóng: E đang chạy có thể tạm kết thúc ngược chiều khi bên trong nó là flat mở rộng.
  const lv = invalidationOf(d && TRI.has(n.pattern ?? "") ? { ...w, children: w.children.map((c, i) => ({ ...c, dir: (i % 2 ? -d : d) as 1 | -1 })) } : w);
  return lv ? { ...lv, text: clean(n.pattern === "D3" ? wxy(lv.text) : lv.text), ...(n.kind === "motive" ? { touch: true as const } : {}) } : null;
}
export const past55 = (v: number, lv: HardLevel) => (lv.side === "below" ? v < lv.price : v > lv.price) || (lv.touch === true && v === lv.price);

/**
 * Bậc nào trên đường đang chạy đã nằm sai phía mốc của chính nó? W-X-Y: sóng Y được phép có nhịp vượt cuối X (Y là flat mở rộng), nên chỉ xét
 * giá đóng cửa cuối; các dạng khác thì mọi nến từ khi sóng đang chạy bắt đầu đều tính, trừ nến đầu (thứ tự trong nến không biết).
 */
export function broken55(root: StructNode, bars: readonly { time: string | number; high: number; low: number; close: number }[]): boolean {
  const last = bars[bars.length - 1];
  return positionPath(root).some((n) => {
    const lv = invalidation55(n), run = n.children[n.children.length - 1];
    if (!lv || !run || run.complete) return false;
    if (n.pattern === "D3") return past55(last.close, lv);
    for (let i = bars.length - 1; i >= 0 && String(bars[i].time).slice(0, 10) > run.start.time; i--) if (past55(lv.side === "below" ? bars[i].low : bars[i].high, lv)) return true;
    return false;
  });
}
/** W-X-Y gọi đúng tên sóng của nó; bộ luật dùng chung cho điều chỉnh ba sóng viết theo A-B-C. */
export const token55 = (pattern: string | null | undefined, token: string) => (pattern === "D3" ? ({ A: "W", B: "X", C: "Y" } as Record<string, string>)[token] ?? token : token);
