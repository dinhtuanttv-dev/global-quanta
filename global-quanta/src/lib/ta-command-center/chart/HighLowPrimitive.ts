// T-149 (Chart Pro C5b, cờ taChartExtras): nhãn GIÁ CAO / THẤP của vùng đang nhìn — như TradingView ("Cao 1.933,11" ở nến cao nhất,
// "Thấp 1.582,26" ở nến thấp nhất, vạch dẫn ngắn). Tính lại mỗi khung hình theo nến đang thấy (kéo / zoom là đổi ngay), không đụng Scene.
import type { IChartApi, IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesApi, ISeriesPrimitive, SeriesAttachedParameter, SeriesType, Time } from "lightweight-charts-v5";
import type { CanvasRenderingTarget2D } from "fancy-canvas";

export interface HiLoBar { time: Time; high: number; low: number }
export interface HiLoPick { hi: { i: number; x: number; price: number }; lo: { i: number; x: number; price: number } }

/** Nến cao nhất / thấp nhất trong các nến có x ∈ [0, W] (hàm thuần — có test). Bằng nhau: lấy nến gần nhất (bên phải). */
export function pickHiLo(bars: readonly HiLoBar[], xOf: (t: Time) => number | null, W: number, from = 0, to = bars.length - 1): HiLoPick | null {
  let hi: HiLoPick["hi"] | null = null, lo: HiLoPick["lo"] | null = null;
  // T-151: chỉ duyệt khoảng nến đang thấy (chỉ số logic của thang thời gian, nới 1 nến mỗi bên) thay vì cả chuỗi mỗi khung hình.
  for (let i = Math.max(0, Math.floor(from) - 1); i <= Math.min(bars.length - 1, Math.ceil(to) + 1); i++) {
    const x = xOf(bars[i].time);
    if (x === null || x < 0 || x > W) continue;
    if (!hi || bars[i].high >= hi.price) hi = { i, x, price: bars[i].high };
    if (!lo || bars[i].low <= lo.price) lo = { i, x, price: bars[i].low };
  }
  return hi && lo ? { hi, lo } : null;
}

class R implements IPrimitivePaneRenderer {
  constructor(private o: HighLowPrimitive) {}
  draw(target: CanvasRenderingTarget2D) {
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const o = this.o;
      if (!o.chart || !o.series || !o.bars.length) return;
      const ts = o.chart.timeScale();
      const r = ts.getVisibleLogicalRange();
      const pick = pickHiLo(o.bars, (t) => ts.timeToCoordinate(t), mediaSize.width, r?.from ?? 0, r?.to ?? o.bars.length - 1);
      if (!pick) return;
      ctx.save();
      ctx.font = "500 11px 'IBM Plex Mono', monospace";
      ctx.lineWidth = 1;
      for (const [k, p] of [["hi", pick.hi], ["lo", pick.lo]] as const) {
        const y = o.series.priceToCoordinate(p.price);
        if (y === null) continue;
        const text = `${k === "hi" ? "Cao" : "Thấp"} ${o.fmt(p.price)}`;
        const w = ctx.measureText(text).width;
        // Nhãn sang phải nến; sát mép phải thì sang trái.
        const right = p.x + 26 + w < mediaSize.width;
        const x0 = right ? p.x + 4 : p.x - 4, x1 = right ? p.x + 20 : p.x - 20;
        ctx.strokeStyle = "rgba(203,213,225,0.55)";
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
        ctx.fillStyle = "rgba(226,232,240,0.92)";
        ctx.textBaseline = "middle";
        ctx.fillText(text, right ? x1 + 3 : x1 - 3 - w, y);
      }
      ctx.restore();
    });
  }
}
class V implements IPrimitivePaneView {
  private r: R;
  constructor(o: HighLowPrimitive) { this.r = new R(o); }
  zOrder() { return "top" as const; }
  renderer() { return this.r; }
}

export class HighLowPrimitive implements ISeriesPrimitive<Time> {
  chart: IChartApi | null = null;
  series: ISeriesApi<SeriesType> | null = null;
  bars: HiLoBar[] = [];
  fmt: (v: number) => string = (v) => String(v);
  private request: (() => void) | null = null;
  private views = [new V(this)];
  attached(p: SeriesAttachedParameter<Time>) { this.chart = p.chart as IChartApi; this.series = p.series as ISeriesApi<SeriesType>; this.request = p.requestUpdate; }
  detached() { this.chart = null; this.series = null; this.request = null; }
  paneViews() { return this.views; }
  setBars(bars: HiLoBar[], fmt: (v: number) => string) { this.bars = bars; this.fmt = fmt; this.request?.(); }
}
