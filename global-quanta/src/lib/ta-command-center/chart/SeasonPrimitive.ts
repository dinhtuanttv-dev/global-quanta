// T-253 (cờ taSeason) — vẽ pane Mùa vụ: đường trung vị 5 / 10 năm + dải 25–75%, mỗi năm một đoạn (đầu năm về 0, không nối nét rơi thẳng đứng),
// nối tiếp sang các ngày tới bằng nét đứt. Toạ độ x theo chỉ số nến của thư viện nên kéo / zoom là bám nến.
import type { AutoscaleInfo, IChartApi, IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesApi, ISeriesPrimitive, Logical, SeriesAttachedParameter, SeriesType, Time } from "lightweight-charts-v5";
import type { CanvasRenderingTarget2D } from "fancy-canvas";
import type { SeasonPoint } from "../season/seasonPath";

export interface SeasonDrawing {
  /** Vẽ từ dưới lên: đường sau nằm trên. */ lines: { points: readonly SeasonPoint[]; color: string; width: number; label: string; /** Màu dải 25–75%; bỏ trống = không vẽ dải. */ band?: string }[];
  /** Chỉ số nến cuối: sau nó là phần dự kiến (nét đứt). */ last: number;
}

/** Điểm đầu tiên có i ≥ x (points tăng dần theo i). */
export function lowerBound(points: readonly SeasonPoint[], x: number): number {
  let lo = 0, hi = points.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (points[m].i < x) lo = m + 1; else hi = m; }
  return lo;
}
/** Các đoạn liền nhau (cùng năm, nến kề nhau) trong khoảng nến đang thấy. */
export function segments(points: readonly SeasonPoint[], from: number, to: number): SeasonPoint[][] {
  const out: SeasonPoint[][] = [];
  let cur: SeasonPoint[] = [];
  for (let k = Math.max(0, lowerBound(points, from) - 1); k < points.length && points[k].i <= to + 1; k++) {
    const p = points[k], q = cur[cur.length - 1];
    if (q && (q.year !== p.year || p.i !== q.i + 1)) { out.push(cur); cur = []; }
    cur.push(p);
  }
  if (cur.length) out.push(cur);
  return out;
}

class R implements IPrimitivePaneRenderer {
  constructor(private o: SeasonPrimitive) {}
  draw(target: CanvasRenderingTarget2D) {
    const { chart, series, drawing } = this.o;
    if (!chart || !series || !drawing) return;
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const ts = chart.timeScale(), r = ts.getVisibleLogicalRange(), y0 = series.priceToCoordinate(0);
      if (!r) return;
      const x = (i: number) => ts.logicalToCoordinate(i as Logical) ?? 0, y = (v: number) => series.priceToCoordinate(v) ?? 0;
      ctx.save();
      if (y0 != null) { ctx.strokeStyle = "rgba(148,163,184,0.45)"; ctx.setLineDash([2, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(mediaSize.width, y0); ctx.stroke(); }
      for (const l of drawing.lines) if (l.band) {
        ctx.fillStyle = l.band;
        for (const s of segments(l.points, r.from, r.to)) {
          if (s.length < 2) continue;
          ctx.beginPath();
          s.forEach((p, k) => (k ? ctx.lineTo(x(p.i), y(p.hi)) : ctx.moveTo(x(p.i), y(p.hi))));
          for (let k = s.length - 1; k >= 0; k--) ctx.lineTo(x(s[k].i), y(s[k].lo));
          ctx.closePath(); ctx.fill();
        }
      }
      // Vạch đầu mỗi năm: chỗ đường về 0.
      const first = drawing.lines[drawing.lines.length - 1];
      if (first) {
        ctx.font = "500 11px 'IBM Plex Mono', monospace"; ctx.textBaseline = "bottom"; ctx.setLineDash([]);
        for (const s of segments(first.points, r.from, r.to).slice(1)) {
          const px = Math.round(x(s[0].i)) + 0.5;
          ctx.strokeStyle = "rgba(148,163,184,0.22)"; ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, mediaSize.height); ctx.stroke();
          ctx.fillStyle = "rgba(148,163,184,0.8)"; ctx.fillText(String(s[0].year), px + 3, mediaSize.height - 2);
        }
      }
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      for (const l of drawing.lines) {
        ctx.strokeStyle = l.color; ctx.lineWidth = l.width;
        for (const s of segments(l.points, r.from, r.to)) for (const ahead of [false, true]) {
          const part = s.filter((p) => (ahead ? p.i >= drawing.last : p.i <= drawing.last));
          if (part.length < 2) continue;
          ctx.setLineDash(ahead ? [5, 4] : []);
          ctx.beginPath();
          part.forEach((p, k) => (k ? ctx.lineTo(x(p.i), y(p.mid)) : ctx.moveTo(x(p.i), y(p.mid))));
          ctx.stroke();
        }
      }
      ctx.restore();
    });
  }
}
class V implements IPrimitivePaneView {
  private r: R;
  constructor(o: SeasonPrimitive) { this.r = new R(o); }
  zOrder() { return "normal" as const; }
  renderer() { return this.r; }
}

export class SeasonPrimitive implements ISeriesPrimitive<Time> {
  chart: IChartApi | null = null;
  series: ISeriesApi<SeriesType> | null = null;
  drawing: SeasonDrawing | null = null;
  private request: (() => void) | null = null;
  private views = [new V(this)];
  attached(p: SeriesAttachedParameter<Time>) { this.chart = p.chart as IChartApi; this.series = p.series as ISeriesApi<SeriesType>; this.request = p.requestUpdate; }
  detached() { this.chart = null; this.series = null; this.request = null; }
  paneViews() { return this.views; }
  /** Trục pane phải chứa cả dải và phần tương lai đang thấy (series trong suốt chỉ biết các nến thật). */
  autoscaleInfo(from: Logical, to: Logical): AutoscaleInfo | null {
    let lo = 0, hi = 0;
    for (const l of this.drawing?.lines ?? []) for (let k = lowerBound(l.points, from); k < l.points.length && l.points[k].i <= to; k++) {
      const p = l.points[k];
      lo = Math.min(lo, l.band ? p.lo : p.mid); hi = Math.max(hi, l.band ? p.hi : p.mid);
    }
    return lo === 0 && hi === 0 ? null : { priceRange: { minValue: lo, maxValue: hi } };
  }
  set(d: SeasonDrawing | null) { this.drawing = d; this.request?.(); }
}
