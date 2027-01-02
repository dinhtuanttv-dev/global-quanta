// VOL-SMART (T-330): dòng chữ dưới tiêu đề pane KL. Nến cuối: câu kết luận của compute + nhịp cùng giờ; nến đang trỏ khác: số đo của nến.
import type { VsResult } from "./compute";

const num = (v: number, d = 1) => v.toFixed(d).replace(".", ",");
const pct = (v: number) => `${Math.round(v * 100)}%`;

export function volumeStatusLine(r: VsResult, i: number): string | null {
  const b = r.bars[i];
  if (!b) return null;
  const facts: string[] = [];
  if (b.usual && !b.locked) facts.push(`×${num(b.volume / b.usual)} mức thường`);
  if (b.deal > 0 && b.volume > 0) facts.push(`thoả thuận thêm ${pct(b.deal / b.volume)}`);
  if (i !== r.bars.length - 1) {
    if (b.locked) facts.unshift(b.locked === "CEIL" ? "Khoá trần" : "Khoá sàn");
    else if (b.dry) facts.unshift("Cạn");
    return facts.join(" · ") || null;
  }
  if (r.pace && r.pace.date === b.date) facts.push(`tới ${r.pace.asOfTime}: ×${num(r.pace.ratio)} cùng giờ`);
  return [r.status.text, ...facts].join(" · ");
}
