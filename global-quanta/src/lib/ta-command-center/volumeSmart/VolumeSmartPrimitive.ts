// VOL-SMART (T-330): lớp vẽ "Khối lượng thông minh" — CHỈ trong khung khối lượng (gắn vào histogram KL), không vẽ lên chart giá.
// Cột xanh / đỏ theo chiều nến (nhạt) do histogram vẽ; lớp này thêm: đường mức thường, phần vượt mức thường (đậm, cùng màu), thoả thuận (khung rỗng), khoá trần / sàn (chấm trắng),
// mực triều (vạch mảnh), hộp "chưa ngã ngũ" / "đi mà nhẹ", mức tương đương lần đầu khi thử lại đỉnh / đáy, nhịp cùng giờ.
// Mọi thứ là MÔ TẢ, chưa kiểm định: không chữ mua / bán.
import type { IChartApi, IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesApi, ISeriesPrimitive, SeriesAttachedParameter, SeriesType, Time } from "lightweight-charts-v5";
import type { CanvasRenderingTarget2D } from "fancy-canvas";
import { CANDLE_DOWN, CANDLE_UP } from "../chart/indicatorStyle";
import type { VsBar, VsBox, VsResult } from "./compute";

export const VS_COLORS = { up: CANDLE_UP, down: CANDLE_DOWN, usual: "rgba(147,197,253,0.9)", dim: "#94a3b8", text: "#e5e7eb" } as const;
/** Chỗ chừa phía trên cột (px) cho tiêu đề pane và dòng trạng thái. */
const HEADROOM = 52;
const FONT = "500 10px 'IBM Plex Mono', monospace";

/** Khối lượng hôm thử lại cần có để đột biến bằng lần đầu; null = không có. */
export function retestLevel(r: VsResult): number | null {
  const t = r.retest;
  if (!t) return null;
  const usual = r.bars[t.at]?.usual, au = r.bars[t.anchor]?.usual;
  return usual && au ? (r.bars[t.anchor].volume / au) * usual : null;
}

/** Hộp được ghi chữ: hộp còn mở gần nhất, không có thì hộp cuối. */
export function labelledBox(boxes: VsBox[]): VsBox | undefined {
  return boxes.filter((b) => b.state === "OPEN").sort((a, b) => b.to - a.to)[0] ?? boxes[boxes.length - 1];
}

/** Đỉnh cần cho thang đo: cột + phần thoả thuận + mực triều + mức thường cả ngày của nến đang chạy. */
export function vsPeak(r: VsResult, from: number, to: number): number {
  let max = 0;
  for (let i = Math.max(0, Math.floor(from)); i <= Math.min(r.bars.length - 1, Math.ceil(to)); i++) {
    const b = r.bars[i];
    max = Math.max(max, b.volume + b.deal, b.tide ?? 0);
  }
  if (r.pace?.expectedDay && to >= r.bars.length - 1) max = Math.max(max, r.pace.expectedDay);
  const level = retestLevel(r);
  if (level && r.retest!.at >= from && r.retest!.at <= to) max = Math.max(max, level);
  return max;
}

export function boxLabel(b: VsBox): string {
  if (b.kind === "THIN") return "đi mà nhẹ";
  if (b.state === "OPEN") return "chưa ngã ngũ";
  return b.state === "UP" ? "đã ra phía trên" : b.state === "DOWN" ? "đã ra phía dưới" : "hết hạn";
}

class R implements IPrimitivePaneRenderer {
  private width = 0;
  constructor(private o: VolumeSmartPrimitive) {}
  draw(target: CanvasRenderingTarget2D) {
    const { chart, series, result, times } = this.o;
    if (!chart || !series || !result || !result.bars.length) return;
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const ts = chart.timeScale(), W = mediaSize.width, H = mediaSize.height;
      const spacing = ts.options().barSpacing;
      const w = Math.max(1, Math.floor(spacing * 0.7));
      const y = (v: number) => series.priceToCoordinate(v);
      const y0 = y(0) ?? H;
      const xs: (number | null)[] = [];
      const xOf = (i: number) => {
        if (xs[i] === undefined) xs[i] = times[i] === undefined ? null : ts.timeToCoordinate(times[i]);
        return xs[i];
      };
      const range = ts.getVisibleLogicalRange();
      const from = Math.max(0, Math.floor(range?.from ?? 0) - 1), to = Math.min(result.bars.length - 1, Math.ceil(range?.to ?? result.bars.length) + 1);
      ctx.save();
      ctx.lineWidth = 1;
      ctx.font = FONT;
      this.usualLine(ctx, from, to, xOf, y);
      for (let i = from; i <= to; i++) {
        const x = xOf(i);
        if (x === null || x < -w || x > W + w) continue;
        this.column(ctx, result.bars[i], x - w / 2, w, y, y0);
      }
      const named = labelledBox(result.boxes);
      this.width = W;
      for (const box of result.boxes) this.box(ctx, box, box === named, from, to, xOf, y, y0, w);
      this.retest(ctx, xOf, y, y0, w);
      this.pace(ctx, xOf, y, y0, w);
      ctx.restore();
    });
  }

  /** Đường mức thường (trung vị 60 nến trước) — như đường trung bình khối lượng quen thuộc. */
  private usualLine(ctx: CanvasRenderingContext2D, from: number, to: number, xOf: (i: number) => number | null, y: (v: number) => number | null) {
    const bars = this.o.result!.bars;
    ctx.strokeStyle = VS_COLORS.usual;
    ctx.beginPath();
    let on = false;
    for (let i = from; i <= to; i++) {
      const u = bars[i].usual, x = xOf(i), v = u === null ? null : y(u);
      if (x === null || v === null) { on = false; continue; }
      if (on) ctx.lineTo(x, v); else ctx.moveTo(x, v);
      on = true;
    }
    ctx.stroke();
  }

  private column(ctx: CanvasRenderingContext2D, b: VsBar, left: number, w: number, y: (v: number) => number | null, y0: number) {
    const top = y(b.volume);
    if (top === null) return;
    // HIGH: đậm phần vượt mức thường. EXTREME: đậm cả cột. Màu vẫn theo chiều nến.
    if (b.level !== "NONE" && b.usual !== null) {
      const u = b.level === "EXTREME" ? y0 : y(b.usual);
      if (u !== null && u > top) { ctx.fillStyle = b.up ? VS_COLORS.up : VS_COLORS.down; ctx.fillRect(left, top, w, u - top); }
    }
    let head = top;
    if (b.deal > 0) {
      const d = y(b.volume + b.deal);
      if (d !== null && top - d >= 1) { ctx.strokeStyle = VS_COLORS.dim; ctx.strokeRect(left + 0.5, d + 0.5, Math.max(1, w - 1), top - d); head = d; }
    }
    if (b.locked) { ctx.fillStyle = VS_COLORS.text; ctx.beginPath(); ctx.arc(left + w / 2, Math.max(3, head - 4), Math.min(2.5, Math.max(1.5, w / 3)), 0, Math.PI * 2); ctx.fill(); }
    // Mực triều chỉ vẽ khi đã phóng to: cột hẹp thì các vạch thành nhiễu.
    if (b.tide !== null && w >= 5 && y0 > 0) {
      const t = y(b.tide);
      if (t !== null) { ctx.fillStyle = "rgba(226,232,240,0.75)"; ctx.fillRect(left, Math.round(t), w, 1); }
    }
  }

  private box(ctx: CanvasRenderingContext2D, box: VsBox, latest: boolean, from: number, to: number, xOf: (i: number) => number | null, y: (v: number) => number | null, y0: number, w: number) {
    if (box.to < from || box.from > to || !this.o.result) return;
    const a = xOf(box.from), b = xOf(box.to);
    if (a === null || b === null) return;
    let peak = 0;
    for (let i = box.from; i <= box.to; i++) peak = Math.max(peak, this.o.result.bars[i].volume + this.o.result.bars[i].deal);
    const top = y(peak);
    if (top === null) return;
    const live = box.state === "OPEN";
    // Hộp đã đóng chỉ còn một móc mảnh trên đầu cột; chữ chỉ ghi khi còn mở hoặc vừa đóng trong 10 nến.
    const recent = live || (box.endedAt ?? 0) >= this.o.result.bars.length - 10;
    const left = a - w / 2 - 2, width = b - a + w + 4, head = Math.max(1, top - 5);
    ctx.setLineDash(box.kind === "THIN" ? [3, 3] : []);
    ctx.strokeStyle = live ? VS_COLORS.text : "rgba(148,163,184,0.45)";
    if (live) ctx.strokeRect(left, head, width, y0 - head);
    else { ctx.beginPath(); ctx.moveTo(left, head + 4); ctx.lineTo(left, head); ctx.lineTo(left + width, head); ctx.lineTo(left + width, head + 4); ctx.stroke(); }
    ctx.setLineDash([]);
    if (latest && recent) this.label(ctx, boxLabel(box), left, head - 2, live);
  }

  private retest(ctx: CanvasRenderingContext2D, xOf: (i: number) => number | null, y: (v: number) => number | null, y0: number, w: number) {
    const r = this.o.result!, t = r.retest;
    if (!t) return;
    const x = xOf(t.at), ax = xOf(t.anchor), value = retestLevel(r);
    if (x === null || value === null) return;
    const level = y(value);
    if (level === null) return;
    ctx.strokeStyle = VS_COLORS.text;
    ctx.setLineDash([2, 2]);
    ctx.strokeRect(x - w / 2 - 1, level, w + 2, y0 - level);
    ctx.setLineDash([]);
    if (ax !== null) { ctx.fillStyle = VS_COLORS.text; ctx.fillRect(ax - w / 2, y0 - 2, w, 2); }
    this.label(ctx, `${Math.round(t.ratio * 100)}%`, x - w, level - 2, true);
  }

  private pace(ctx: CanvasRenderingContext2D, xOf: (i: number) => number | null, y: (v: number) => number | null, y0: number, w: number) {
    const r = this.o.result!, p = r.pace, i = r.bars.length - 1;
    if (!p || r.bars[i]?.date !== p.date) return;
    const x = xOf(i);
    if (x === null) return;
    const day = p.expectedDay ? y(p.expectedDay) : null, now = y(p.median);
    ctx.strokeStyle = VS_COLORS.text;
    if (day !== null) { ctx.setLineDash([3, 2]); ctx.strokeRect(x - w / 2 - 1, day, w + 2, y0 - day); ctx.setLineDash([]); }
    if (now !== null) { ctx.fillStyle = VS_COLORS.text; ctx.fillRect(x - w / 2 - 3, Math.round(now), w + 6, 2); }
  }

  /** Chữ nhỏ có nền, không tràn mép trái / trên. */
  private label(ctx: CanvasRenderingContext2D, text: string, x: number, bottom: number, strong: boolean) {
    const tw = ctx.measureText(text).width, left = Math.max(2, Math.min(x, this.width - tw - 4)), base = Math.max(11, bottom);
    ctx.fillStyle = "rgba(10,14,23,0.8)";
    ctx.fillRect(left - 2, base - 11, tw + 4, 12);
    ctx.fillStyle = strong ? VS_COLORS.text : VS_COLORS.dim;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(text, left, base - 1);
  }
}

class V implements IPrimitivePaneView {
  private r: R;
  constructor(o: VolumeSmartPrimitive) { this.r = new R(o); }
  zOrder() { return "top" as const; }
  renderer() { return this.r; }
}

export class VolumeSmartPrimitive implements ISeriesPrimitive<Time> {
  chart: IChartApi | null = null;
  series: ISeriesApi<SeriesType> | null = null;
  result: VsResult | null = null;
  /** Mốc thời gian của chart theo đúng thứ tự result.bars. */
  times: Time[] = [];
  private request: (() => void) | null = null;
  private views = [new V(this)];
  attached(p: SeriesAttachedParameter<Time>) { this.chart = p.chart as IChartApi; this.series = p.series as ISeriesApi<SeriesType>; this.request = p.requestUpdate; }
  detached() { this.chart = null; this.series = null; this.request = null; }
  paneViews() { return this.views; }
  set(result: VsResult | null, times: Time[]) { this.result = result; this.times = times; this.request?.(); }
  /** Giữ chỗ trên thang cho phần vẽ cao hơn cột (thoả thuận, mực triều, mức cả ngày) và cho nhãn hộp. */
  autoscaleInfo(from: number, to: number) {
    if (!this.result?.bars.length) return null;
    const max = vsPeak(this.result, from, to);
    if (!(max > 0)) return null;
    // Chừa chỗ theo CHIỀU CAO THẬT của pane (người dùng có thể kéo pane rất thấp), tối đa 45% chiều cao.
    const h = this.series?.getPane?.().getHeight() ?? 0;
    const head = h > 0 ? Math.min(HEADROOM, h * 0.45) : 0;
    return { priceRange: { minValue: 0, maxValue: max * (head ? h / (h - head) : 1.4) } };
  }
}
