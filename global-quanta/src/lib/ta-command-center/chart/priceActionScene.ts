// PA3 (16/12/2026, docs/price-action-dock): lớp vẽ "Price Action" trên chart Kỹ thuật — engine pa-book-2 (cùng kết quả với tab Price Action).
// Hàm thuần, toạ độ miền ghim theo NGÀY nến. Chỉ MÔ TẢ (PA-VOL-r1, PA-SMC-r1 KHÔNG ĐẠT), không phải tín hiệu mua.
// - Hộp vùng: vẽ từng đoạn theo biên ĐÃ BIẾT tại mỗi phiên (boundsEvents / stateEvents) — vùng mở rộng về sau không tô ngược lên quá khứ.
// - Nhãn HH / HL / LH / LL tại đỉnh / đáy đã xác nhận.
// - Dấu mẫu nến: chỉ mẫu nằm tại vùng cùng chiều (mua ở hỗ trợ, bán ở kháng cự) hoặc cùng chiều xu hướng tại phiên đó.
// - Setup đang chờ / vừa kích hoạt (như tab): đường kích hoạt, cắt lỗ, mục tiêu; ▲ / ▼ tại phiên kích hoạt. Kích hoạt cũ hơn: chấm nhỏ.
import { PATTERN_VI } from "../../price-action/summary.ts";
import { trendStateAt } from "../../price-action/structure.ts";
import { liveZonesAt, zoneBoundsAt, zoneOverlapsBar, zoneRoleAt, zoneStateAt } from "../../price-action/zones.ts";
import { setupLevelsConsistent, type PaSetupView, type PaView } from "../../price-action/view.ts";
import type { Bar, PAPattern, PAZone, PatternId, PriceActionResult } from "../../price-action/types.ts";
import { GQ_COLORS, LABEL_PRIORITY, rgba, type SceneItem } from "./scene";

/** Số nến gần nhất có dấu mẫu nến / dấu kích hoạt lịch sử (tránh rối chart). */
export const PA_LAYER_MARK_BARS = 120;
/** Số đỉnh / đáy gần nhất được ghi nhãn. */
export const PA_LAYER_SWINGS = 24;
/** Hộp vùng chỉ vẽ trong ngần này nến gần nhất (vùng cũ hơn vẫn vẽ từ mép cửa sổ). */
export const PA_LAYER_ZONE_BARS = 250;
/** Nhãn của renderer neo ở mép TRÁI và bị bỏ khi tràn mép phải: nhãn mức giá bắt đầu gần nến cuối được lùi về trái ngần này nến
 *  (có vạch mờ nối tới đường), để đọc được mà không đổi renderer dùng chung. */
export const PA_LAYER_LABEL_LEAD = 40;
/** Nhãn vùng đặt ở dải riêng [nến cuối − 150, nến cuối − 110] để không chồng lên nhãn setup. */
export const PA_LAYER_ZONE_LABEL_LEAD = [110, 150] as const;
/** Số vùng gần giá nhất có nhãn (mọi vùng vẫn có hộp). */
export const PA_LAYER_ZONE_LABELS = 4;
/** Ngân sách nhãn khi lớp bật (mặc định chart 12 — không đủ cho đỉnh/đáy + vùng + setup). Chỉ áp dụng khi lớp có phần tử. */
export const PA_LAYER_LABEL_BUDGET = 32;

/** Mã ngắn trên chart (tên đầy đủ trong tab Price Action). */
export const PATTERN_SHORT: Record<PatternId, string> = {
  TREND_BAR: "TB", REVERSAL_BAR: "RB", KEY_REVERSAL_BAR: "KR", EXHAUSTION_CANDIDATE: "EX", PIN_BAR: "PIN", TWO_BAR_REVERSAL: "2B",
  THREE_BAR_REVERSAL: "3B", THREE_BAR_PULLBACK: "3P", INSIDE_BAR: "IB", OUTSIDE_BAR: "OB", NR7: "NR7",
};

const SUP = GQ_COLORS.bull, RES = GQ_COLORS.bear, INK = "#e2e8f0";
const fmt = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("vi-VN") : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));

/** Các đoạn [from, to] (chỉ số nến) có biên + vai trò không đổi và vùng đang hiệu lực (active / flipped). to = null: kéo tới mép phải. */
export function zoneSegments(zone: PAZone, asOfIndex: number, fromIndex = 0): { from: number; to: number | null; low: number; high: number; role: PAZone["role"] }[] {
  const start = Math.max(zone.confirmedIndex, fromIndex);
  if (start > asOfIndex) return [];
  const cuts = new Set<number>([start]);
  for (const e of zone.boundsEvents) if (e.index > start && e.index <= asOfIndex) cuts.add(e.index);
  for (const e of zone.stateEvents) if (e.index > start && e.index <= asOfIndex) cuts.add(e.index);
  const idx = [...cuts].sort((a, b) => a - b);
  const out: { from: number; to: number | null; low: number; high: number; role: PAZone["role"] }[] = [];
  for (let k = 0; k < idx.length; k++) {
    const a = idx[k], last = k === idx.length - 1;
    const st = zoneStateAt(zone, a), b = zoneBoundsAt(zone, a);
    if (!b || (st !== "active" && st !== "flipped")) continue;
    const role = zoneRoleAt(zone, a), to = last ? null : idx[k + 1] - 1;
    const prev = out[out.length - 1];
    // Gộp đoạn liền nhau cùng biên + vai trò (chỉ đổi trạng thái active <-> flipped không đổi hình).
    if (prev && prev.to === a - 1 && prev.low === b.low && prev.high === b.high && prev.role === role) { prev.to = to; continue; }
    out.push({ from: a, to, low: b.low, high: b.high, role });
  }
  return out;
}

/** Mẫu nến đáng vẽ: tại vùng cùng chiều, hoặc cùng chiều xu hướng (đã xác nhận) tại phiên mẫu hình. */
export function patternWorthDrawing(p: PAPattern, result: PriceActionResult, bars: readonly Bar[]): boolean {
  const i = p.confirmedIndex, bar = bars[i];
  if (!bar || p.state === "invalidated") return false;
  const dir = p.direction;
  const roles: PAZone["role"][] = dir === "bullish" ? ["support"] : dir === "bearish" ? ["resistance"] : ["support", "resistance"];
  if (roles.some((role) => liveZonesAt(result.zones, i, role).some((z) => zoneOverlapsBar(z, bar)))) return true;
  const trend = trendStateAt(result.swings, i);
  return (dir === "bullish" && trend === "bullish") || (dir === "bearish" && trend === "bearish");
}

/** Nhãn của một mức giá: tại `fromIndex` nếu còn đủ chỗ bên phải, nếu không thì lùi về PA_LAYER_LABEL_LEAD nến trước nến cuối + vạch nối. */
function levelLabel(out: SceneItem[], bars: readonly Bar[], has: (d: string | null | undefined) => d is string, asOf: number, fromIndex: number, price: number, text: string, color: string, priority: number,
  lead: readonly [number, number] = [PA_LAYER_LABEL_LEAD, Infinity]) {
  const k = Math.max(0, Math.min(Math.max(fromIndex, asOf - lead[1]), asOf - lead[0]));
  const at = bars[k]?.date, from = bars[fromIndex]?.date;
  if (!has(at)) return;
  if (k < fromIndex && has(from)) out.push({ kind: "hline", t1: at, t2: from, price, color: rgba(color, 0.25), dash: [1, 4], width: 1 });
  out.push({ kind: "text", t: at, price, dy: -2, label: { text, color, priority } });
}

function setupItems(v: PaSetupView, bars: readonly Bar[], has: (d: string | null | undefined) => d is string, asOf: number, out: SceneItem[]) {
  const s = v.setup, bull = s.direction === "bullish";
  if (!setupLevelsConsistent(s) || !has(s.confirmedDate)) return;
  const pr = LABEL_PRIORITY.user, side = bull ? "Mua" : "Bán", col = bull ? SUP : RES, at = s.confirmedIndex;
  if (s.entryReference != null) {
    out.push({ kind: "hline", t1: s.confirmedDate, t2: null, price: s.entryReference, color: rgba(col, 0.95), width: 1.4, dash: s.state === "forming" ? [5, 3] : undefined });
    levelLabel(out, bars, has, asOf, at, s.entryReference, `${side} ${PATTERN_SHORT[s.patternId]} · kích hoạt ${fmt(s.entryReference)}${s.state === "forming" ? " (chờ)" : ""}`, col, pr);
  }
  if (s.invalidationLevel != null) {
    out.push({ kind: "hline", t1: s.confirmedDate, t2: null, price: s.invalidationLevel, color: rgba(GQ_COLORS.amber, 0.8), width: 1, dash: [2, 3] });
    levelLabel(out, bars, has, asOf, at, s.invalidationLevel, `${side} · cắt lỗ ${fmt(s.invalidationLevel)}`, "#fcd34d", pr - 1);
  }
  const t = s.targetReferences[0];
  if (t) {
    out.push({ kind: "hline", t1: s.confirmedDate, t2: null, price: t.price, color: rgba(INK, 0.6), width: 1, dash: [7, 3] });
    levelLabel(out, bars, has, asOf, at, t.price, `${side} · mục tiêu ${fmt(t.price)}`, INK, pr - 2);
  }
  if (s.state === "triggered" && has(s.stateDate)) {
    const bar = bars[s.stateIndex];
    if (bar) out.push({ kind: "glyph", t: s.stateDate, price: bull ? bar.low : bar.high, dir: bull ? "up" : "down", color: col,
      label: { text: `${bull ? "▲" : "▼"} ${side} ${PATTERN_VI[s.patternId]}`, color: col, priority: pr } });
  }
}

/**
 * @param result kết quả engine trên `bars` (khung D hoặc W của chart).
 * @param bars chuỗi nến đã đưa vào engine (cùng chỉ số với result).
 * @param view buildPaView(result, bars, …) — cùng chọn lọc vùng / setup với tab Price Action.
 * @param chartDates ngày các nến đang vẽ trên chart (bỏ phần tử không có trên chart).
 */
export function priceActionSceneItems(result: PriceActionResult | null, bars: readonly Bar[], view: PaView | null, chartDates: readonly string[]): SceneItem[] {
  const out: SceneItem[] = [];
  if (!result || result.status !== "ready" || !view || !chartDates.length) return out;
  const i = result.trend.asOfIndex;
  if (i < 0) return out;
  const idx = new Set(chartDates);
  const has = (d: string | null | undefined): d is string => !!d && idx.has(d);
  const dateAt = (k: number) => bars[k]?.date;

  // 1) Hộp vùng (các vùng đang hiệu lực mà tab đang liệt kê), biên theo từng phiên.
  const zoneFrom = Math.max(0, i - PA_LAYER_ZONE_BARS + 1);
  view.zones.forEach((zv, rank) => {
    const zone = result.zones.find((z) => z.id === zv.id);
    if (!zone) return;
    const segs = zoneSegments(zone, i, zoneFrom);
    segs.forEach((g, k) => {
      const t1 = dateAt(g.from), t2 = g.to == null ? null : dateAt(g.to);
      if (!has(t1) || (t2 != null && !has(t2))) return;
      const col = g.role === "support" ? SUP : RES, lastSeg = k === segs.length - 1;
      out.push({ kind: "zone", t1, t2: t2 ?? null, top: g.high, bottom: g.low, fill: rgba(col, lastSeg ? 0.1 : 0.05), stroke: rgba(col, lastSeg ? 0.45 : 0.2), dash: lastSeg ? undefined : [2, 3] });
      if (lastSeg && rank < PA_LAYER_ZONE_LABELS) {
        const range = g.low === g.high ? fmt(g.low) : `${fmt(g.low)}–${fmt(g.high)}`;
        // Nhãn neo ở biên trên của đoạn HIỆN TẠI (biên trong tab), trong dải PA_LAYER_ZONE_LABEL_LEAD; đoạn mới hơn dải -> lùi về dải, có vạch nối.
        levelLabel(out, bars, has, i, g.from, g.high, `${g.role === "support" ? "HT" : "KC"}${zv.state === "flipped" ? " đổi vai" : ""} ${range} · ${zv.touches} chạm`, col, LABEL_PRIORITY.obActive - rank,
          PA_LAYER_ZONE_LABEL_LEAD);
      }
    });
  });

  // 2) Nhãn HH / HL / LH / LL.
  const swings = [...result.swings].filter((s) => s.confirmedIndex <= i).sort((a, b) => b.originIndex - a.originIndex).slice(0, PA_LAYER_SWINGS);
  for (const s of swings) {
    if (!has(s.originDate) || s.label === "unclassified") continue;
    const text = s.label === "equal" ? (s.kind === "high" ? "EH" : "EL") : s.label;
    const col = s.label === "HH" || s.label === "HL" ? SUP : s.label === "LH" || s.label === "LL" ? RES : INK;
    out.push({ kind: "text", t: s.originDate, price: s.price, dy: s.kind === "high" ? -10 : 12, label: { text, color: col, priority: LABEL_PRIORITY.bos } });
  }

  // 3) Dấu mẫu nến đáng chú ý (tại vùng / cùng chiều xu hướng), PA_LAYER_MARK_BARS nến gần nhất.
  const markFrom = i - PA_LAYER_MARK_BARS + 1;
  for (const p of result.patterns) {
    if (p.confirmedIndex < markFrom || p.confirmedIndex > i || !has(p.confirmedDate) || !patternWorthDrawing(p, result, bars)) continue;
    const bar = bars[p.confirmedIndex], up = p.direction !== "bearish";
    out.push({ kind: "text", t: p.confirmedDate, price: up ? bar.low : bar.high, dy: up ? 24 : -22,
      label: { text: PATTERN_SHORT[p.id], color: p.direction === "bullish" ? SUP : p.direction === "bearish" ? RES : "#fbbf24", priority: LABEL_PRIORITY.other } });
  }

  // 4) Dấu kích hoạt lịch sử (setup có mức nhất quán) — chấm tròn nhỏ dưới đáy (mua) / trên đỉnh (bán), không kèm đường.
  const shown = new Set([view.buy.pending, view.buy.recent, view.sell.pending, view.sell.recent].filter(Boolean).map((v) => v!.setup.id));
  for (const s of result.setups) {
    if (shown.has(s.id) || s.state !== "triggered" || s.stateIndex < markFrom || s.stateIndex > i || !setupLevelsConsistent(s) || !has(s.stateDate)) continue;
    const bar = bars[s.stateIndex], bull = s.direction === "bullish";
    if (bar) out.push({ kind: "ring", t: s.stateDate, price: bull ? bar.low : bar.high, color: rgba(bull ? SUP : RES, 0.6), r: 3, width: 1.2 });
  }

  // 5) Setup đang chờ / vừa kích hoạt — như hai hộp Setup mua / Setup bán của tab.
  for (const v of [view.buy.recent, view.buy.pending, view.sell.recent, view.sell.pending]) if (v) setupItems(v, bars, has, i, out);
  return out;
}
