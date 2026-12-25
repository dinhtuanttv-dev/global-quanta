// Lớp Nền giá và lớp Cấu trúc MTF bật CÙNG LÚC: chart có hai bộ giai đoạn và có thể hai pivot. Phần này chỉ đổi cách VẼ của lớp MTF (không đổi số):
//  • nền màu toàn khung thuộc về Nền giá; giai đoạn của MTF thành vạch mỏng ở đáy khung giá, nên hai màu không chồng lên nhau;
//  • mọi nhãn của MTF có tiền tố "MTF"; tên trùng nhau ở lớp Nền giá có chữ "nền giá" (baseMapScene, tuỳ chọn beside);
//  • hai mức lệch ≤ 0,3% là một mức: chỉ vẽ đường của Nền giá, nhãn ghi "= pivot MTF", "= đáy bảo vệ MTF"…
// Chỉ một lớp bật thì không gọi tới đây, mỗi lớp vẽ y như khi đứng riêng.
import { rgba, type SceneItem } from "./scene";
import type { PriceLevel } from "./structure3Scene";
import { BASE_MAP_LABEL_BUDGET, sameLevel, type BesideMark } from "./baseMapScene";

/** Ngân sách nhãn khi hai lớp cùng bật: phần của Nền giá cộng 12 nhãn mặc định của chart cho MTF. */
export const BOTH_LABEL_BUDGET = BASE_MAP_LABEL_BUDGET + 12;
export const STRIP_PX = 7;
/** Mức bắt đầu trong chừng này nến cuối: nhãn canh phải tại điểm đầu, nếu không chữ tràn mép phải và bị bỏ; chỉ giữ tên và giá cho đỡ che nến. */
const NEAR_END = 45;
const TAG = "MTF · ";

type Mark = { price: number; name: string; from: string };
/** Mức giá MTF đang THẬT SỰ vẽ (theo chế độ và khung): đường ngang và dải kéo tới mép phải. */
function markOf(it: SceneItem): Mark | null {
  if ((it.kind !== "hline" && it.kind !== "zone") || it.t2 !== null || !it.label) return null;
  return { price: it.kind === "hline" ? it.price : (it.top + it.bottom) / 2, name: it.label.text.replace(/\s[\d.,]+.*$/, "").toLowerCase(), from: it.t1 };
}
export const structureMarksOf = (items: readonly SceneItem[]): BesideMark[] => items.flatMap((it) => { const m = markOf(it); return m ? [{ price: m.price, name: m.name }] : []; });

/** `prices`: các mức Nền giá đang vẽ. `stage`: Nền giá đang tô nền màu; tắt lớp con đó thì MTF giữ dải màu của mình. `dates`: nến của chart. */
export function structureBesideBaseMap(items: readonly SceneItem[], base: { prices: readonly number[]; stage: boolean }, dates: readonly { date: string }[]): SceneItem[] {
  const late = dates[Math.max(0, dates.length - NEAR_END)]?.date ?? "";
  return items.flatMap((it): SceneItem[] => {
    const m = markOf(it);
    if (m && base.prices.some((p) => sameLevel(p, m.price))) return [];
    if (!("label" in it) || !it.label) return [it];
    const label = { ...it.label, text: TAG + it.label.text, priority: m?.name === "cắt lỗ" ? 92 : m?.name === "pivot" ? 72 : it.label.priority };
    if (it.kind === "band") return [base.stage ? { ...it, fill: rgba(it.label.color, 0.7), strip: STRIP_PX, label } : { ...it, label }];
    if (m && late && m.from >= late) {
      const above = m.name === "kháng cự" || m.name === "đỉnh hồi" || m.name === "pivot" || m.name.startsWith("mục tiêu");
      return [{ ...it, label: undefined } as SceneItem, { kind: "text", t: m.from, price: it.kind === "zone" ? (above ? it.bottom : it.top) : m.price, dy: above ? 11 : -3, align: "end", label: { ...label, text: TAG + it.label.text.split(" · ")[0], priority: Math.max(label.priority, 65) } }];
    }
    return [{ ...it, label } as SceneItem];
  });
}
export const structureLevelsBesideBaseMap = (levels: readonly PriceLevel[]): PriceLevel[] => levels.map((l) => ({ ...l, title: TAG + l.title }));
