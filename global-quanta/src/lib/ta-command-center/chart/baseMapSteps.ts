// Bốn vòng số và một vạch giá hỏng của thang 4 bước (T-258) trên biểu đồ khung Ngày. Hàm thuần, chỉ đọc StepsDoc.
// Vòng một màu xám, không sáng dần: đủ bốn vòng không có nghĩa là "tốt hơn".
import { chainAt, type StepsDoc } from "../../quant-core/base-map/steps";
import type { SceneItem } from "./scene";

export const STEP_MARK = "#C9D1D8", STEP_STOP = "#FB7185";
/** Chuỗi đã kết thúc còn hiện vòng số thêm số phiên này. */
const KEEP_AFTER = 20;
export interface StepSceneOpts { marks: boolean; compact?: boolean; /** Giá hỏng của các lệnh đang giữ; có thì thay vạch của thang. */ own?: readonly { price: number; from: string }[]; round?: (p: number) => number }
export function stepSceneItems(doc: StepsDoc, i: number, o: StepSceneOpts): SceneItem[] {
  const day = doc.days[i], out: SceneItem[] = [], ch = chainAt(doc, i), px = (p: number) => Math.round(p).toLocaleString("vi-VN"), last = doc.dates[i];
  if (!day) return out;
  const live = day.stage > 0, shown = ch && (live || i - ch.end <= KEEP_AFTER) ? ch.at.filter((x) => x <= i) : [];
  if (o.marks) shown.forEach((x, k) => out.push({ kind: "ring", t: doc.dates[x], price: doc.bars[x].high, dy: -14 - (shown[k - 1] === x ? 19 : 0), r: 8, width: 1.5, color: STEP_MARK, num: String(k + 1) }));
  const lines = o.own?.length ? o.own.map((x) => ({ price: x.price, from: x.from < doc.dates[0] ? doc.dates[0] : doc.dates.find((d) => d >= x.from) ?? last, name: "Giá hỏng của bạn" })) : live ? [{ price: (o.round ?? Math.round)(day.stop!), from: doc.dates[day.last], name: "Giá hỏng 4 bước" }] : [];
  const seen = new Set<number>();
  for (const l of lines) {
    if (seen.has(l.price) || seen.size >= 2) continue; // tối đa hai vạch, mức trùng vẽ một lần
    seen.add(l.price);
    if (l.from < last) out.push({ kind: "hline", t1: l.from, t2: last, price: l.price, color: STEP_STOP, dash: [4, 3], width: 1.5 });
    out.push({ kind: "text", t: last, price: l.price, dy: 11, align: "end", label: { text: `${l.name} ${px(l.price)}`, short: `Hỏng ${px(l.price)}`, color: STEP_STOP, priority: 97 } });
  }
  return out;
}
