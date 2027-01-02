import { EventEmitter } from "./EventEmitter";

export type LayerKey = "volume" | "rsi" | "macd" | "adx" | "stoch" | "stochRsi" | "atr" | "obv" | "mfi" | "psar" | "maSet" | "ichimoku" | "bollinger" | "supertrend" | "msgarch" | "vprofile" | "avwap" | "orderflow" | "foreign" | "smc" | "smcMsb" | "smcOb" | "smcObHist" | "smcObStats" | "vsa" | "wyckoff" | "corporate" | "trendline" | "demandzone" | "elliott" | "elliottAuto" | "elliottOsc" | "elliottFib" | "elliottProj" | "elliottGuide" | "elliottSub" | "elliottMine" | "elliottPro" | "elliottV4" | "wyckoffPro" | "wyckoffProFailed" | "pring" | "structure" | "cci" | "willr" | "volMa" | "priceAction" | "baseMap" | "season" | "timeEvents" | "volSmart";

export interface LayerState {
  volume: boolean; rsi: boolean;
  /** R4: pane MACD (12,26,9) và ADX + DI± (14) — đọc theo crosshair. */
  macd: boolean; adx: boolean;
  /** 25/10: bộ đường TB (EMA 21 · 50 · 100, MA 200) và Ichimoku Kinko Hyo (mây + Tenkan/Kijun/Chikou) — vẽ trên nến. */
  maSet: boolean; ichimoku: boolean;
  /** Bollinger Bands và SuperTrend, tham số chỉnh trong menu Lớp & pane. */
  bollinger: boolean; supertrend: boolean;
  /** Dải rủi ro MS-GARCH 20 phiên từ nến cuối (Gateway), chỉ khung ngày. */
  msgarch: boolean;
  vprofile: boolean; avwap: boolean; orderflow: boolean; foreign: boolean; smc: boolean; vsa: boolean; wyckoff: boolean; corporate: boolean;
  trendline: boolean; demandzone: boolean; elliott: boolean;
  /** E5: đếm sóng tự động của engine (ghim vào nến) · khung phụ Elliott Oscillator 5/35. */
  elliottAuto: boolean; elliottOsc: boolean;
  /** DW2/DW3: thang Fibonacci + đường kịch bản minh hoạ của cách đếm đang chọn. */
  elliottFib: boolean; elliottProj: boolean;
  /** DW5: kênh Base / Final / Corrective + điểm kích hoạt + giá đỉnh/đáy + thẻ mô hình. */
  elliottGuide: boolean;
  /** DW6: sóng con bậc nhỏ (i…v / a b c) + nhãn kép bậc lớn (1)/(A). */
  elliottSub: boolean;
  /** DW8: cách đếm chỉnh tay của tài khoản (phiên bản đang dùng). */
  elliottMine: boolean;
  /** EP3: chỉ báo tổng hợp "Elliott Pro" (cây sóng v3 + kịch bản có vòng đời), 3 chế độ. */
  elliottPro: boolean;
  /** EW5 (Elliott Pro v4): nhãn sóng theo bậc tuyệt đối + vô hiệu + vùng mục tiêu của engine ew-v4.2 (lịch sử dài Gateway). */
  elliottV4: boolean;
  /** Wyckoff Pro (wy-pro, lịch sử dài Gateway) — range, sự kiện, dải pha A–E; THỬ NGHIỆM · MÔ TẢ (WY-r1 không đạt), chỉ khung Ngày / Tuần. */
  wyckoffPro: boolean;
  /** Wyckoff Pro: hiện cả cấu trúc đã thất bại (mặc định ẩn, cần bật lớp wyckoffPro). */
  wyckoffProFailed: boolean;
  /** SM3 (05/12/2026, docs/smc-ob-probability): MSB (đoạn + nhãn) · Order Block (vùng + vòng tròn, KHÔNG ghi % — OBP-r1 không đạt)
   *  · OB đã thủng (mờ) · thẻ Thống kê OB. Lớp smc cũ giữ FVG / thanh khoản / PD ("SMC nâng cao"). */
  smcMsb: boolean; smcOb: boolean; smcObHist: boolean; smcObStats: boolean;
  /** P5: mô hình giá Pring của Pattern Scanner v2 (Gateway), ghim vào nến. */
  pring: boolean;
  /** T5: Cấu trúc thị trường đa khung (Gateway /api/market/structure, SSI) — giai đoạn, vùng giá, kịch bản, nón dự báo. */
  structure: boolean;
  /** TA-T4 (Q6): Stochastic · Stoch RSI · ATR · OBV · MFI (pane) và Parabolic SAR (phủ giá) — công thức dựng sẵn TradingView. */
  stoch: boolean; stochRsi: boolean; atr: boolean; obv: boolean; mfi: boolean; psar: boolean;
  /** Pha B (03/12/2026): pane CCI · Williams %R và đường TB khối lượng trên pane KL (mặc định tắt). */
  cci: boolean; willr: boolean; volMa: boolean;
  /** T-330 (cờ taVolumeSmart). */ volSmart: boolean;
  /** PA3 (16/12/2026, docs/price-action-dock): lớp Price Action (engine pa-book-2) — vùng theo biên từng phiên, HH/HL/LH/LL, mẫu nến tại vùng,
   *  setup đang chờ / vừa kích hoạt. Chỉ mô tả (PA-VOL-r1 KHÔNG ĐẠT). */
  priceAction: boolean;
  /** T-238 (docs/mtf-nen-gia, cờ mtfBaseMap): lớp Nền giá — mọi nền đã qua, pivot, phá vỡ, cắt lỗ tham chiếu; giai đoạn theo MA150. MÔ TẢ, chưa kiểm định. */
  baseMap: boolean;
  /** T-253 (cờ taSeason): bảng Mùa vụ — đường giá từng năm của 5 hoặc 10 năm trước, chồng theo lịch + vùng tương đồng. MÔ TẢ, không phải tín hiệu. */
  season: boolean;
  /** T-292 (cờ taTimeEvents): chỉ báo Thời điểm và sự kiện — làn quyền, KQKD và T+2 dưới chart giá. MÔ TẢ, không phải tín hiệu. */
  timeEvents: boolean;
  aiDetectionMaster: boolean;
}

interface LayerEvents extends Record<string, unknown> { "layers:changed": LayerState; }

// Yêu cầu 03/10/2026: MỌI chỉ báo/công cụ trên biểu đồ mặc định TẮT — biểu đồ chỉ có nến; người dùng bật lớp nào thì
// lớp đó mới được vẽ. Riêng hình vẽ tay: vẽ xong (hoặc nạp hình đã lưu) thì lớp tương ứng tự bật để thấy ngay.
export const DEFAULT_LAYER_STATE: LayerState = {
  volume: false, rsi: false, macd: false, adx: false, maSet: false, ichimoku: false, bollinger: false, supertrend: false, msgarch: false, vprofile: false, avwap: false, orderflow: false, foreign: false, smc: false, vsa: false, wyckoff: false, corporate: false,
  trendline: false, demandzone: false, elliott: false,
  elliottAuto: false, elliottOsc: false, elliottFib: false, elliottProj: false, elliottGuide: false, elliottSub: false, elliottMine: false, elliottPro: false, elliottV4: false, wyckoffPro: false, wyckoffProFailed: false, smcMsb: false, smcOb: false, smcObHist: false, smcObStats: false, pring: false, structure: false,
  stoch: false, stochRsi: false, atr: false, obv: false, mfi: false, psar: false,
  cci: false, willr: false, volMa: false, priceAction: false, baseMap: false, season: false, timeEvents: false, volSmart: false,
  aiDetectionMaster: false,
};

export class LayerManager {
  private state: LayerState = { ...DEFAULT_LAYER_STATE };
  private emitter = new EventEmitter<LayerEvents>();

  on(handler: (state: LayerState) => void) { return this.emitter.on("layers:changed", handler); }
  getState(): LayerState { return this.state; }
  /** Bật một lớp (không đổi nếu đã bật) — dùng khi người dùng vừa vẽ hình thuộc lớp đó. */
  enable(key: LayerKey): void { if (!this.state[key]) this.toggle(key); }
  toggle(key: LayerKey): void { this.state = { ...this.state, [key]: !this.state[key] }; this.emitter.emit("layers:changed", this.state); }
  setMaster(on: boolean): void { this.state = { ...this.state, aiDetectionMaster: on }; this.emitter.emit("layers:changed", this.state); }
  /** Super Chart SC1: đặt nhiều lớp cùng lúc (preset / khôi phục bố cục đã lưu) — một sự kiện duy nhất. */
  setMany(next: Partial<LayerState>): void {
    const merged = { ...this.state };
    let changed = false;
    for (const [k, v] of Object.entries(next) as [keyof LayerState, boolean][]) if (k in merged && typeof v === "boolean" && merged[k] !== v) { merged[k] = v; changed = true; }
    if (!changed) return;
    this.state = merged;
    this.emitter.emit("layers:changed", this.state);
  }
}
