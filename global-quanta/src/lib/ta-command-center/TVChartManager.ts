// TVChartManager — TradingView Lightweight Charts v5 (gói `lightweight-charts-v5`; tab Elite 10 vẫn dùng v4).
// P3 (TA_VNINDEX_UPGRADE_SPEC §2.1.1): pane giá (+ pane khối lượng / RSI14 chỉ khi người dùng bật), lớp phủ canvas
// OverlayPrimitive trong vùng giá, marker qua plugin createSeriesMarkers, màu Bullish #00F5A0 / Bearish #FF0055.
// GHIM VÀO NẾN: mọi chỉ báo là series / marker / primitive của thư viện -> kéo chuột, cuộn, zoom, bàn phím đều di chuyển
// cùng nến (không có lớp DOM/SVG nào tự tính pixel ngoài thư viện).
import { HighLowPrimitive } from "./chart/HighLowPrimitive";
import { fitOf, lanePrimitives, type LaneScene } from "./timeEvents/lanes";
import { isStudyId, type StudyId } from "./chart/studies";
import {
  createChart, createSeriesMarkers, AreaSeries, BarSeries, BaselineSeries, CandlestickSeries, CrosshairMode, HistogramSeries, LastPriceAnimationMode, LineSeries, LineStyle, PriceScaleMode, type TickMarkType,
  type IChartApi, type IPriceLine, type LineWidth, type ISeriesApi, type ISeriesMarkersPluginApi, type MouseEventParams, type SeriesMarker, type Time,
} from "lightweight-charts-v5";
import type { OhlcvBar } from "./types";
import { DrawLayer } from "./draw2/DrawLayer";
import type { DrawScene } from "./draw2/scene";
import { OverlayPrimitive } from "./chart/OverlayPrimitive";
import { chartTime } from "./chart/time";
import { GQ_COLORS, rgba, type LabelBlock, type Scene } from "./chart/scene";
import { PRICE_FMT, VOLUME_FMT, priceDigitsFor, viCrosshairTime, viPrice, viTickMark } from "./chart/viFormat";
import { VolumeSmartPrimitive } from "./volumeSmart/VolumeSmartPrimitive";
import type { VsResult } from "./volumeSmart/compute";
import { CANDLE_DOWN, CANDLE_UP, TV_STYLE, macdHistColor, volumeColor, volumeColorSmart } from "./chart/indicatorStyle";
import { heikinAshi } from "./chart/heikinAshi";
import type { PlotStyles } from "./chart/plotStyles";

/** TA-T3: kiểu biểu đồ như TradingView. "candle" = mặc định (giữ nguyên hành vi cũ). */
export type ChartType = "candle" | "hollow" | "heikin" | "bar" | "line" | "area" | "baseline";
/** TA-T3: chế độ thang giá của pane giá. */
export type ScaleMode = "normal" | "log" | "percent" | "indexed";
const CLEAR = "rgba(0,0,0,0)";
const LINE_BLUE = "#2962FF"; // màu đường / vùng mặc định TradingView
/** T-011 P3 — chuẩn "kính tối" (tab Kỹ thuật): đường trắng phát sáng, nút crosshair tâm tối viền trắng, lưới / crosshair trắng mờ.
 *  NẾN KHÔNG ĐỔI (hàng rào 1: tăng xanh lá / giảm đỏ); baseline giữ xanh / đỏ vì là màu có nghĩa. */
export const GLASS = {
  line: "#f5f8fa",
  /** Quầng sáng: 2 đường rộng mờ vẽ DƯỚI đường chính (thay ctx.shadowBlur — không tụt khung hình khi kéo). */
  halos: [{ width: 8, color: "rgba(255,255,255,0.06)" }, { width: 4, color: "rgba(255,255,255,0.14)" }] as const,
  areaTop: "rgba(255,255,255,0.10)",
  areaBottom: "rgba(255,255,255,0)",
  grid: "rgba(255,255,255,0.04)",
  border: "rgba(255,255,255,0.10)",
  crosshair: "rgba(255,255,255,0.38)",
  label: "#1a2228",
  node: { radius: 4, border: "#ffffff", fill: "#10161b", width: 2 },
} as const;

/** Ngày hoặc ISO (intraday) -> thời gian trục — dùng chung với lớp phủ (chart/time.ts). */
export const toTime = chartTime;

const DEFAULT_VISIBLE_BARS = 250;
/** Pha A (03/12/2026): khoảng trống tối thiểu bên phải nến cuối (nến) — trước 6; "Vừa khung" (fitContent) cũng chừa đúng số này. */
export const MIN_RIGHT_OFFSET = 15;

export interface ChartMarkerInput {
  time: string;
  position: "aboveBar" | "belowBar";
  color: string;
  shape: "arrowUp" | "arrowDown" | "circle" | "square";
  text: string;
}

export interface TVChartManagerOptions { timeVisible?: boolean; /** "glass": chuẩn kính tối của tab Kỹ thuật (T-011 P3). */ theme?: "glass" }

/** Pane đang có trên biểu đồ (SC2: tiêu đề + nút đóng + nhớ tỷ lệ chiều cao). */
/** T-147 (C4): pane của "bản thêm" dao động mang khoá bản (st1…st6). */
export type PaneKind = "price" | "volume" | "rsi" | "macd" | "adx" | "flow" | "foreign" | "eosc" | "timeEvents" | OscKind | StudyId;
/** TA-T4: pane chỉ báo dạng đường dùng chung (Stochastic, Stoch RSI, ATR, OBV, MFI). Pha B: thêm CCI, Williams %R. */
export type OscKind = "stoch" | "stochRsi" | "atr" | "obv" | "mfi" | "cci" | "willr";
export interface OscSpec {
  dates: string[];
  lines: { values: (number | null)[]; color: string; width?: 1 | 2 }[];
  /** Vạch ngưỡng (xám nét đứt; `dotted` = vạch giữa mờ) và dải tô giữa hai ngưỡng như TradingView. */
  levels?: { price: number; dotted?: boolean }[];
  band?: { lo: number; hi: number; color: string };
  /** price = theo đơn vị giá của mã (ATR) · volume = tỷ / tr (OBV) · mặc định 2 chữ số. */
  format?: "price" | "volume";
}
export interface PaneInfo { index: number; kind: PaneKind; top: number; height: number; /** T-308: pane có chiều cao tối đa vừa nội dung (không phóng to được). */ fit?: boolean }
/** Nến dưới crosshair (SC2: chú giải OHLC). */
export interface CrosshairBar { date: string; open: number; high: number; low: number; close: number; volume: number; prevClose: number | null; index: number }

/** T-254: nến và mức giá dưới con trỏ (price = null khi con trỏ ở pane chỉ báo). */
export interface ChartPointer { index: number; date: string; price: number | null }

/** Cột dương xanh / âm đỏ / đúng 0 xám (0 = cân bằng, không phải mua). */
const signColor = (v: number, a = 0.6) => (v > 0 ? rgba(GQ_COLORS.bull, a) : v < 0 ? rgba(GQ_COLORS.bear, a) : `rgba(100,116,139,${a})`);

export class TVChartManager {
  private chart: IChartApi;
  private candleSeries: ISeriesApi<"Candlestick">;
  private volumeSeries: ISeriesApi<"Histogram"> | null = null;
  private rsiSeries: ISeriesApi<"Line"> | null = null;
  private rsiValues: (number | null)[] = [];
  /** R5: ngưỡng RSI / ADX do người dùng chỉnh (vạch đứt trong pane). */
  private rsiLevels: [number, number] = [70, 30];
  private rsiLines: IPriceLine[] = [];
  /** TA-T2: dải tô giữa ngưỡng dưới và ngưỡng trên của RSI (như TradingView). */
  private rsiBand: ISeriesApi<"Baseline"> | null = null;
  private adxLevel = 25;
  private adxLine: IPriceLine | null = null;
  private currentDates = new Set<string>();
  /** Chỉ giữ điểm trùng thời gian một nến của chuỗi hiện tại (pane chỉ báo không được thêm mốc lạ vào trục). */
  /** TA-T4: các pane chỉ báo dạng đường (mỗi loại một pane, chỉ tồn tại khi bật lớp) + Parabolic SAR trên pane giá. */
  private osc = new Map<OscKind | StudyId, { series: ISeriesApi<"Line">[]; band: ISeriesApi<"Baseline"> | null }>();
  private psarSeries: ISeriesApi<"Line"> | null = null;
  private onCandles<T extends { date: string }>(data: T[]): T[] { return data.filter((d) => this.currentDates.has(d.date)); }
  // P5: pane Order Flow (Delta + CVD) và pane Khối ngoại (ròng + luỹ kế) — chỉ tồn tại khi bật lớp.
  private flowSeries: { delta: ISeriesApi<"Histogram">; cvd: ISeriesApi<"Line"> } | null = null;
  private foreignSeries: { net: ISeriesApi<"Histogram">; cum: ISeriesApi<"Line"> } | null = null;
  private elliottOscSeries: { osc: ISeriesApi<"Histogram">; up: ISeriesApi<"Line">; lo: ISeriesApi<"Line"> } | null = null;
  /** 25/10: đường TB (EMA 21/50/100, MA 200) và Tenkan / Kijun / Chikou của Ichimoku — series của thư viện trên pane giá (bám nến). */
  private overlayLines = new Map<string, ISeriesApi<"Line">>();
  private macdSeries: { hist: ISeriesApi<"Histogram">; macd: ISeriesApi<"Line">; signal: ISeriesApi<"Line"> } | null = null;
  private adxSeries: { adx: ISeriesApi<"Line">; plus: ISeriesApi<"Line">; minus: ISeriesApi<"Line"> } | null = null;
  private markers: ISeriesMarkersPluginApi<Time>;
  readonly overlay = new OverlayPrimitive();
  private currentBars: OhlcvBar[] = [];
  private container: HTMLElement;
  /** TA-T1: khung trong ngày -> nhãn crosshair có giờ. */
  private intraday = false;
  /** TA-T3: kiểu biểu đồ, series vẽ thay nến (null khi kiểu nến / nến rỗng), thang giá, KL chồng lên giá. */
  private chartType: ChartType = "candle";
  /** Chuẩn kính tối: quầng sáng dưới đường chính (kiểu đường / vùng). */
  private glass = false;
  private halos: ISeriesApi<"Line">[] = [];
  private display: ISeriesApi<"Candlestick"> | ISeriesApi<"Bar"> | ISeriesApi<"Line"> | ISeriesApi<"Area"> | ISeriesApi<"Baseline"> | null = null;
  private scaleMode: ScaleMode = "normal";
  private inverted = false;
  private volumeOverlay = false;
  /** TA-T1: số chữ số thập phân của giá theo mã (cổ phiếu 0, chỉ số 2) — dùng cho nến + đường phủ giá. */
  private priceDigits: 0 | 2 = 2;
  private readonly pricePf = { type: "custom" as const, formatter: (p: number) => viPrice(p, this.priceDigits), minMove: 0.01 };

  constructor(container: HTMLElement, bars: OhlcvBar[], options?: TVChartManagerOptions) {
    this.container = container;
    const initialHeight = container.clientHeight > 0 ? container.clientHeight : 360;
    this.intraday = options?.timeVisible ?? false;
    this.glass = options?.theme === "glass";
    const G = this.glass;
    this.chart = createChart(container, {
      width: container.clientWidth,
      height: initialHeight,
      // TA-T1: chữ trục 11px (chuẩn dự án ≥ 11px); ghi công TradingView đặt ở chân chart thay logo đè lên pane chỉ báo.
      layout: {
        background: { color: "transparent" }, textColor: GQ_COLORS.text2, fontSize: 11, fontFamily: "'IBM Plex Mono', monospace", attributionLogo: false,
        panes: { separatorColor: G ? "rgba(255,255,255,0.08)" : "rgba(148,163,184,0.12)", separatorHoverColor: G ? "rgba(255,255,255,0.3)" : "rgba(79,142,247,0.35)", enableResize: true },
      },
      // TA-T1: trục thời gian + nhãn crosshair tiếng Việt (trước: "Mar", "24 Jul '26").
      localization: { locale: "vi-VN", timeFormatter: (t: Time) => viCrosshairTime(t, this.intraday) },
      grid: { vertLines: { color: G ? GLASS.grid : "rgba(148,163,184,0.05)" }, horzLines: { color: G ? GLASS.grid : "rgba(148,163,184,0.05)" } },
      rightPriceScale: { borderColor: G ? GLASS.border : "rgba(148,163,184,0.15)" },
      timeScale: { borderColor: G ? GLASS.border : "rgba(148,163,184,0.15)", timeVisible: options?.timeVisible ?? false, rightOffset: MIN_RIGHT_OFFSET, tickMarkFormatter: (t: Time, type: TickMarkType) => viTickMark(t, type) },
      // TA-T1: crosshair xám nét đứt, nhãn trục nền tối (như TradingView); bỏ xanh lơ trang trí.
      crosshair: {
        vertLine: { color: G ? GLASS.crosshair : "rgba(148,163,184,0.55)", style: LineStyle.LargeDashed, labelBackgroundColor: G ? GLASS.label : "#1e293b" },
        horzLine: { color: G ? GLASS.crosshair : "rgba(148,163,184,0.55)", style: LineStyle.LargeDashed, labelBackgroundColor: G ? GLASS.label : "#1e293b" },
      },
    });

    this.candleSeries = this.chart.addSeries(CandlestickSeries, {
      // TA-T2 (Q1): màu tăng / giảm của dự án (--q-up / --q-down), đồng bộ bảng giá — thay neon #00F5A0 / #FF0055.
      priceFormat: this.pricePf, upColor: CANDLE_UP, downColor: CANDLE_DOWN,
      borderUpColor: CANDLE_UP, borderDownColor: CANDLE_DOWN,
      wickUpColor: CANDLE_UP, wickDownColor: CANDLE_DOWN,
    }, 0);
    this.candleSeries.attachPrimitive(this.overlay);
    // Dữ liệu giám sát mỗi lần vẽ: số nhãn/phần tử, khung nhìn logic, toạ độ x của nến mẫu & phần tử mẫu
    // (kiểm thử "ghim vào nến": khi kéo/cuộn/bàn phím, lớp phủ phải dịch đúng bằng nến).
    this.overlay.onRendered = (labels, items, probe) => {
      container.dataset.overlayLabels = String(labels);
      container.dataset.overlayItems = String(items);
      const r = this.chart.timeScale().getVisibleLogicalRange();
      container.dataset.overlayRange = r ? `${r.from.toFixed(2)},${r.to.toFixed(2)}` : "";
      container.dataset.overlayProbe = probe ? `${probe.date}|${probe.itemX?.toFixed(1) ?? ""}|${probe.candleX?.toFixed(1) ?? ""}` : "";
    };
    this.overlay.blocks = (ctx, W) => [...this.htmlBlocks, ...(this.hiLo?.blocks(ctx, W) ?? [])];
    this.markers = createSeriesMarkers(this.candleSeries, []);
    container.dataset.panes = "1";
    this.overlay.onRendered = ((prev) => (labels, items, probe, hidden) => { prev?.(labels, items, probe, hidden); container.dataset.overlayHidden = String(hidden ?? 0); this.onLabels?.(hidden ?? 0); })(this.overlay.onRendered);
    this.chart.subscribeCrosshairMove(this.handleCrosshair);

    this.setData(bars);
  }

  // ---- SC2: chú giải OHLC theo crosshair, nhãn ẩn, pane, khoảng nhìn, ảnh chụp, chế độ bám nến ----
  private crosshairCbs = new Set<(b: CrosshairBar | null) => void>();
  private barIndexByTime = new Map<string, number>();
  /** Nhận số nhãn bị lược mỗi lần vẽ lớp phủ. */
  onLabels?: (hidden: number) => void;
  /** T-256: con trỏ trên chart này là của người dùng (true) hay do chart khác đặt (false). Thư viện phát lại crosshairMove KHÔNG kèm
   *  `sourceEvent` mỗi khi dữ liệu đổi, kể cả với vạch do syncCrosshair đặt. */
  private realPointer = true;
  private handleCrosshair = (param: MouseEventParams<Time>) => {
    if (param.sourceEvent) this.realPointer = true;
    if (!this.crosshairCbs.size && !this.pointerCbs.size) return;
    const i = param.time == null ? undefined : this.barIndexByTime.get(String(param.time));
    const b = i == null ? null : this.currentBars[i];
    const out = b ? { ...b, volume: b.volume ?? 0, prevClose: i! > 0 ? this.currentBars[i! - 1].close : null, index: i! } : null;
    for (const cb of this.crosshairCbs) cb(out);
    if (this.pointerCbs.size && this.realPointer) {
      const at = b ? { index: i!, date: b.date, price: param.point && (param.paneIndex ?? 0) === 0 ? this.candleSeries.coordinateToPrice(param.point.y) : null } : null;
      for (const cb of this.pointerCbs) cb(at);
    }
  };
  /** T-256: chart phụ nhỏ trên điện thoại: vuốt dọc phải cuộn được trang, không bị chart giữ lại. */
  allowPageScroll(): void { this.chart.applyOptions({ handleScroll: { vertTouchDrag: false } }); }
  // ---- T-254 (cờ taMultiTf): nối crosshair giữa nhiều chart ----
  private pointerCbs = new Set<(at: ChartPointer | null) => void>();
  /** Chỉ phát khi NGƯỜI DÙNG đưa con trỏ trên chart này (syncCrosshair không phát), nên nối nhiều chart không bị lặp vòng. */
  onPointer(cb: (at: ChartPointer | null) => void): () => void { this.pointerCbs.add(cb); return () => { this.pointerCbs.delete(cb); }; }
  /** Người dùng bấm / chạm vào một nến (kéo chart không tính). */
  onPick(cb: (at: ChartPointer) => void): () => void {
    const h = (param: MouseEventParams<Time>) => { const i = param.time == null ? undefined : this.barIndexByTime.get(String(param.time)); if (i != null && param.point) cb({ index: i, date: this.currentBars[i].date, price: (param.paneIndex ?? 0) === 0 ? this.candleSeries.coordinateToPrice(param.point.y) : null }); };
    this.chart.subscribeClick(h);
    return () => { if (!this.gone) this.chart.unsubscribeClick(h); };
  }
  /** Đưa nến `date` vào giữa khung nhìn nếu đang nằm ngoài; giữ nguyên độ phóng. */
  reveal(date: string): void {
    const i = this.barIndexByTime.get(String(toTime(date))), ts = this.chart.timeScale(), r = ts.getVisibleLogicalRange();
    if (i == null || !r || (i >= r.from && i <= r.to)) return;
    const half = (r.to - r.from) / 2;
    ts.setVisibleLogicalRange({ from: i - half, to: i + half });
  }
  /** Hiện crosshair ở nến gần nhất không muộn hơn ngày `date` (bảng Mùa vụ chỉ theo ngày dương lịch); null = tắt. */
  syncNearest(date: string | null): void {
    let k = -1;
    if (date) for (let i = this.currentBars.length - 1; i >= 0; i--) if (this.currentBars[i].date.slice(0, 10) <= date) { k = i; break; }
    this.syncCrosshair(k < 0 ? null : this.currentBars[k].date, null);
  }
  /** Hiện crosshair tại nến `date` (và mức giá, nếu có) do chart khác chỉ tới; null = tắt. */
  syncCrosshair(date: string | null, price: number | null): void {
    if (this.gone) return;
    this.realPointer = false;
    const i = date == null ? undefined : this.barIndexByTime.get(String(toTime(date))), b = i == null ? undefined : this.currentBars[i];
    const r = this.chart.timeScale().getVisibleLogicalRange();
    // Nến nằm ngoài khung nhìn: thư viện sẽ kẹp vạch về nến mép và ghi ngày SAI, nên chỉ cập nhật con số, không vẽ vạch.
    if (!b || (r && (i! < r.from || i! > r.to))) this.chart.clearCrosshairPosition(); else this.chart.setCrosshairPosition(price ?? b.close, toTime(b.date), this.candleSeries);
    const out = b ? { ...b, volume: b.volume ?? 0, prevClose: i! > 0 ? this.currentBars[i! - 1].close : null, index: i! } : null;
    for (const cb of this.crosshairCbs) cb(out);
  }
  /** Đăng ký nhận nến dưới crosshair (null = con trỏ rời biểu đồ). */
  onCrosshair(cb: (b: CrosshairBar | null) => void): () => void { this.crosshairCbs.add(cb); return () => { this.crosshairCbs.delete(cb); }; }
  /** Vừa khung toàn bộ dữ liệu. */
  fit(): void {
    const len = this.currentBars.length;
    if (!this.labelPx || !len) { this.chart.timeScale().fitContent(); return; }
    this.chart.timeScale().setVisibleLogicalRange({ from: 0, to: len - 1 + this.roomFor(len) });
  }
  private labelPx = 0;
  /** Vừa thôi đòi chỗ: lần đặt rightOffset kế tiếp phải kéo về dù con số không đổi. */
  private roomReleased = false;
  /** T-238: chỗ trống (px) bên phải nến cuối cho thẻ mức giá, giữ được khi đổi khoảng xem; 0 = như cũ. Tính bằng px vì cùng số nến có thể là 74% khung ở "1T" mà vẫn thiếu chỗ ở "5N". */
  setLabelRoom(px: number): void {
    if (px > 0 && this.labelPx === 0 && !this.roomReleased) { const r = this.chart.timeScale().getVisibleLogicalRange(); this.gapBeforeRoom = r ? r.to - (this.currentBars.length - 1) : null; }
    this.roomReleased = px <= 0 && this.labelPx > 0;
    this.labelPx = Math.max(0, px);
  }
  /** Số nến trống bên phải NGAY TRƯỚC khi một lớp đòi chỗ: tắt lớp thì trả đúng số này (điện thoại mở đầu chỉ có vài nến trống, không phải rightOffset). */
  private gapBeforeRoom: number | null = null;
  /** Số nến trống khi khung đang chứa `total` ô (nến + trống) và giữ nguyên độ rộng nến. */
  roomIn(total: number): number {
    const w = this.chart.paneSize(0).width, p = Math.min(this.labelPx, w * 0.35);
    return p > 0 && w > 0 && total > 0 ? Math.max(1, Math.ceil((total * p) / w)) : this.rightOffset;
  }
  /** Số nến trống bên phải khi khung chứa `n` nến: đủ `labelPx`, tối đa 35% bề rộng. */
  roomFor(n: number): number {
    const w = this.chart.paneSize(0).width, p = Math.min(this.labelPx, w * 0.35);
    return p > 0 && w > p && n > 0 ? Math.max(1, Math.ceil((Math.min(n, (w - p) / 0.5) * p) / (w - p))) : this.rightOffset;
  }
  /** Xem `n` nến gần nhất (mốc khoảng thời gian: 1T, 3T, 1N…); n = Infinity -> toàn bộ. */
  showLast(n: number): void {
    const len = this.currentBars.length;
    if (!Number.isFinite(n) || n >= len) { this.fit(); return; }
    const right = this.labelPx ? this.roomFor(n) : this.chart.timeScale().options().rightOffset ?? MIN_RIGHT_OFFSET;
    this.chart.timeScale().setVisibleLogicalRange({ from: len - n, to: len - 1 + right });
  }
  /** T-292: xem `past` nến gần nhất và `ahead` nến tương lai. */
  showNear(past: number, ahead: number): void { const n = this.currentBars.length; if (n && !this.gone) this.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - past), to: n - 1 + ahead }); }
  /** Xem đúng khoảng nến [from, to] (chỉ số nến) — VD thu khung về một mô hình đã kết thúc từ lâu. */
  showRange(from: number, to: number): void {
    const len = this.currentBars.length;
    if (!len) return;
    this.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, from), to: Math.min(len - 1, Math.max(from + 10, to)) });
  }
  /** Ảnh PNG của biểu đồ (gồm lớp phủ + nhãn). */
  screenshot(): HTMLCanvasElement { return this.chart.takeScreenshot(true); }
  /** Crosshair bám giá đóng cửa của nến (Magnet) hay tự do. */
  setMagnet(on: boolean): void { this.chart.applyOptions({ crosshair: { mode: on ? CrosshairMode.MagnetOHLC : CrosshairMode.Normal } }); }
  /** Danh sách pane hiện có: loại, vị trí đỉnh và chiều cao (px trong khung biểu đồ). */
  paneLayout(): PaneInfo[] {
    const owners: [PaneKind, ISeriesApi<never> | null | undefined][] = [
      ["volume", (this.volumeOverlay ? null : this.volumeSeries) as never], ["rsi", this.rsiSeries as never], ["flow", this.flowSeries?.delta as never],
      ["foreign", this.foreignSeries?.net as never], ["eosc", this.elliottOscSeries?.osc as never], ["timeEvents", this.timeLanes?.series as never],
      ["macd", this.macdSeries?.hist as never], ["adx", this.adxSeries?.adx as never],
      ...[...this.osc.entries()].map(([k, o]) => [k, o.series[0]] as [PaneKind, ISeriesApi<never>]),
    ];
    const kindOf = new Map<number, PaneKind>([[0, "price"]]);
    for (const [k, s] of owners) if (s) { try { kindOf.set(s.getPane().paneIndex(), k); } catch { /* series vừa gỡ */ } }
    let top = 0;
    return this.chart.panes().map((p, i) => { const h = p.getHeight(); const kind = kindOf.get(i) ?? "price", info: PaneInfo = { index: i, kind, top, height: h, ...(kind === "timeEvents" && this.timeLanes?.scene.v2 ? { fit: true } : {}) }; top += h + 1; return info; });
  }
  /** Tỷ lệ chiều cao người dùng đã kéo (theo loại pane) — để lưu vào bố cục. */
  paneStretch(): Partial<Record<PaneKind, number>> {
    const panes = this.chart.panes(), total = panes.reduce((a, p) => a + p.getStretchFactor(), 0) || 1;
    const out: Partial<Record<PaneKind, number>> = {};
    // C3: đang phóng to / thu gọn -> tỷ lệ tạm, không lưu (pane thu gọn giữ tỷ lệ đã lưu trước đó).
    if (this.paneTools?.max) return out;
    for (const info of this.paneLayout()) if (info.kind !== "price" && !this.paneTools?.collapsed.includes(info.kind)) out[info.kind] = Math.round((panes[info.index].getStretchFactor() / total) * 1000) / 1000;
    // T-308: pane làn đang bị giới hạn -> lưu tỷ lệ gốc, để cửa sổ thấp hơn / toàn màn hình không làm pane co dần sau mỗi lần lưu.
    if (out.timeEvents != null && this.lanesCap) out.timeEvents = Math.round(this.lanesCap.raw * 1000) / 1000;
    return out;
  }
  private savedStretch: Partial<Record<PaneKind, number>> = {};
  /** Áp tỷ lệ đã lưu cho các pane chỉ báo (pane giá nhận phần còn lại). */
  applyPaneStretch(s: Partial<Record<PaneKind, number>>): void { this.savedStretch = { ...s }; this.layoutPanes(); }
  /** T-308: ghi nhớ tỷ lệ vừa kéo, để lần xếp pane sau không trả về tỷ lệ cũ. */
  rememberStretch(s: Partial<Record<PaneKind, number>>): void { this.savedStretch = { ...this.savedStretch, ...s }; }
  /** (ngày, giá) -> px trong khung biểu đồ (hit-test hình vẽ). */
  domainToPixel(date: string, price: number, f = 0): { x: number; y: number } | null {
    const x = (f ? this.overlay.xAt(date, f) : null) ?? this.overlay.x(date), y = this.candleSeries.priceToCoordinate(price);
    return x == null || y == null ? null : { x, y };
  }
  /** Kích thước pane giá. */
  pricePaneSize(): { width: number; height: number } { return this.chart.paneSize(0); }

  /**
   * Nạp nến. A4 (C-01/C-02): cùng chuỗi, chỉ nến cuối đổi / thêm vài nến mới -> CẬP NHẬT TỪNG NẾN (không nạp lại toàn bộ, khung nhìn
   * không nhảy; ở mép phải thì thư viện tự bám nến mới). `keepView` (làm mới dữ liệu cùng mã + khung): nạp lại nhưng GIỮ khung nhìn —
   * đang xem quá khứ thì đứng yên tại đó, đang ở mép phải thì giữ độ rộng và bám nến cuối. Đổi mã / khung: về 250 nến gần nhất như cũ.
   */
  setData(bars: OhlcvBar[], rsi?: (number | null)[], opts: { keepView?: boolean } = {}): void {
    this.priceDigits = priceDigitsFor(bars);
    const prev = this.currentBars;
    const n = bars.length, m = prev.length;
    const incremental = opts.keepView && m > 1 && n >= m && n - m <= 5 && prev[0].date === bars[0].date && prev[m - 2].date === bars[m - 2].date;
    if (incremental) {
      this.currentBars = bars;
      for (let i = m - 1; i < n; i++) {
        const b = bars[i];
        if (i >= m) { this.currentDates.add(b.date); this.barIndexByTime.set(String(toTime(b.date)), i); }
        this.candleSeries.update({ time: toTime(b.date), open: b.open, high: b.high, low: b.low, close: b.close });
        this.volumeSeries?.update(this.volumePoint(b));
      }
      if (n > m) { this.overlay.setDates(bars.map((b) => b.date)); this.drawLayer?.setDates(bars.map((b) => b.date)); }
      this.fillDisplay(true, m - 1);
      if (rsi) this.setRsi(rsi);
      this.paintLast();
      return;
    }
    const ts = this.chart.timeScale();
    const view = opts.keepView && m > 0 ? ts.getVisibleLogicalRange() : null;
    const atRight = view ? view.to >= m - 2 : true;
    const keepTimes = view && !atRight ? ts.getVisibleRange() : null;
    // Trục thời gian của thư viện là HỢP thời gian mọi series: xoá dữ liệu cũ của pane chỉ báo TRƯỚC khi nạp nến mới,
    // nếu không các mốc của khung cũ (VD nến 15m) lẫn vào khung mới làm lệch khung nhìn (lỗi tái hiện 08/10/2026).
    this.flowSeries?.delta.setData([]);
    this.flowSeries?.cvd.setData([]);
    this.foreignSeries?.net.setData([]);
    this.foreignSeries?.cum.setData([]);
    for (const s of [...Object.values(this.macdSeries ?? {}), ...Object.values(this.adxSeries ?? {}), ...this.overlayLines.values()]) s.setData([]);
    for (const o of this.osc.values()) { for (const s of o.series) s.setData([]); o.band?.setData([]); }
    this.psarSeries?.setData([]);
    this.currentBars = bars;
    this.currentDates = new Set(bars.map((b) => b.date));
    this.barIndexByTime = new Map(bars.map((b, i) => [String(toTime(b.date)), i]));
    this.overlay.setDates(bars.map((b) => b.date));
    this.drawLayer?.setDates(bars.map((b) => b.date));
    this.candleSeries.setData(bars.map((b) => ({ time: toTime(b.date), open: b.open, high: b.high, low: b.low, close: b.close })));
    this.fillDisplay(false);
    this.fillVolume();
    if (rsi) this.setRsi(rsi);
    this.paintLast();
    if (keepTimes) {
      try { ts.setVisibleRange(keepTimes); return; } catch { /* mốc cũ không còn trong dữ liệu -> mặc định */ }
    } else if (view) {
      const rightGap = view.to - (m - 1), width = view.to - view.from;
      ts.setVisibleLogicalRange({ from: n - 1 + rightGap - width, to: n - 1 + rightGap });
      return;
    }
    // Chuỗi dài (≈3 năm) -> mặc định nhìn 250 phiên gần nhất; kéo/cuộn để xem toàn bộ lịch sử.
    if (bars.length > DEFAULT_VISIBLE_BARS + 50) {
      // Pha A: chừa cùng khoảng trống bên phải như "Vừa khung" (rightOffset, tối thiểu MIN_RIGHT_OFFSET) thay vì 4 nến.
      ts.setVisibleLogicalRange({ from: bars.length - DEFAULT_VISIBLE_BARS, to: bars.length - 1 + (this.labelPx ? this.roomFor(DEFAULT_VISIBLE_BARS) : this.rightOffset) });
    } else {
      ts.fitContent();
    }
  }

  /** A3 (D-08): nến cuối đang hình thành (phiên đang chạy / tuần, tháng chưa kết thúc) -> vẽ RỖNG (chỉ viền) để không nhầm là nến đã đóng. */
  private formingLast = false;
  setFormingLast(on: boolean): void {
    if (on === this.formingLast) return;
    this.formingLast = on;
    this.paintLast();
  }
  // ---- T-149 (Chart Pro C5b, cờ taChartExtras): nhãn Cao / Thấp vùng đang nhìn + vị trí giá cuối cho đồng hồ đếm ngược ----
  private hiLo: HighLowPrimitive | null = null;
  setHighLowLabels(on: boolean): void {
    if (on && !this.hiLo) { this.hiLo = new HighLowPrimitive(); this.hiLo.plate = Boolean(this.overlay.scene.keepClear); this.candleSeries.attachPrimitive(this.hiLo); this.syncHiLo(); }
    else if (!on && this.hiLo) { this.candleSeries.detachPrimitive(this.hiLo); this.hiLo = null; }
  }
  // ---- T-238: chỗ nhãn lớp phủ phải né (scene bật keepClear) ----
  private htmlBlocks: LabelBlock[] = [];
  /** Bảng gỡ ra SAU khi chart đã huỷ (đổi mã): không xin vẽ lại trên chart cũ. */
  private gone = false;
  /** Khung HTML nằm trên chart (bảng kết quả, chip) theo toạ độ màn hình; [] = bỏ. Pane giá luôn ở góc trên trái của khung chứa. */
  setLabelBlocks(rects: readonly { left: number; top: number; right: number; bottom: number; /** false = chữ trong suốt (chú giải): né nếu được, không thì vẫn vẽ. */ solid?: boolean }[]): void {
    const o = this.container.getBoundingClientRect();
    const next = rects.map((r) => ({ x0: r.left - o.left, x1: r.right - o.left, y0: r.top - o.top, y1: r.bottom - o.top, solid: r.solid !== false }));
    if (JSON.stringify(next) === JSON.stringify(this.htmlBlocks)) return; // đo lại liên tục theo crosshair: không đổi thì không vẽ lại
    this.htmlBlocks = next;
    if (!this.gone) this.overlay.redraw();
  }
  private syncHiLo(): void {
    this.hiLo?.setBars(this.currentBars.map((b) => ({ time: toTime(b.date), high: b.high, low: b.low })), (v) => viPrice(v, this.priceDigits));
  }
  /** y (px trong pane giá) của giá đóng nến cuối + bề rộng trục giá phải — để đặt đồng hồ đếm ngược ngay dưới nhãn giá cuối. */
  lastPriceAnchor(): { y: number; scaleWidth: number } | null {
    const b = this.currentBars[this.currentBars.length - 1];
    if (!b) return null;
    const y = this.candleSeries.priceToCoordinate(b.close);
    return y === null ? null : { y, scaleWidth: this.chart.priceScale("right").width() };
  }
  private paintLast(): void {
    this.syncHiLo();
    const b = this.currentBars[this.currentBars.length - 1];
    if (!b) return;
    if (this.display) { this.candleSeries.update({ time: toTime(b.date), open: b.open, high: b.high, low: b.low, close: b.close, color: CLEAR, borderColor: CLEAR, wickColor: CLEAR }); return; }
    const c = b.close >= b.open ? CANDLE_UP : CANDLE_DOWN;
    this.candleSeries.update(this.formingLast
      ? { time: toTime(b.date), open: b.open, high: b.high, low: b.low, close: b.close, color: "rgba(0,0,0,0)", borderColor: c, wickColor: c }
      : { time: toTime(b.date), open: b.open, high: b.high, low: b.low, close: b.close });
  }

  // ---- T-143 (Chart Pro C1): kiểu dáng từng đường do người dùng chỉnh (chart/plotStyles.ts) ----
  // Chưa từng nhận ghi đè -> không làm gì (biểu đồ y như trước). Chỉ đổi màu / độ dày / nét / hiện-ẩn của series chỉ báo,
  // không chạm nến, marker hay lớp phủ canvas (Elliott / Wyckoff / Smart Note / Price Action / vùng giá).
  private plotStyles: PlotStyles = {};
  private styleTouched = false;
  private styleDefaults = new WeakMap<object, { color: string; lineWidth: LineWidth; lineStyle: LineStyle; visible: boolean }>();
  setPlotStyles(s: PlotStyles): void {
    if (!this.styleTouched && !Object.keys(s).length) return;
    this.styleTouched = true;
    this.plotStyles = s;
    this.restyle();
  }
  /** Khoá kiểu dáng -> series đang có trên biểu đồ. */
  styledSeries(): [string, ISeriesApi<"Line">][] {
    const out: [string, ISeriesApi<"Line">][] = [];
    const add = (k: string, s: ISeriesApi<"Line"> | null | undefined) => { if (s) out.push([k, s]); };
    add("rsi.line", this.rsiSeries);
    add("macd.macd", this.macdSeries?.macd); add("macd.signal", this.macdSeries?.signal);
    add("adx.adx", this.adxSeries?.adx); add("adx.plus", this.adxSeries?.plus); add("adx.minus", this.adxSeries?.minus);
    for (const [kind, o] of this.osc) { const names = kind === "stoch" || kind === "stochRsi" || (isStudyId(kind) && o.series.length === 2) ? ["k", "d"] : ["line"]; o.series.forEach((s, j) => { if (names[j]) add(`${kind}.${names[j]}`, s); }); }
    const GROUP: Record<string, string> = { ma: "maSet", ichi: "ichimoku", bb: "bollinger" };
    for (const [k, s] of this.overlayLines) { const [g, id] = k.split(":"); if (GROUP[g]) add(`${GROUP[g]}.${id}`, s); else if (isStudyId(g)) add(`${g}.${id}`, s); }
    add("psar.dots", this.psarSeries);
    add("volMa.line", this.volMaSeries);
    return out;
  }
  /** T-147 (C4): bản thêm đang ẩn (👁) — đường ẩn, pane + chú giải giữ nguyên. */
  private hiddenStudies = new Set<string>();
  setHiddenStudies(ids: StudyId[]): void {
    if (!ids.length && !this.hiddenStudies.size) return;
    this.hiddenStudies = new Set(ids);
    this.styleTouched = true;
    this.restyle();
  }
  /** C2: rê chuột lên chú giải -> các đường của lớp đó dày thêm 1px (null = bỏ). Chỉ applyOptions, không nạp lại dữ liệu. */
  private highlight: string | null = null;
  highlightLayer(layer: string | null): void {
    if (layer === this.highlight) return;
    this.highlight = layer;
    if (layer) this.styleTouched = true;
    this.restyle();
  }
  /** T-151: đổi màu gốc của một series bản thêm — cập nhật cả màu mặc định đã ghi nhớ để restyle không trả về màu cũ. */
  private setBaseColor(s: ISeriesApi<"Line">, color: string): void {
    const d = this.styleDefaults.get(s);
    if (d) d.color = color;
    if ((s.options() as { color: string }).color !== color && (!d || !this.styleTouched)) s.applyOptions({ color });
  }
  private restyle(): void {
    if (!this.styleTouched) return;
    for (const [key, s] of this.styledSeries()) {
      let d = this.styleDefaults.get(s);
      if (!d) { const o = s.options(); d = { color: o.color, lineWidth: o.lineWidth, lineStyle: o.lineStyle, visible: o.visible }; this.styleDefaults.set(s, d); }
      const st = this.plotStyles[key] ?? {};
      const lineStyle = st.dash === "dashed" ? LineStyle.Dashed : st.dash === "dotted" ? LineStyle.Dotted : st.dash === "solid" ? LineStyle.Solid : d.lineStyle;
      const w = (st.width ?? d.lineWidth) + (this.highlight && key.startsWith(`${this.highlight}.`) ? 1 : 0);
      const hid = this.hiddenStudies.size > 0 && this.hiddenStudies.has(key.slice(0, key.indexOf(".")));
      s.applyOptions({ color: st.color ?? d.color, lineWidth: Math.min(4, w) as LineWidth, lineStyle, visible: hid ? false : (st.visible ?? d.visible) });
    }
  }

  /** Pane khối lượng — chỉ tồn tại khi người dùng bật lớp "Khối lượng". */
  setVolumeVisible(on: boolean): void {
    if (on && !this.volumeSeries) {
      this.volumeSeries = this.volumeOverlay
        // TA-T3 (Q3): KL chồng ở đáy pane giá (20% chiều cao) như TradingView — thang riêng, ẩn.
        ? this.chart.addSeries(HistogramSeries, { priceFormat: VOLUME_FMT, priceScaleId: "vol", priceLineVisible: false, lastValueVisible: false }, 0)
        : this.chart.addSeries(HistogramSeries, { priceFormat: VOLUME_FMT, priceLineVisible: false, lastValueVisible: false }, this.chart.panes().length);
      if (this.volumeOverlay) this.volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 }, visible: false });
      this.fillVolume();
    } else if (!on && this.volumeSeries) {
      if (this.volMaSeries) { this.chart.removeSeries(this.volMaSeries); this.volMaSeries = null; }
      if (this.vsPrim) { this.volumeSeries.detachPrimitive(this.vsPrim.prim); this.vsPrim = null; } // T-330: gỡ trước khi xoá series
      this.chart.removeSeries(this.volumeSeries); // pane rỗng tự bị xoá (v5)
      this.volumeSeries = null;
    }
    this.syncVolumeMa();
    this.syncVolumeSmart();
    this.layoutPanes();
  }

  // ---- Pha B (03/12/2026): đường TB khối lượng — cùng pane + cùng thang với histogram KL (cả khi KL chồng lên giá) ----
  private volMaSeries: ISeriesApi<"Line"> | null = null;
  private volMaData: { date: string; value: number | null }[] | null = null;
  /** null = gỡ. Chỉ hiện khi lớp KL đang bật (đi theo pane KL). */
  setVolumeMa(data: { date: string; value: number | null }[] | null): void {
    this.volMaData = data;
    if (this.volMaSeries && data) { this.fillVolumeMa(); return; }
    this.syncVolumeMa();
  }
  private syncVolumeMa(): void {
    if (this.volMaSeries) { this.chart.removeSeries(this.volMaSeries); this.volMaSeries = null; }
    if (!this.volMaData || !this.volumeSeries) return;
    const pane = this.volumeSeries.getPane().paneIndex();
    this.volMaSeries = this.chart.addSeries(LineSeries, { priceFormat: VOLUME_FMT, color: TV_STYLE.volMa, lineWidth: 1, priceLineVisible: false, lastValueVisible: false,
      crosshairMarkerVisible: false, ...(this.volumeOverlay ? { priceScaleId: "vol" } : {}) }, pane);
    this.fillVolumeMa();
    this.restyle();
  }
  private fillVolumeMa(): void {
    if (!this.volMaSeries || !this.volMaData) return;
    this.volMaSeries.setData(this.onCandles(this.volMaData).map((d) => (d.value == null ? { time: toTime(d.date) } : { time: toTime(d.date), value: d.value })));
  }

  /** Pane RSI14 — chỉ tồn tại khi người dùng bật lớp "RSI 14". */
  setRsiVisible(on: boolean): void {
    if (on && !this.rsiSeries) {
      const pane = this.chart.panes().length;
      // TA-T2: dải 30–70 vẽ trước (nằm dưới đường RSI): Baseline giá trị = ngưỡng trên, đáy = ngưỡng dưới, chỉ tô phần giữa.
      const clear = "rgba(0,0,0,0)";
      this.rsiBand = this.chart.addSeries(BaselineSeries, { priceFormat: PRICE_FMT, baseValue: { type: "price", price: this.rsiLevels[1] },
        topLineColor: clear, bottomLineColor: clear, topFillColor1: TV_STYLE.rsi.band, topFillColor2: TV_STYLE.rsi.band, bottomFillColor1: clear, bottomFillColor2: clear,
        lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, pane);
      this.rsiSeries = this.chart.addSeries(LineSeries, { priceFormat: PRICE_FMT, color: TV_STYLE.rsi.line, lineWidth: 1, priceLineVisible: false, lastValueVisible: true }, pane);
      this.drawRsiLevels();
      this.fillRsi();
      this.restyle();
    } else if (!on && this.rsiSeries) {
      this.chart.removeSeries(this.rsiSeries);
      if (this.rsiBand) this.chart.removeSeries(this.rsiBand);
      this.rsiSeries = null;
      this.rsiBand = null;
      this.rsiLines = [];
    }
    this.layoutPanes();
  }

  setRsiLevels(upper: number, lower: number): void {
    if (this.rsiLevels[0] === upper && this.rsiLevels[1] === lower) return;
    this.rsiLevels = [upper, lower];
    this.drawRsiLevels();
    this.fillRsi();
  }
  private drawRsiLevels(): void {
    if (!this.rsiSeries) return;
    for (const l of this.rsiLines) this.rsiSeries.removePriceLine(l);
    const [up, lo] = this.rsiLevels;
    // TA-T2: như TradingView — ngưỡng trên / dưới xám nét đứt, vạch 50 chấm mờ; dải giữa hai ngưỡng tô tím nhạt (rsiBand).
    this.rsiLines = ([[up, LineStyle.Dashed, 0.9], [lo, LineStyle.Dashed, 0.9], [50, LineStyle.Dotted, 0.5]] as const).map(([price, style, alpha]) =>
      this.rsiSeries!.createPriceLine({ price, color: rgba(TV_STYLE.rsi.level, alpha), lineStyle: style, lineWidth: 1, axisLabelVisible: false, title: "" }));
    this.rsiBand?.applyOptions({ baseValue: { type: "price", price: lo } });
  }
  setAdxLevel(level: number): void {
    this.adxLevel = level;
    if (!this.adxSeries) return;
    if (this.adxLine) this.adxSeries.adx.removePriceLine(this.adxLine);
    this.adxLine = this.adxSeries.adx.createPriceLine({ price: level, color: rgba(TV_STYLE.dmi.level, 0.9), lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" });
  }

  setRsi(rsi: (number | null)[]): void {
    this.rsiValues = rsi;
    this.fillRsi();
  }

  paneCount(): number { return this.chart.panes().length; }

  /** Pane Order Flow: histogram Delta (mua − bán chủ động) + đường CVD (thang riêng bên trái). null = gỡ pane. */
  /** Delta: cột đậm = tick thật (Lee–Ready), cột nhạt = ước lượng BVC từ nến (R3 — không trộn lẫn hai nguồn). */
  setFlowPane(data: { date: string; delta: number; cvd: number; source?: "TICK" | "BVC" }[] | null): void {
    if (!data) {
      if (this.flowSeries) { this.chart.removeSeries(this.flowSeries.delta); this.chart.removeSeries(this.flowSeries.cvd); this.flowSeries = null; this.layoutPanes(); }
      return;
    }
    if (!this.flowSeries) {
      const pane = this.chart.panes().length;
      const delta = this.chart.addSeries(HistogramSeries, { priceFormat: VOLUME_FMT, priceLineVisible: false, lastValueVisible: false }, pane);
      const cvd = this.chart.addSeries(LineSeries, { color: GQ_COLORS.amber, lineWidth: 1, priceScaleId: "left", priceLineVisible: false, lastValueVisible: true, priceFormat: VOLUME_FMT }, pane);
      this.flowSeries = { delta, cvd };
      this.layoutPanes();
    }
    data = this.onCandles(data);
    this.flowSeries.delta.setData(data.map((d) => ({ time: toTime(d.date), value: d.delta, color: signColor(d.delta, d.source === "BVC" ? 0.22 : 0.6) })));
    this.flowSeries.cvd.setData(data.map((d) => ({ time: toTime(d.date), value: d.cvd })));
  }

  /** Pane Khối ngoại (khung D/W/M): giá trị mua − bán ròng theo nến + đường luỹ kế. null = gỡ pane. */
  setForeignPane(data: { date: string; net: number; cum: number }[] | null): void {
    if (!data) {
      if (this.foreignSeries) { this.chart.removeSeries(this.foreignSeries.net); this.chart.removeSeries(this.foreignSeries.cum); this.foreignSeries = null; this.layoutPanes(); }
      return;
    }
    if (!this.foreignSeries) {
      const pane = this.chart.panes().length;
      const net = this.chart.addSeries(HistogramSeries, { priceFormat: VOLUME_FMT, priceLineVisible: false, lastValueVisible: false }, pane);
      const cum = this.chart.addSeries(LineSeries, { color: GQ_COLORS.cyan, lineWidth: 1, priceScaleId: "left", priceLineVisible: false, lastValueVisible: true, priceFormat: VOLUME_FMT }, pane);
      this.foreignSeries = { net, cum };
      this.layoutPanes();
    }
    data = this.onCandles(data);
    this.foreignSeries.net.setData(data.map((d) => ({ time: toTime(d.date), value: d.net, color: signColor(d.net) })));
    this.foreignSeries.cum.setData(data.map((d) => ({ time: toTime(d.date), value: d.cum })));
  }

  /**
   * Pane Elliott Oscillator (SMA5 − SMA35 của giá giữa (H+L)/2) + dải bứt phá 80% cực trị 100 nến trước (T-20).
   * Cột sáng = vượt dải (dấu hiệu sóng 3 theo sách); cột mờ = trong dải. null = gỡ pane.
   */
  setElliottOscPane(data: { date: string; osc: number; up: number; lo: number }[] | null): void {
    if (!data) {
      if (this.elliottOscSeries) {
        for (const x of Object.values(this.elliottOscSeries)) this.chart.removeSeries(x);
        this.elliottOscSeries = null; this.layoutPanes();
      }
      return;
    }
    if (!this.elliottOscSeries) {
      const pane = this.chart.panes().length;
      const osc = this.chart.addSeries(HistogramSeries, { priceFormat: PRICE_FMT, priceLineVisible: false, lastValueVisible: true, title: "EO 5/35" }, pane);
      const band = { lineWidth: 1 as const, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
      const up = this.chart.addSeries(LineSeries, { priceFormat: PRICE_FMT, ...band, color: rgba(GQ_COLORS.bull, 0.55) }, pane);
      const lo = this.chart.addSeries(LineSeries, { priceFormat: PRICE_FMT, ...band, color: rgba(GQ_COLORS.bear, 0.55) }, pane);
      this.elliottOscSeries = { osc, up, lo };
      this.layoutPanes();
    }
    data = this.onCandles(data);
    this.elliottOscSeries.osc.setData(data.map((d) => ({
      time: toTime(d.date), value: d.osc,
      color: d.osc >= 0 ? rgba(GQ_COLORS.bull, d.up > 0 && d.osc > d.up ? 0.9 : 0.35) : rgba(GQ_COLORS.bear, d.lo < 0 && d.osc < d.lo ? 0.9 : 0.35),
    })));
    this.elliottOscSeries.up.setData(data.map((d) => ({ time: toTime(d.date), value: d.up })));
    this.elliottOscSeries.lo.setData(data.map((d) => ({ time: toTime(d.date), value: d.lo })));
  }

  /**
   * Nhóm đường phủ trên pane giá: `group` (VD "ma" / "ichi") -> các đường {id, màu, giá trị theo nến}. null = gỡ cả nhóm.
   * Giá trị null = khoảng trống (chưa đủ dữ liệu), không nối qua.
   */
  setOverlayLines(group: string, lines: { id: string; color: string; width?: 1 | 2; dashed?: boolean; dots?: boolean; values: (number | null)[] }[] | null): void {
    const prefix = `${group}:`;
    const keep = new Set((lines ?? []).map((l) => prefix + l.id));
    for (const [k, s] of this.overlayLines) if (k.startsWith(prefix) && !keep.has(k)) { this.chart.removeSeries(s); this.overlayLines.delete(k); }
    for (const l of lines ?? []) {
      const k = prefix + l.id;
      let s = this.overlayLines.get(k);
      if (!s) {
        s = this.chart.addSeries(LineSeries, { priceFormat: this.pricePf, color: l.color, lineWidth: l.width ?? 1, lineStyle: l.dashed ? LineStyle.Dotted : LineStyle.Solid,
          priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
          // T-150 (C6): `dots` = chỉ chấm tại điểm có giá trị (Fractals), không nối đường. Không truyền -> y như trước.
          ...(l.dots ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 3 } : {}) }, 0);
        this.overlayLines.set(k, s);
      } else if (isStudyId(group)) this.setBaseColor(s, l.color);
      s.setData(this.currentBars.map((b, i) => (l.values[i] == null ? { time: toTime(b.date) } : { time: toTime(b.date), value: l.values[i] as number })));
    }
    this.restyle();
  }

  /** R4 — pane MACD: histogram (đậm khi tăng dần, nhạt khi giảm dần) + đường MACD + Signal. null = gỡ pane. */
  setMacdPane(data: { date: string; macd: number | null; signal: number | null; hist: number | null }[] | null): void {
    if (!data) {
      if (this.macdSeries) { for (const x of Object.values(this.macdSeries)) this.chart.removeSeries(x); this.macdSeries = null; this.layoutPanes(); }
      return;
    }
    if (!this.macdSeries) {
      const pane = this.chart.panes().length;
      const hist = this.chart.addSeries(HistogramSeries, { priceFormat: PRICE_FMT, priceLineVisible: false, lastValueVisible: false }, pane);
      const line = { lineWidth: 1 as const, priceLineVisible: false, lastValueVisible: true };
      // TA-T2 (Q2): màu MACD / Signal mặc định TradingView.
      const macd = this.chart.addSeries(LineSeries, { priceFormat: PRICE_FMT, ...line, color: TV_STYLE.macd.macd }, pane);
      const signal = this.chart.addSeries(LineSeries, { priceFormat: PRICE_FMT, ...line, color: TV_STYLE.macd.signal }, pane);
      this.macdSeries = { hist, macd, signal };
      this.layoutPanes();
      this.restyle();
    }
    data = this.onCandles(data);
    let prev: number | null = null;
    this.macdSeries.hist.setData(data.map((d) => {
      if (d.hist == null) return { time: toTime(d.date) };
      // TA-T2: histogram 4 sắc độ như TradingView (dương tăng / dương giảm / âm giảm / âm tăng), màu dự án (Q1).
      const color = macdHistColor(d.hist, prev);
      prev = d.hist;
      return { time: toTime(d.date), value: d.hist, color };
    }));
    this.macdSeries.macd.setData(data.map((d) => (d.macd == null ? { time: toTime(d.date) } : { time: toTime(d.date), value: d.macd })));
    this.macdSeries.signal.setData(data.map((d) => (d.signal == null ? { time: toTime(d.date) } : { time: toTime(d.date), value: d.signal })));
  }

  /** TA-T4 — pane chỉ báo dạng đường (Stochastic, Stoch RSI, ATR, OBV, MFI). null = gỡ pane. Chỉ vẽ giá trị đã tính sẵn. */
  setOscPane(kind: OscKind | StudyId, spec: OscSpec | null): void {
    let cur = this.osc.get(kind);
    if (!spec) {
      if (cur) { for (const s of cur.series) this.chart.removeSeries(s); if (cur.band) this.chart.removeSeries(cur.band); this.osc.delete(kind); this.layoutPanes(); }
      return;
    }
    if (!cur) {
      const pane = this.chart.panes().length;
      const fmt = spec.format === "volume" ? VOLUME_FMT : spec.format === "price" ? this.pricePf : PRICE_FMT;
      const clear = "rgba(0,0,0,0)";
      const band = spec.band ? this.chart.addSeries(BaselineSeries, { priceFormat: fmt, baseValue: { type: "price", price: spec.band.lo },
        topLineColor: clear, bottomLineColor: clear, topFillColor1: spec.band.color, topFillColor2: spec.band.color, bottomFillColor1: clear, bottomFillColor2: clear,
        lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, pane) : null;
      const series = spec.lines.map((l) => this.chart.addSeries(LineSeries, { priceFormat: fmt, color: l.color, lineWidth: l.width ?? 1, priceLineVisible: false, lastValueVisible: true }, pane));
      for (const lv of spec.levels ?? []) series[0].createPriceLine({ price: lv.price, color: rgba(TV_STYLE.rsi.level, lv.dotted ? 0.5 : 0.9), lineStyle: lv.dotted ? LineStyle.Dotted : LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" });
      cur = { series, band };
      this.osc.set(kind, cur);
      this.layoutPanes();
      this.restyle();
    } else if (isStudyId(kind)) {
      // T-151: bản thêm đổi màu -> áp lên series đang có (trước đây giữ màu lúc tạo tới khi tải lại).
      spec.lines.forEach((l, j) => { if (cur!.series[j]) this.setBaseColor(cur!.series[j], l.color); });
      this.restyle();
    }
    const idx = spec.dates.map((d, i) => [d, i] as const).filter(([d]) => this.currentDates.has(d));
    cur.series.forEach((s, j) => s.setData(idx.map(([d, i]) => { const v = spec.lines[j]?.values[i]; return v == null ? { time: toTime(d) } : { time: toTime(d), value: v }; })));
    if (cur.band && spec.band) cur.band.setData(idx.map(([d]) => ({ time: toTime(d), value: spec.band!.hi })));
  }
  /** TA-T4 — Parabolic SAR: chấm trên pane giá (dưới nến khi tăng, trên nến khi giảm). null = gỡ. */
  setPsar(data: { date: string; value: number | null }[] | null): void {
    if (!data) { if (this.psarSeries) { this.chart.removeSeries(this.psarSeries); this.psarSeries = null; } return; }
    if (!this.psarSeries) this.psarSeries = this.chart.addSeries(LineSeries, { priceFormat: this.pricePf, color: TV_STYLE.psar, lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.5,
      priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, 0);
    this.restyle();
    this.psarSeries.setData(this.onCandles(data).map((d) => (d.value == null ? { time: toTime(d.date) } : { time: toTime(d.date), value: d.value })));
  }

  /** R4 — pane ADX (trắng) + +DI (xanh) / −DI (đỏ), vạch 25 = ngưỡng xu hướng (quy ước Wilder). null = gỡ pane. */
  setAdxPane(data: { date: string; adx: number | null; plus: number | null; minus: number | null }[] | null): void {
    if (!data) {
      if (this.adxSeries) { for (const x of Object.values(this.adxSeries)) this.chart.removeSeries(x); this.adxSeries = null; this.adxLine = null; this.layoutPanes(); }
      return;
    }
    if (!this.adxSeries) {
      const pane = this.chart.panes().length;
      const line = { lineWidth: 1 as const, priceLineVisible: false, lastValueVisible: true };
      // TA-T2 (Q2): màu DMI mặc định TradingView — ADX hồng đậm, +DI xanh dương, −DI cam.
      const adx = this.chart.addSeries(LineSeries, { priceFormat: PRICE_FMT, ...line, color: TV_STYLE.dmi.adx, lineWidth: 2 }, pane);
      const plus = this.chart.addSeries(LineSeries, { priceFormat: PRICE_FMT, ...line, color: TV_STYLE.dmi.plus }, pane);
      const minus = this.chart.addSeries(LineSeries, { priceFormat: PRICE_FMT, ...line, color: TV_STYLE.dmi.minus }, pane);
      this.adxSeries = { adx, plus, minus };
      this.setAdxLevel(this.adxLevel);
      this.layoutPanes();
      this.restyle();
    }
    data = this.onCandles(data);
    const pick = (k: "adx" | "plus" | "minus") => data!.map((d) => (d[k] == null ? { time: toTime(d.date) } : { time: toTime(d.date), value: d[k] as number }));
    this.adxSeries.adx.setData(pick("adx"));
    this.adxSeries.plus.setData(pick("plus"));
    this.adxSeries.minus.setData(pick("minus"));
  }

  // ---- T-292 (cờ taTimeEvents): pane "Thời điểm và sự kiện" — series rỗng chỉ để giữ chỗ, mọi thứ do primitive vẽ theo vị trí nến ----
  private timeLanes: { series: ISeriesApi<"Line">; prims: ReturnType<typeof lanePrimitives>; scene: LaneScene } | null = null;
  setTimeLanes(scene: LaneScene | null): void {
    if (this.gone) return;
    if (!scene) {
      if (this.timeLanes) { this.candleSeries.detachPrimitive(this.timeLanes.prims.price); this.chart.removeSeries(this.timeLanes.series); this.timeLanes = null; this.layoutPanes(); }
      return;
    }
    if (this.timeLanes) {
      const before = this.lanesFit(); this.timeLanes.scene = scene;
      if (this.lanesFit() !== before) this.fitLanes();
    } else {
      const series = this.chart.addSeries(LineSeries, { priceScaleId: "", priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, this.chart.panes().length);
      const prims = lanePrimitives(() => this.timeLanes?.scene ?? null);
      this.timeLanes = { series, prims, scene };
      series.attachPrimitive(prims.lanes); this.candleSeries.attachPrimitive(prims.price);
      this.layoutPanes();
    }
    this.timeLanes.prims.lanes.update(); this.timeLanes.prims.price.update();
  }
  // ---- T-308: pane làn không cao hơn nội dung; phần dư trả cho pane giá. Chỉ áp cho bản không có bảng (scene.v2). ----
  private lanesCap: { raw: number; set: number } | null = null;
  private layoutCbs = new Set<() => void>();
  /** Báo khi chiều cao pane vừa được chỉnh lại (gọi sau khi thư viện dựng xong bố cục). */
  onPaneLayout(cb: () => void): () => void { this.layoutCbs.add(cb); return () => { this.layoutCbs.delete(cb); }; }
  private lanesFit(): number | null { const s = this.timeLanes?.scene; return s?.v2 ? fitOf(s) : null; }
  fitLanes(): void {
    const want = this.lanesFit(), info = want == null ? undefined : this.paneLayout().find((p) => p.kind === "timeEvents");
    if (this.gone || want == null || !info || this.paneTools?.max || this.paneTools?.collapsed.includes("timeEvents")) { this.lanesCap = null; return; }
    const panes = this.chart.panes(), total = panes.reduce((a, p) => a + p.getStretchFactor(), 0) || 1, lane = panes[info.index], cur = lane.getStretchFactor() / total;
    const room = this.container.clientHeight - this.chart.timeScale().height() - (panes.length - 1); if (!(room > want)) return;
    // Tỷ lệ khác mức mình đã đặt nghĩa là người dùng vừa kéo hoặc bố cục vừa dựng lại: lấy tỷ lệ mới làm gốc.
    const raw = this.lanesCap && Math.abs(cur - this.lanesCap.set) < 1e-3 ? this.lanesCap.raw : Math.min(cur, Math.max(0.3, want / room)), set = Math.min(raw, want / room);
    this.lanesCap = set < raw ? { raw, set } : null;
    if (Math.abs(set - cur) < 1e-4) return;
    panes[0].setStretchFactor(panes[0].getStretchFactor() + (cur - set) * total); lane.setStretchFactor(set * total);
    for (const ms of [30, 200]) setTimeout(() => { if (!this.gone) this.layoutCbs.forEach((f) => f()); }, ms);
  }
  /**
   * Phiên dưới con trỏ, kể cả vùng tương lai chưa có nến (null = con trỏ rời chart). `picked` = người dùng bấm / chạm; `anyPane` = false thì chỉ nhận bấm trong pane làn
   * (bấm chart giá là việc của công cụ vẽ). `ahead` = số nến sau nến cuối: ngày tương lai ở đây suy theo lễ quy tắc, bên nhận có lịch thật thì tự tính lại.
   */
  onSession(cb: (date: string | null, picked: boolean, ahead?: number, inLanes?: boolean) => void, anyPane = true): () => void {
    const at = (p: MouseEventParams<Time>) => (p.point ? this.pixelToDate(p.point.x) : null);
    const ahead = (p: MouseEventParams<Time>) => { const l = p.point ? this.chart.timeScale().coordinateToLogical(p.point.x) : null; return l === null ? 0 : Math.max(0, Math.round(l) - this.currentBars.length + 1); };
    const move = (p: MouseEventParams<Time>) => { if (p.sourceEvent || !p.point) cb(at(p), false, ahead(p)); };
    const click = (p: MouseEventParams<Time>) => { const inLanes = p.paneIndex != null && p.paneIndex === this.timeLanes?.series.getPane().paneIndex(); if (!anyPane && !inLanes) return; const d = at(p); if (d) cb(d, true, ahead(p), inLanes); };
    this.chart.subscribeCrosshairMove(move); this.chart.subscribeClick(click);
    return () => { if (!this.gone) { this.chart.unsubscribeCrosshairMove(move); this.chart.unsubscribeClick(click); } };
  }

  private volumePoint(b: OhlcvBar) {
    return { time: toTime(b.date), value: b.volume, color: this.vsResult ? volumeColorSmart(b.close >= b.open) : volumeColor(b.close >= b.open) };
  }
  private fillVolume(): void {
    this.volumeSeries?.setData(this.currentBars.map((b) => this.volumePoint(b)));
  }

  private fillRsi(): void {
    const rsi = this.rsiValues;
    this.rsiSeries?.setData(this.currentBars.map((b, i) => (rsi[i] == null ? { time: toTime(b.date) } : { time: toTime(b.date), value: rsi[i] as number })));
    this.rsiBand?.setData(this.currentBars.map((b) => ({ time: toTime(b.date), value: this.rsiLevels[0] })));
  }

  // ---- TA-T7 (D5): điện thoại — tối đa `max` pane chỉ báo mở; pane khác gập còn dải mỏng, chọn pane mở bằng thanh chip ----
  private compact: { max: number; open: PaneKind[] } | null = null;
  setCompactPanes(c: { max: number; open: PaneKind[] } | null): void { this.compact = c; this.layoutPanes(); }
  /** Pane chỉ báo hiện có + đang mở hay gập (null = không ở chế độ gọn hoặc không quá `max` pane). */
  compactPanes(): { kind: PaneKind; open: boolean }[] | null {
    const c = this.compact;
    if (!c) return null;
    const subs = this.paneLayout().filter((x) => x.kind !== "price");
    if (subs.length <= c.max) return null;
    const open = this.compactOpen(subs.map((x) => x.kind), c);
    return subs.map((x) => ({ kind: x.kind, open: open.has(x.kind) }));
  }
  private compactOpen(kinds: PaneKind[], c: { max: number; open: PaneKind[] }): Set<PaneKind> {
    const open = new Set(c.open.filter((k) => kinds.includes(k)).slice(-c.max));
    for (const k of kinds) { if (open.size >= c.max) break; open.add(k); }
    return open;
  }

  // ---- T-145 (Chart Pro C3, cờ taPaneTools): thứ tự pane, thu gọn, phóng to — null = tắt (bố cục y như trước) ----
  private paneTools: { order: PaneKind[]; collapsed: PaneKind[]; max: PaneKind | null } | null = null;
  setPaneTools(t: { order: PaneKind[]; collapsed: PaneKind[]; max: PaneKind | null } | null): void {
    if (!t && !this.paneTools) return;
    this.paneTools = t;
    this.layoutPanes();
  }
  /** Xếp pane chỉ báo theo `order` (loại chưa có trong order giữ thứ tự hiện tại, đứng sau). Pane giá luôn ở trên cùng. */
  private reorderPanes(order: PaneKind[]): void {
    const rank = (k: PaneKind) => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
    for (let guard = 0; guard < 40; guard++) {
      const subs = this.paneLayout().filter((x) => x.kind !== "price");
      const j = subs.findIndex((x, i) => i > 0 && rank(subs[i - 1].kind) > rank(x.kind));
      if (j < 0) return;
      this.chart.swapPanes(subs[j - 1].index, subs[j].index);
    }
  }
  private layoutPanes(): void { this.lanesCap = null; this.layoutPanesTools(); this.fitLanes(); }
  private layoutPanesTools(): void {
    const t = this.compact ? null : this.paneTools;
    if (t?.order.length) this.reorderPanes(t.order);
    this.layoutPanesBase();
    if (!t || (!t.max && !t.collapsed.length)) return;
    const panes = this.chart.panes(), info = this.paneLayout();
    const total = panes.reduce((a, p) => a + p.getStretchFactor(), 0) || 1, strip = 0.035 * total;
    const max = t.max && info.some((p) => p.kind === t.max) ? t.max : null;
    for (const p of info) {
      if (max) panes[p.index].setStretchFactor(p.kind === max ? total : strip);
      else if (p.kind !== "price" && t.collapsed.includes(p.kind)) panes[p.index].setStretchFactor(strip);
    }
    this.container.dataset.paneMax = max ?? "";
  }
  private layoutPanesBase(): void {
    const panes = this.chart.panes();
    this.container.dataset.panes = String(panes.length);
    if (this.compact && panes.length - 1 > this.compact.max) {
      const subs = this.paneLayout().filter((x) => x.kind !== "price");
      const open = this.compactOpen(subs.map((x) => x.kind), this.compact);
      const strip = 0.035, nGap = subs.length - open.size, mainC = 0.6, rest = Math.max(0.1, 1 - mainC - strip * nGap);
      panes[0]?.setStretchFactor(mainC);
      subs.forEach((x) => panes[x.index]?.setStretchFactor(open.has(x.kind) ? rest / open.size : strip));
      this.container.dataset.collapsedPanes = subs.filter((x) => !open.has(x.kind)).map((x) => x.kind).join(",");
      return;
    }
    delete this.container.dataset.collapsedPanes;
    // Pane giá luôn chiếm phần lớn; các pane chỉ báo chia đều phần còn lại.
    // Pha A (03/12/2026): tỷ trọng 4 : 1 (giá : mỗi pane chỉ báo), giá giữ tối thiểu 60% — 1 pane 80%, 2 pane 67%, từ 3 pane 60% (trước 78/66/58%).
    const nSub = panes.length - 1;
    // T-330: pane KL thông minh nặng gấp đôi pane chỉ báo thường.
    const smart = this.vsResult ? this.volumeSeries?.getPane().paneIndex() : undefined;
    const weight = (i: number) => (i === smart ? 2 : 1), total = nSub + (smart ? 1 : 0);
    const main = nSub === 0 ? 1 : Math.max(0.6, 4 / (4 + total));
    // SC2: tỷ lệ người dùng đã lưu (theo loại pane) thắng tỷ lệ mặc định; pane giá giữ tối thiểu 40%.
    const info = panes.length > 1 ? this.paneLayout() : [];
    // T-330: pane KL thông minh không thấp hơn 22% dù bố cục đã lưu đặt thấp (chỉ lúc dựng bố cục; vẫn kéo tay được).
    const custom = info.filter((p) => p.kind !== "price").map((p) => {
      const saved = this.savedStretch[p.kind];
      return saved != null && smart !== undefined && p.kind === "volume" ? Math.max(saved, 0.22) : saved;
    });
    if (custom.length && custom.every((x) => x != null)) {
      const sum = Math.min(0.6, custom.reduce((a, b) => a + (b as number), 0));
      const scale = sum / custom.reduce((a, b) => a + (b as number), 0);
      panes[0]?.setStretchFactor(1 - sum);
      info.filter((p) => p.kind !== "price").forEach((p, k) => panes[p.index].setStretchFactor((custom[k] as number) * scale));
      return;
    }
    panes[0]?.setStretchFactor(main);
    for (let i = 1; i < panes.length; i++) panes[i].setStretchFactor(((1 - main) * weight(i)) / total);
  }

  // ---- Bàn phím: dịch chuyển/zoom qua API thời gian của thư viện -> mọi series, marker, lớp phủ di chuyển cùng nến ----
  /** Dịch khung nhìn `bars` nến (âm = về quá khứ). */
  panBars(bars: number): void {
    const ts = this.chart.timeScale();
    const r = ts.getVisibleLogicalRange();
    if (r) ts.setVisibleLogicalRange({ from: r.from + bars, to: r.to + bars });
  }
  /** Zoom quanh nến cuối khung nhìn (factor < 1 = phóng to). */
  zoom(factor: number): void {
    const ts = this.chart.timeScale();
    const r = ts.getVisibleLogicalRange();
    if (!r) return;
    const width = Math.min(Math.max((r.to - r.from) * factor, 20), Math.max(40, this.currentBars.length + 20));
    ts.setVisibleLogicalRange({ from: r.to - width, to: r.to });
  }
  goToStart(): void {
    const ts = this.chart.timeScale();
    const r = ts.getVisibleLogicalRange();
    const width = r ? r.to - r.from : DEFAULT_VISIBLE_BARS;
    ts.setVisibleLogicalRange({ from: -3, to: width - 3 });
  }
  goToEnd(): void {
    const r = this.labelPx ? this.visibleLogicalRange() : null;
    if (r) this.chart.timeScale().scrollToPosition(this.roomIn(r.to - r.from), true); else this.chart.timeScale().scrollToRealTime();
  }
  visibleLogicalRange(): { from: number; to: number } | null { return this.chart.timeScale().getVisibleLogicalRange(); }

  setMarkers(markers: ChartMarkerInput[]): void {
    const sorted = [...markers].sort((a, b) => a.time.localeCompare(b.time));
    this.markers.setMarkers(sorted.map((m): SeriesMarker<Time> => ({
      time: toTime(m.time), position: m.position, color: m.color, shape: m.shape, text: m.text,
    })));
  }

  setScene(scene: Scene): void {
    if (this.hiLo) this.hiLo.plate = Boolean(scene.keepClear);
    this.overlay.setScene(scene);
  }

  private drawLayer: DrawLayer | null = null;
  /** T-249: lớp hình vẽ của người dùng (nét trắng), nằm trên mọi lớp phân tích. null = gỡ lớp, hình trở về lớp phủ chung như cũ. */
  setDrawScene(s: DrawScene | null): void {
    if (this.gone) return;
    if (!s) { if (this.drawLayer) { this.candleSeries.detachPrimitive(this.drawLayer); this.drawLayer = null; } return; }
    if (!this.drawLayer) {
      this.drawLayer = new DrawLayer();
      this.drawLayer.setDates(this.currentBars.map((b) => b.date));
      this.candleSeries.attachPrimitive(this.drawLayer);
    }
    this.drawLayer.setDrawing(s);
  }

  private levelLines: IPriceLine[] = [];
  /** Thang mức giá ở trục phải (priceLine của thư viện — ghim theo giá, tự theo zoom/pan). [] = gỡ hết. */
  setPriceLevels(levels: { price: number; color: string; title: string; /** false = chỉ nhãn trục, không kẻ đường suốt biểu đồ (lớp vẽ đã có đường). */ lineVisible?: boolean }[]): void {
    for (const l of this.levelLines) this.candleSeries.removePriceLine(l);
    this.levelLines = levels.filter((l) => Number.isFinite(l.price)).map((l) => this.candleSeries.createPriceLine({
      price: l.price, color: l.color, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: l.title, ...(l.lineVisible === false ? { lineVisible: false } : {}),
    }));
    this.container.dataset.priceLevels = String(this.levelLines.length);
  }

  /** Khoảng trống bên phải nến cuối (số nến) — mở rộng khi vẽ vùng tương lai (nón dự báo, kịch bản). */
  /**
   * Chỗ trống bên phải (nến) cho đường tương lai. A4 (C-01): đặt lại tuỳ chọn này làm thư viện kéo khung nhìn về mép phải — trước đây
   * bị gọi mỗi lần nến / scene đổi nên người dùng đang xem quá khứ bị giật về. Giờ chỉ áp khi giá trị đổi, và giữ nguyên khung nhìn
   * nếu người dùng không ở mép phải.
   */
  private rightOffset = MIN_RIGHT_OFFSET;
  setRightOffset(bars: number): void {
    if (bars === this.rightOffset && !this.roomReleased) return;
    // Chỉ trả lề cũ khi lúc bật đang xem ở mép phải (cùng ngưỡng "atRight") và không lớp nào khác xin thêm chỗ.
    const gap = this.roomReleased && bars <= MIN_RIGHT_OFFSET && this.gapBeforeRoom != null && this.gapBeforeRoom >= -1 ? this.gapBeforeRoom : null;
    if (this.roomReleased) this.gapBeforeRoom = null;
    this.roomReleased = false;
    const ts = this.chart.timeScale();
    const r = ts.getVisibleLogicalRange();
    const atRight = !r || r.to >= this.currentBars.length - 2;
    this.rightOffset = bars;
    this.chart.applyOptions({ timeScale: { rightOffset: bars } });
    if (!atRight && r) ts.setVisibleLogicalRange(r);
    else if (gap != null && r) { const to = this.currentBars.length - 1 + gap; ts.setVisibleLogicalRange({ from: to - (r.to - r.from), to }); }
  }

  // ---- TA-T3: kiểu biểu đồ · thang giá · KL chồng lên giá ----
  /** Đổi kiểu biểu đồ. Nến gốc luôn giữ dữ liệu thật (chủ của lớp phủ, marker, crosshair); kiểu khác nến vẽ bằng series riêng. */
  setChartType(t: ChartType): void {
    if (t === this.chartType) return;
    this.chartType = t;
    if (this.display) { this.chart.removeSeries(this.display); this.display = null; }
    for (const h of this.halos) this.chart.removeSeries(h);
    this.halos = [];
    const hidden = t !== "candle" && t !== "hollow";
    this.candleSeries.applyOptions(hidden
      ? { upColor: CLEAR, downColor: CLEAR, borderUpColor: CLEAR, borderDownColor: CLEAR, wickUpColor: CLEAR, wickDownColor: CLEAR }
      : { upColor: t === "hollow" ? CLEAR : CANDLE_UP, downColor: CANDLE_DOWN, borderUpColor: CANDLE_UP, borderDownColor: CANDLE_DOWN, wickUpColor: CANDLE_UP, wickDownColor: CANDLE_DOWN });
    const base = { priceFormat: this.pricePf, priceLineVisible: false, lastValueVisible: false };
    if (t === "heikin") this.display = this.chart.addSeries(CandlestickSeries, { ...base, upColor: CANDLE_UP, downColor: CANDLE_DOWN, borderUpColor: CANDLE_UP, borderDownColor: CANDLE_DOWN, wickUpColor: CANDLE_UP, wickDownColor: CANDLE_DOWN }, 0);
    else if (t === "bar") this.display = this.chart.addSeries(BarSeries, { ...base, upColor: CANDLE_UP, downColor: CANDLE_DOWN, thinBars: false }, 0);
    else if ((t === "line" || t === "area") && this.glass) {
      // Kính tối: quầng (thêm trước → vẽ dưới) + đường trắng; nút crosshair & điểm cuối tâm tối viền trắng, điểm cuối nhấp nháy nhẹ.
      for (const h of GLASS.halos) this.halos.push(this.chart.addSeries(LineSeries, { ...base, color: h.color, lineWidth: h.width as never, crosshairMarkerVisible: false }, 0));
      const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const node = { crosshairMarkerRadius: GLASS.node.radius, crosshairMarkerBorderColor: GLASS.node.border, crosshairMarkerBackgroundColor: GLASS.node.fill, crosshairMarkerBorderWidth: GLASS.node.width,
        lastPriceAnimation: reduce ? LastPriceAnimationMode.Disabled : LastPriceAnimationMode.Continuous };
      this.display = t === "line"
        ? this.chart.addSeries(LineSeries, { ...base, ...node, color: GLASS.line, lineWidth: 2 }, 0)
        : this.chart.addSeries(AreaSeries, { ...base, ...node, lineColor: GLASS.line, topColor: GLASS.areaTop, bottomColor: GLASS.areaBottom, lineWidth: 2 }, 0);
    }
    else if (t === "line") this.display = this.chart.addSeries(LineSeries, { ...base, color: LINE_BLUE, lineWidth: 2 }, 0);
    else if (t === "area") this.display = this.chart.addSeries(AreaSeries, { ...base, lineColor: LINE_BLUE, topColor: "rgba(41,98,255,0.28)", bottomColor: "rgba(41,98,255,0.04)", lineWidth: 2 }, 0);
    else if (t === "baseline") this.display = this.chart.addSeries(BaselineSeries, { ...base, topLineColor: CANDLE_UP, bottomLineColor: CANDLE_DOWN,
      topFillColor1: "rgba(52,211,153,0.28)", topFillColor2: "rgba(52,211,153,0.04)", bottomFillColor1: "rgba(251,113,133,0.04)", bottomFillColor2: "rgba(251,113,133,0.28)", lineWidth: 2 }, 0);
    this.fillDisplay(false);
    this.paintLast();
    this.container.dataset.chartType = t;
  }
  getChartType(): ChartType { return this.chartType; }
  /** Nạp dữ liệu cho series hiển thị (đủ, hoặc chỉ từ nến `from` khi nến đang chạy). */
  private fillDisplay(tail: boolean, from = 0): void {
    const d = this.display, bars = this.currentBars;
    if (!d || !bars.length) return;
    const t = this.chartType;
    const ha = t === "heikin" ? heikinAshi(bars) : null;
    const point = (i: number) => {
      const b = bars[i], time = toTime(b.date);
      if (t === "heikin") return { time, ...ha![i] };
      if (t === "bar") return { time, open: b.open, high: b.high, low: b.low, close: b.close };
      return { time, value: b.close };
    };
    if (t === "baseline") {
      // Đường nền 50% như TradingView: giữa đáy thấp nhất và đỉnh cao nhất của dữ liệu.
      let hi = -Infinity, lo = Infinity;
      for (const b of bars) { if (b.high > hi) hi = b.high; if (b.low < lo) lo = b.low; }
      (d as ISeriesApi<"Baseline">).applyOptions({ baseValue: { type: "price", price: (hi + lo) / 2 } });
    }
    const all = [d, ...this.halos] as ISeriesApi<"Line">[];
    if (tail) { for (let i = Math.max(0, from); i < bars.length; i++) for (const s of all) s.update(point(i) as never); return; }
    const data = bars.map((_, i) => point(i));
    for (const s of all) s.setData(data as never);
  }
  /** Thang giá của pane giá: thường · log · % · chỉ số 100; tuỳ chọn đảo ngược. */
  setScaleMode(mode: ScaleMode, inverted = this.inverted): void {
    this.scaleMode = mode; this.inverted = inverted;
    const m = mode === "log" ? PriceScaleMode.Logarithmic : mode === "percent" ? PriceScaleMode.Percentage : mode === "indexed" ? PriceScaleMode.IndexedTo100 : PriceScaleMode.Normal;
    this.candleSeries.priceScale().applyOptions({ mode: m, invertScale: inverted });
    this.container.dataset.scaleMode = mode;
  }
  getScaleMode(): { mode: ScaleMode; inverted: boolean } { return { mode: this.scaleMode, inverted: this.inverted }; }
  /** Q3: KL chồng ở đáy pane giá (true) hay pane riêng (false). Có hiệu lực ngay nếu lớp KL đang bật. */
  // ---- VOL-SMART (T-330): khối lượng thông minh, chỉ trong pane KL riêng. null = gỡ, trả cột về màu thường. ----
  private vsResult: VsResult | null = null;
  private vsPrim: { series: ISeriesApi<"Histogram">; prim: VolumeSmartPrimitive } | null = null;
  setVolumeSmart(result: VsResult | null): void {
    const was = this.vsResult !== null;
    this.vsResult = result && !this.volumeOverlay ? result : null;
    const changed = was !== (this.vsResult !== null);
    if (changed) this.fillVolume();
    this.syncVolumeSmart();
    // Chừa chỗ cho dòng trạng thái phía trên cột, và cho pane KL cao hơn pane khác.
    if (changed && !this.volumeOverlay) { this.volumeSeries?.priceScale().applyOptions({ scaleMargins: { top: this.vsResult ? 0 : 0.2, bottom: this.vsResult ? 0 : 0.1 } }); this.layoutPanes(); }
  }
  private syncVolumeSmart(): void {
    const s = this.volumeSeries;
    if (this.vsPrim && (this.vsPrim.series !== s || !this.vsResult)) {
      if (this.vsPrim.series === s) s.detachPrimitive(this.vsPrim.prim);
      this.vsPrim = null;
    }
    if (!s || !this.vsResult) return;
    if (!this.vsPrim) { this.vsPrim = { series: s, prim: new VolumeSmartPrimitive() }; s.attachPrimitive(this.vsPrim.prim); }
    this.vsPrim.prim.set(this.vsResult, this.vsResult.bars.map((b) => toTime(b.date)));
  }

  setVolumeOverlay(on: boolean): void {
    if (on === this.volumeOverlay) return;
    this.volumeOverlay = on;
    if (this.volumeSeries) { this.setVolumeVisible(false); this.setVolumeVisible(true); }
  }

  /** Khung intraday: hiện giờ:phút trên trục thời gian. */
  setTimeVisible(on: boolean): void { this.intraday = on; this.chart.applyOptions({ timeScale: { timeVisible: on, secondsVisible: false } }); }

  resize(width: number, height: number): void { this.chart.resize(width, height); if (this.timeLanes) this.fitLanes(); }

  /** Tạm khoá kéo/zoom của biểu đồ khi đang vẽ (chuột hoặc cảm ứng). */
  setInteractionLocked(locked: boolean, keepZoom = false): void {
    // T-252: bộ vẽ mới nhận hết thao tác kéo nên chỉ cần tắt kéo; con lăn và chụm hai ngón vẫn chạy như khi không vẽ.
    if (locked && keepZoom) {
      this.chart.applyOptions({ handleScroll: { mouseWheel: true, pressedMouseMove: false, horzTouchDrag: false, vertTouchDrag: false }, handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true, axisDoubleClickReset: true } });
      return;
    }
    this.chart.applyOptions({ handleScroll: !locked, handleScale: !locked });
  }

  /** Vị trí con trỏ (clientX/Y) -> toạ độ miền trên pane giá; null nếu ngoài pane giá. */
  clientToDomain(clientX: number, clientY: number): { date: string; price: number } | null {
    const rect = this.container.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const pane = this.chart.paneSize(0);
    if (x < 0 || y < 0 || x > pane.width || y > pane.height) return null;
    const price = this.candleSeries.coordinateToPrice(y);
    const date = this.pixelToDate(x);
    return price === null || date === null ? null : { date, price };
  }

  /** T-250: như pixelToDate nhưng giữ phần lẻ giữa hai nến (nét vẽ tay). */
  pixelToFraction(x: number): { date: string; f?: number } | null {
    const date = this.pixelToDate(x), x0 = date === null ? null : this.overlay.x(date);
    if (date === null || x0 === null) return null;
    const next = this.overlay.xAt(date, 1), prev = this.overlay.xAt(date, -1);
    if (x >= x0) { const w = next === null ? 0 : next - x0, f = w > 0 ? Math.min(0.99, (x - x0) / w) : 0; return f > 0.01 ? { date, f: Math.round(f * 100) / 100 } : { date }; }
    const i = this.barIndexByTime.get(String(toTime(date))) ?? -1, w = prev === null ? 0 : x0 - prev;
    if (i < 1 || w <= 0) return { date };
    const f = 1 - (x0 - x) / w;
    return f > 0.01 && f < 1 ? { date: this.currentBars[i - 1].date, f: Math.round(f * 100) / 100 || 0.01 } : { date };
  }

  priceToPixel(price: number): number | null { return this.candleSeries.priceToCoordinate(price); }
  pixelToPrice(y: number): number | null { return this.candleSeries.coordinateToPrice(y); }
  timeToPixel(dateStr: string): number | null { return this.overlay.x(dateStr); }

  /** x -> ngày của nến gần nhất. Bên trái dữ liệu: kẹp về nến đầu. SN3: bên phải nến cuối -> ngày tương lai (khung ngày / tuần / tháng;
   *  nến trong ngày vẫn kẹp về nến cuối). */
  pixelToDate(x: number): string | null {
    const logical = this.chart.timeScale().coordinateToLogical(x);
    if (logical === null || !this.currentBars.length) return null;
    const n = this.currentBars.length, i = Math.max(0, Math.round(logical));
    if (i >= n) { const f = this.overlay.futureDates(); if (f.length) return f[Math.min(f.length - 1, i - n)]; }
    return this.currentBars[Math.min(n - 1, i)].date;
  }
  /** SN3: ngày tương lai sau nến cuối (để dời cả hình sang vùng trống bên phải). */
  futureDates(): readonly string[] { return this.overlay.futureDates(); }

  onVisibleRangeChange(cb: () => void): () => void {
    this.chart.timeScale().subscribeVisibleTimeRangeChange(cb);
    return () => this.chart.timeScale().unsubscribeVisibleTimeRangeChange(cb);
  }

  destroy(): void { this.gone = true; this.chart.unsubscribeCrosshairMove(this.handleCrosshair); this.crosshairCbs.clear(); this.pointerCbs.clear(); this.chart.remove(); }
}
