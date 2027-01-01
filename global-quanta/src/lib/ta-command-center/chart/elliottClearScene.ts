// EW-59 — bớt rối lớp "Elliott theo bậc": MỘT đường duy nhất đi qua các đỉnh đáy sóng, nhãn chỉ ở đỉnh của đường đó. Cờ elliottClear.
//   Trước đây mỗi sóng bậc đang đọc có thêm một dây tắt nối thẳng hai đầu, chạy song song với dây của các sóng con: 96% số nến của SAB có từ hai dây.
//   Chỉ trình bày cách đếm đã có, không đếm lại. MÔ TẢ · chưa kiểm định.
import type { V4Model, V4Row, V4Wave } from "../../quant-core/elliott/v4/panelModel";
import { degreeRank, dirInk, TARGET_INK } from "../../quant-core/elliott/waveStyle";
import type { OhlcvBar } from "../types";
import { focusRows, v4ProjItems, type V4Opts } from "./elliottV4Extras";
import { barOf, channelItems, invalidItems, ratioItems, shownDegrees, snapped, waveLabelItems, type StdView } from "./elliottStdScene";
import { rgba, type SceneItem } from "./scene";

/** Sóng dài hơn chừng này nến (của khung đang xem) mà còn sóng con thì đi qua sóng con: dây thẳng dài không bám giá. Chọn trên dữ liệu trước 2020. */
export const LONG_BARS = 60;

/** Các sóng con trực tiếp, chỉ khi chúng nối liền nhau từ đầu tới cuối sóng mẹ và ở bậc nhỏ hơn (bộ đếm dồn các tầng sâu vào bậc nhỏ nhất). */
function kidsOf(all: readonly V4Wave[], w: V4Wave): V4Wave[] {
  if (!w.path) return [];
  const pre = `${w.path}.`, kids = all.filter((x) => x.path?.startsWith(pre) && !x.path.slice(pre.length).includes(".")).sort((a, b) => Number(a.path!.slice(pre.length)) - Number(b.path!.slice(pre.length)));
  const linked = kids.length > 1 && kids.every((x, i) => x.start.time === (i ? kids[i - 1].end.time : w.start.time) && degreeRank(x.degree) > degreeRank(w.degree)) && (!w.complete || kids[kids.length - 1].end.time === w.end.time);
  return linked ? kids : [];
}

/** `leaf` = các chặng của đường, nối tiếp nhau; `seen` = mọi sóng mà đường đã đi qua (gồm sóng mẹ), để ghi nhãn. */
export function clearPath(m: Pick<V4Model, "waves">, bars: readonly OhlcvBar[], k: V4Wave["degree"] | undefined): { leaf: V4Wave[]; seen: V4Wave[] } {
  const all = m.waves ?? [], leaf: V4Wave[] = [], seen: V4Wave[] = [], to = k ? degreeRank(k) + 1 : 0;
  const span = (w: V4Wave) => (barOf(bars, w.end.time) ?? 0) - (barOf(bars, w.start.time) ?? 0);
  const go = (w: V4Wave) => {
    seen.push(w);
    const kids = kidsOf(all, w), hi = Math.max(w.start.price, w.end.price), lo = Math.min(w.start.price, w.end.price), r = degreeRank(w.degree);
    // Mở tiếp khi: còn lớn hơn bậc cần đọc · đang chạy · quá dài · có đỉnh / đáy con vượt ra ngoài hai đầu (dây thẳng sẽ bỏ qua đỉnh đó).
    if (kids.length && (r < to || (!w.complete && r <= to) || span(w) > LONG_BARS || kids.slice(0, -1).some((x) => x.end.price > hi || x.end.price < lo))) kids.forEach(go);
    else leaf.push(w);
  };
  all.filter((w) => w.path && !w.path.includes(".")).sort((a, b) => Number(a.path) - Number(b.path)).forEach(go);
  return { leaf, seen };
}

/** Sóng cùng bậc nằm trong sóng cùng bậc (bộ đếm dồn mọi tầng sâu về Minuette): nhãn trùng kiểu với sóng mẹ nên không ghi. */
export function dropClamped(all: readonly V4Wave[]): V4Wave[] {
  const by = new Map(all.map((w) => [w.path, w]));
  return all.filter((w) => by.get(w.path?.split(".").slice(0, -1).join("."))?.degree !== w.degree);
}

/** `faint`: đang hiện "Cách đếm của tôi" thì đường của máy mờ đi, không tranh với đường người dùng vẽ. */
export function clearLineItems(leaf: readonly V4Wave[], bars: OhlcvBar[], px: number, faint = false): SceneItem[] {
  return leaf.flatMap((w): SceneItem[] => {
    const i = barOf(bars, w.start.time), j = barOf(bars, w.end.time), up = w.end.price >= w.start.price;
    if (i == null || j == null || i === j) return [];
    // Đầu tạm của sóng đang chạy có thể là cực trị ngược chiều sóng: neo vào râu gần giá gốc hơn, không suy từ chiều.
    const raw = w.end.price * px, b = bars[j], near = Math.abs(b.high / raw - 1) <= Math.abs(b.low / raw - 1) ? b.high : b.low;
    return [{ kind: "segment", a: { t: bars[i].date, price: snapped(w.start.price * px, up ? bars[i].low : bars[i].high) }, b: { t: b.date, price: snapped(raw, w.complete ? (up ? b.high : b.low) : near) },
      color: rgba(dirInk(up ? 1 : -1), faint ? 0.3 : 0.6), width: 1.2, ...(w.complete ? {} : { dash: [5, 4] }) }];
  });
}

export function elliottClearItems(m: V4Model, bars: OhlcvBar[], opts: V4Opts | null | undefined, v: StdView): SceneItem[] {
  const deg = shownDegrees(m, bars, opts?.sub === true), k = deg.lines[0], { leaf, seen } = clearPath(m, bars, k);
  const row: V4Row | undefined = m.rows.find((r) => r.current?.degree === k) ?? focusRows(m).pop();
  // Mỗi hàng Tuần / Ngày chỉ giữ mức tỉ lệ gần giá nhất; các mức còn lại đọc trong bảng.
  const close = bars[bars.length - 1].close / v.px, near = { ...m, rows: m.rows.map((r) => ({ ...r, targets: [...r.targets].sort((a, b) => Math.abs(a.price - close) - Math.abs(b.price - close)).slice(0, 1) })) };
  return [...(opts?.noLine ? [] : clearLineItems(leaf, bars, v.px, v.faint)), ...(opts?.channel && row ? channelItems(m, bars, v, [row]) : []), ...invalidItems(m, bars, v.px, true), ...(opts?.fib ? ratioItems(near, bars, v.px, true) : []),
    ...(opts?.proj ? v4ProjItems(m, bars, v.px).filter((x) => x.kind === "future").slice(0, 1).map((x) => (x.kind === "future" ? { ...x, color: TARGET_INK, ...(x.label ? { label: { ...x.label, color: TARGET_INK } } : {}) } : x)) : []),
    ...waveLabelItems({ waves: opts?.sub ? dropClamped(m.waves ?? []) : seen }, bars, deg.labels.concat(opts?.sub ? [] : seen.map((w) => w.degree)), v.px)];
}
