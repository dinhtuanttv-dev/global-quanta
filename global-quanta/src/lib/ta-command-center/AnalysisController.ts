import { DrawingManager, type DrawnPrimitive } from "./DrawingManager";
import { LayerManager, type LayerState } from "./LayerManager";
import { AIEngine, type SignalLogEntry } from "./AIEngine";
import { TimeframeController, isIntradayTf, type IntradayBar, type Timeframe } from "./TimeframeController";
// P2: mọi phép tính dùng @gq/quant-core (không look-ahead, có confirmedIndex). Các detector cũ trong ./detectors chỉ còn
// phục vụ dữ liệu Project A (convergence) và test lịch sử.
import { ENGINE_VERSION, OB_EXPIRY_BARS, type FlowMinute, type Analysis, type Dir, type EventStudyResult, type FvgState, type ObStatus, type PoolState, type VsaSignal } from "../quant-core";
import { classifyWyckoffPhase, type WyckoffResult } from "./detectors/wyckoffDetector";
import { runAnalysis } from "../quant-core/runner";
import type { PatternMatch } from "./types";
import { EventEmitter } from "./EventEmitter";
import type { OhlcvBar } from "./types";

// ---- Dạng dữ liệu cho giao diện (giữ tên trường cũ để lớp vẽ không phải đổi) ----
/** `date` = nến gốc của vùng; `confirmedDate` = nến phá cấu trúc — lần ĐẦU TIÊN biết vùng tồn tại (point-in-time). */
export interface OrderBlock { date: string; confirmedDate?: string | null; type: Dir; top: number; bottom: number; mitigated: boolean; mitigatedAt: string | null; status: ObStatus; kind: "BOS" | "CHoCH" }
export interface FairValueGap { startDate: string; endDate: string; type: Dir; top: number; bottom: number; filled: boolean; filledAt: string | null; state: FvgState; filledPct: number }
export interface BreakOfStructure { date: string; type: Dir; brokenLevel: number; displaced: boolean }
/** SM3: phá vỡ cấu trúc để vẽ đoạn MSB — từ đỉnh / đáy bị phá (pivotDate) tới nến phá (date). */
export interface MsbView { date: string; pivotDate: string; type: Dir; level: number; kind: "BOS" | "CHoCH"; displaced: boolean }
/** SM3: OB mọi trạng thái để vẽ — endDate = ngày thủng / hết hạn (null = còn hiệu lực, kéo tới mép phải). */
export interface ObMapView extends OrderBlock { endDate: string | null; broken: boolean }
export const SMC_MSB_LIMIT = 6;
export const SMC_OBMAP_LIMIT = 12;
export interface LiquidityPool { date: string; confirmedDate?: string | null; price: number; type: "EQH" | "EQL"; touches: number; state: PoolState; stateDate: string | null }
export interface PremiumDiscountZone { swingHigh: number; swingLow: number; midpoint: number; oteLow: number; oteHigh: number; currentZone: "premium" | "discount" | "equilibrium"; legDir: Dir; startDate: string }
export interface SmcTotals { obs: number; fvgs: number; bos: number; choch: number; liquidity: number; sweeps: number }

export const SMC_DISPLAY_LIMIT = { obs: 10, fvgs: 10, bos: 6, choch: 4, liquidity: 6 } as const;

interface ControllerEvents extends Record<string, unknown> {
  "log:updated": SignalLogEntry[];
  "primitives:updated": DrawnPrimitive[];
  "smc:updated": SmcState;
  "vsa:updated": VsaSignal[];
  "wyckoff:updated": WyckoffResult;
  /** `refresh`: cùng khung, chỉ dữ liệu được làm mới (nến phút mỗi 60 giây) -> chart giữ khung nhìn (A4). */
  "timeframe:changed": { timeframe: Timeframe; bars: OhlcvBar[]; refresh?: boolean };
  /** A1: lỗi phân tích (null = đã có kết quả hợp lệ). */
  "analysis:error": string | null;
}

export interface SmcState {
  obs: OrderBlock[]; fvgs: FairValueGap[]; bos: BreakOfStructure[];
  choch: BreakOfStructure[]; liquidity: LiquidityPool[]; premiumDiscount: PremiumDiscountZone | null;
  /** Liquidity Sweep gần nhất (marker) — vùng đã bị quét không còn vẽ thành đường. */
  sweeps: LiquidityPool[];
  /** Tổng số thật trên toàn bộ nến — các mảng trên chỉ là vài đối tượng CÒN HIỆU LỰC gần nhất để vẽ. */
  totals: SmcTotals;
  /** SM3: MSB gần nhất (BOS + CHoCH, tối đa 6) · OB gần nhất mọi trạng thái (tối đa 12) · đếm OB theo trạng thái trên toàn chuỗi. */
  msb: MsbView[];
  obMap: ObMapView[];
  obCounts: { active: number; mitigated: number; breaker: number; expired: number };
}

/** Danh sách đầy đủ (mọi trạng thái) cho Confluence Log — trendline/zone vẽ ở giai đoạn cũ vẫn đối chiếu được. */
export interface SmcFull { obs: OrderBlock[]; fvgs: FairValueGap[]; bos: BreakOfStructure[] }

export const EMPTY_SMC: SmcState = {
  obs: [], fvgs: [], bos: [], choch: [], liquidity: [], premiumDiscount: null, sweeps: [],
  totals: { obs: 0, fvgs: 0, bos: 0, choch: 0, liquidity: 0, sweeps: 0 },
  msb: [], obMap: [], obCounts: { active: 0, mitigated: 0, breaker: 0, expired: 0 },
};

export interface ChochBacktest { bullish: EventStudyResult; bearish: EventStudyResult; engineVersion: string }
export interface ControllerOptions { isIndex?: boolean; /** Nến ngày VN-Index (so sánh sức mạnh trong Wyckoff, chỉ khung D). */ benchmark?: OhlcvBar[] | null }

/** Ngày của nến thứ i trong chuỗi đã phân tích (để đổi confirmedIndex -> ngày xác nhận). */
type DateAt = (i: number) => string | null;
const noDate: DateAt = () => null;
const obView = (z: Analysis["orderBlocks"][number], dateAt: DateAt = noDate): OrderBlock => ({
  date: z.date, confirmedDate: dateAt(z.confirmedIndex), type: z.dir, top: z.top, bottom: z.bottom, mitigated: z.status !== "ACTIVE", mitigatedAt: z.statusDate, status: z.status, kind: z.kind,
});
const fvgView = (g: Analysis["fvgs"][number]): FairValueGap => ({
  startDate: g.startDate, endDate: g.endDate, type: g.dir, top: g.top, bottom: g.bottom,
  filled: g.state === "FILLED" || g.state === "INVERTED", filledAt: g.state === "FILLED" || g.state === "INVERTED" ? g.stateDate : null,
  state: g.state, filledPct: g.filledPct,
});
const poolView = (z: Analysis["liquidity"][number], dateAt: DateAt = noDate): LiquidityPool => ({
  date: z.date, confirmedDate: dateAt(z.confirmedIndex), price: z.level, type: z.side === "BSL" ? "EQH" : "EQL", touches: z.touches, state: z.state, stateDate: z.stateDate,
});

export function toSmcFull(a: Analysis): SmcFull {
  return {
    obs: a.orderBlocks.map((z) => obView(z)),
    fvgs: a.fvgs.map(fvgView),
    bos: a.structure.map((e) => ({ date: e.date, type: e.dir, brokenLevel: e.level, displaced: e.displaced })),
  };
}

/**
 * Ánh xạ kết quả quant-core -> dạng hiển thị. CHỈ vùng còn hiệu lực (yêu cầu 03/10: SMC quá rối, bỏ hiển thị "test"):
 * OB chưa bị test (ACTIVE), FVG còn mở (OPEN/PARTIAL), vùng thanh khoản chưa bị quét (RESTING). Tổng số giữ trong totals.
 */
export function toSmcState(a: Analysis, dateAt: DateAt = noDate): SmcState {
  const shift = (e: Analysis["structure"][number]): BreakOfStructure => ({ date: e.date, type: e.dir, brokenLevel: e.level, displaced: e.displaced });
  const bos = a.structure.filter((e) => e.kind === "BOS");
  const choch = a.structure.filter((e) => e.kind === "CHoCH");
  const dr = a.dealingRange;
  return {
    obs: a.orderBlocks.filter((z) => z.status === "ACTIVE").slice(-SMC_DISPLAY_LIMIT.obs).map((z) => obView(z, dateAt)),
    // FVG còn mở nhưng đã quá 120 phiên (cùng hạn hiệu lực với OB) không vẽ nữa — tránh các dải kéo ngang toàn biểu đồ.
    fvgs: a.fvgs.filter((g) => (g.state === "OPEN" || g.state === "PARTIAL") && a.atr.length - 1 - g.confirmedIndex <= OB_EXPIRY_BARS)
      .slice(-SMC_DISPLAY_LIMIT.fvgs).map(fvgView),
    bos: bos.slice(-SMC_DISPLAY_LIMIT.bos).map(shift),
    choch: choch.slice(-SMC_DISPLAY_LIMIT.choch).map(shift),
    liquidity: a.liquidity.filter((z) => z.state === "RESTING").slice(-SMC_DISPLAY_LIMIT.liquidity).map((z) => poolView(z, dateAt)),
    sweeps: a.liquidity.filter((z) => z.state === "SWEPT").slice(-SMC_DISPLAY_LIMIT.liquidity).map((z) => poolView(z, dateAt)),
    premiumDiscount: dr ? {
      swingHigh: dr.high, swingLow: dr.low, midpoint: dr.eq, oteLow: dr.oteLow, oteHigh: dr.oteHigh, currentZone: dr.zone, legDir: dr.legDir,
      startDate: dr.highIndex < dr.lowIndex ? dr.highDate : dr.lowDate,
    } : null,
    totals: { obs: a.counts.orderBlocks, fvgs: a.counts.fvgs, bos: a.counts.bos, choch: a.counts.choch, liquidity: a.counts.liquidity, sweeps: a.counts.sweeps },
    msb: a.structure.slice(-SMC_MSB_LIMIT).flatMap((e) => {
      const pivotDate = dateAt(e.pivotIndex);
      return pivotDate ? [{ date: e.date, pivotDate, type: e.dir, level: e.level, kind: e.kind, displaced: e.displaced }] : [];
    }),
    obMap: a.orderBlocks.slice(-SMC_OBMAP_LIMIT).map((z) => ({
      ...obView(z, dateAt),
      endDate: z.status === "BREAKER" || z.status === "EXPIRED" ? z.statusDate : null,
      broken: z.status === "BREAKER",
    })),
    obCounts: {
      active: a.orderBlocks.filter((z) => z.status === "ACTIVE").length,
      mitigated: a.orderBlocks.filter((z) => z.status === "MITIGATED").length,
      breaker: a.orderBlocks.filter((z) => z.status === "BREAKER").length,
      expired: a.orderBlocks.filter((z) => z.status === "EXPIRED").length,
    },
  };
}

export class AnalysisController {
  drawing = new DrawingManager();
  layers = new LayerManager();
  timeframeController = new TimeframeController();
  private ai = new AIEngine();
  private emitter = new EventEmitter<ControllerEvents>();

  private bars: OhlcvBar[] = [];
  private log: SignalLogEntry[] = [];
  private smcCache: SmcState = EMPTY_SMC;
  private smcFull: SmcFull = { obs: [], fvgs: [], bos: [] };
  private vsaCache: VsaSignal[] = [];
  private wyckoffCache: WyckoffResult = classifyWyckoffPhase([]);
  private chochBacktestCache: ChochBacktest | null = null;
  private analysis: Analysis | null = null;
  private options: ControllerOptions;
  private unsubscribers: (() => void)[] = [];

  constructor(dailyBars: OhlcvBar[], options: ControllerOptions = {}) {
    this.options = options;
    this.timeframeController.setDailyBars(dailyBars);
    this.bars = this.timeframeController.getBarsForCurrentTimeframe();
    this.recomputeDetectors();

    const unsubCreated = this.drawing.on("primitive:created", (primitive) => {
      this.emitter.emit("primitives:updated", this.drawing.getPrimitives());
      if (!this.layers.getState().aiDetectionMaster) return;
      const currentPrice = this.bars.length > 0 ? this.bars[this.bars.length - 1].close : 0;
      // ĐÃ SỬA: truyền thêm this.bars — cần để tính số lần "test" lại
      // Demand/Supply Zone (countZoneTests trong smcDetector.ts), giảm
      // độ tin cậy theo số lần bị test — đúng nguyên lý SMC/ICT chuẩn.
      const newEntries = this.ai.analyzeAndCrossReference(primitive, this.smcFull, this.analysis?.vsa ?? this.vsaCache, currentPrice, this.wyckoffCache, this.bars);
      this.log = [...newEntries, ...this.log].slice(0, 30);
      this.emitter.emit("log:updated", this.log);
    });

    const unsubDeleted = this.drawing.on("primitive:deleted", () => {
      this.emitter.emit("primitives:updated", this.drawing.getPrimitives());
    });

    const unsubReplaced = this.drawing.on("primitives:replaced", (list) => this.emitter.emit("primitives:updated", list));

    this.unsubscribers.push(unsubCreated, unsubDeleted, unsubReplaced);
  }

  updateDailyBars(dailyBars: OhlcvBar[], options?: ControllerOptions): void {
    if (options) this.options = { ...this.options, ...options };
    this.timeframeController.setDailyBars(dailyBars);
    this.bars = this.timeframeController.getBarsForCurrentTimeframe();
    this.recomputeDetectors();
  }

  /** Đổi chuỗi VN-Index dùng để so sánh (tải sau chuỗi của mã) -> tính lại. */
  setBenchmark(benchmark: OhlcvBar[] | null): void {
    if (this.options.benchmark === benchmark) return;
    this.options = { ...this.options, benchmark };
    this.recomputeDetectors();
  }

  /** Nến 1 phút (Gateway /ta-intraday) cho khung 1m/5m/15m/1H + Session Volume Profile. */
  setIntradayBars(bars: IntradayBar[]): void {
    this.timeframeController.setIntradayBars(bars);
    if (isIntradayTf(this.timeframeController.getTimeframe())) {
      this.bars = this.timeframeController.getBarsForCurrentTimeframe();
      this.recomputeDetectors();
      this.emitter.emit("timeframe:changed", { timeframe: this.timeframeController.getTimeframe(), bars: this.bars, refresh: true });
    }
  }
  hasIntraday(): boolean { return this.timeframeController.hasIntraday(); }
  /** T-252: nến giờ lịch sử dài cho khung 4H (Gateway /ta-hours). `[]` = bỏ (đổi mã). */
  setHourBars(bars: IntradayBar[]): void {
    this.timeframeController.setHourBars(bars);
    if (this.timeframeController.getTimeframe() !== "4H" || !bars.length) return;
    this.bars = this.timeframeController.getBarsForCurrentTimeframe();
    this.recomputeDetectors();
    this.emitter.emit("timeframe:changed", { timeframe: "4H", bars: this.bars, refresh: true });
  }
  hasHours(): boolean { return this.timeframeController.hasHours(); }

  /** P5: dòng lệnh theo phút (Gateway /ta-flow); null = không tính Order Flow (lớp đang tắt). */
  private flowMinutes: FlowMinute[] | null = null;
  setFlowMinutes(minutes: FlowMinute[] | null): void {
    this.flowMinutes = minutes;
    this.recomputeDetectors();
  }

  setTimeframe(tf: Timeframe): void {
    this.timeframeController.setTimeframe(tf);
    this.bars = this.timeframeController.getBarsForCurrentTimeframe();
    this.recomputeDetectors();
    this.emitter.emit("timeframe:changed", { timeframe: tf, bars: this.bars });
  }

  getCurrentTimeframe(): Timeframe { return this.timeframeController.getTimeframe(); }
  getCurrentBars(): OhlcvBar[] { return this.bars; }

  logPatternConfluence(pattern: PatternMatch): void {
    const layerState = this.layers.getState();
    const entry = this.ai.analyzePatternConfluence(
      pattern, this.smcFull, this.analysis?.vsa ?? this.vsaCache,
      { smc: layerState.smc, vsa: layerState.vsa, wyckoff: layerState.wyckoff, elliott: layerState.elliott },
      this.wyckoffCache
    );
    this.log = [entry, ...this.log].slice(0, 30);
    this.emitter.emit("log:updated", this.log);
  }

  private cancelPending: () => void = () => {};

  /** Tính lại trong Web Worker (không chặn giao diện); kết quả cũ bị bỏ nếu dữ liệu/khung đã đổi. */
  private recomputeDetectors(): void {
    this.cancelPending();
    const tf = this.timeframeController.getTimeframe();
    const bars1m = isIntradayTf(tf) && !(tf === "4H" && this.timeframeController.hasHours()) ? this.timeframeController.getIntradayBars() : undefined;
    const benchmark = tf === "D" && !this.options.isIndex ? this.options.benchmark ?? null : null;
    this.cancelPending = runAnalysis(this.bars, { isIndex: this.options.isIndex, bars1m, flowMinutes: this.flowMinutes ?? undefined, timeframe: tf, benchmark }, (a) => this.applyAnalysis(a), (msg) => this.failAnalysis(msg));
  }

  /** A1 (Q-05, D-09): phân tích lỗi -> xoá kết quả cũ (không hiển thị kết quả của dữ liệu trước như của dữ liệu mới) + báo lỗi. */
  private failAnalysis(message: string): void {
    this.analysis = null;
    this.smcCache = EMPTY_SMC;
    this.smcFull = { obs: [], fvgs: [], bos: [] };
    this.vsaCache = [];
    this.wyckoffCache = classifyWyckoffPhase([]);
    this.chochBacktestCache = null;
    this.analysisError = message;
    this.emitter.emit("smc:updated", this.smcCache);
    this.emitter.emit("vsa:updated", this.vsaCache);
    this.emitter.emit("wyckoff:updated", this.wyckoffCache);
    this.emitter.emit("analysis:error", message);
  }
  private analysisError: string | null = null;
  getAnalysisError(): string | null { return this.analysisError; }
  /** Thử phân tích lại (nút "Thử lại"). */
  retryAnalysis(): void { this.recomputeDetectors(); }
  onAnalysisError(h: (m: string | null) => void) { return this.emitter.on("analysis:error", h); }

  private applyAnalysis(a: Analysis): void {
    this.analysis = a;
    const bars = this.bars;
    this.smcCache = toSmcState(a, (i) => bars[i]?.date ?? null);
    this.smcFull = toSmcFull(a);
    this.vsaCache = a.vsa.slice(-8);
    this.wyckoffCache = a.wyckoff;
    // Event study trên TOÀN BỘ lịch sử: vào lệnh giá mở cửa T+1, trừ phí/thuế, so với tỷ lệ nền (quant-core/eventStudy).
    this.chochBacktestCache = { bullish: a.backtest.chochBull, bearish: a.backtest.chochBear, engineVersion: ENGINE_VERSION };
    this.emitter.emit("smc:updated", this.smcCache);
    this.emitter.emit("vsa:updated", this.vsaCache);
    this.emitter.emit("wyckoff:updated", this.wyckoffCache);
    if (this.analysisError) { this.analysisError = null; this.emitter.emit("analysis:error", null); }
  }

  /** Kết quả đầy đủ của quant-core (sweep, trạng thái FVG/OB, dealing range…) cho lớp vẽ nâng cao. */
  getAnalysis(): Analysis | null { return this.analysis; }
  getChochBacktest() { return this.chochBacktestCache; }
  getSmc() { return this.smcCache; }
  getVsa(): VsaSignal[] { return this.vsaCache; }
  getWyckoff(): WyckoffResult { return this.wyckoffCache; }
  getLog(): SignalLogEntry[] { return this.log; }
  getLayerState(): LayerState { return this.layers.getState(); }

  onLogUpdated(h: (log: SignalLogEntry[]) => void) { return this.emitter.on("log:updated", h); }
  onPrimitivesUpdated(h: (p: DrawnPrimitive[]) => void) { return this.emitter.on("primitives:updated", h); }
  onSmcUpdated(h: (s: SmcState) => void) { return this.emitter.on("smc:updated", h); }
  onVsaUpdated(h: (v: VsaSignal[]) => void) { return this.emitter.on("vsa:updated", h); }
  onWyckoffUpdated(h: (w: WyckoffResult) => void) { return this.emitter.on("wyckoff:updated", h); }
  onLayersChanged(h: (s: LayerState) => void) { return this.layers.on(h); }
  onTimeframeChanged(h: (payload: { timeframe: Timeframe; bars: OhlcvBar[]; refresh?: boolean }) => void) { return this.emitter.on("timeframe:changed", h); }

  destroy(): void { this.cancelPending(); this.unsubscribers.forEach((u) => u()); }
}
