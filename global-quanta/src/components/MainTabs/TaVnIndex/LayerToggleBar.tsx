"use client";
import { Zap } from "lucide-react";
import type { LayerState, LayerKey } from "../../../lib/ta-command-center/LayerManager";

// Thứ tự = thứ tự hiển thị. Tất cả mặc định TẮT (LayerManager.DEFAULT_LAYER_STATE).
const LABELS: Record<LayerKey, string> = {
  volume: "Khối lượng", rsi: "RSI 14", macd: "MACD 12/26/9", adx: "ADX · DI± 14", stoch: "Stochastic 14 · 1 · 3", stochRsi: "Stoch RSI 3 · 3 · 14 · 14", atr: "ATR 14", obv: "OBV", mfi: "MFI 14", cci: "CCI 20", willr: "Williams %R 14", volMa: "TB khối lượng 20", psar: "Parabolic SAR", maSet: "EMA 21/50/100 · MA 200", ichimoku: "Mây Ichimoku", bollinger: "Bollinger Bands", supertrend: "SuperTrend", msgarch: "MS-GARCH 20 phiên", vprofile: "Volume Profile", avwap: "Anchored VWAP", orderflow: "Order Flow", foreign: "Khối ngoại", smc: "SMC", smcMsb: "Cấu trúc (MSB)", smcOb: "Order Block", smcObHist: "OB đã thủng (lịch sử)", smcObStats: "Thống kê OB", vsa: "VSA", wyckoff: "Wyckoff · vùng nén (v2)", corporate: "Sự kiện quyền",
  trendline: "Trendline", demandzone: "Demand Zone", elliott: "Elliott (vẽ tay)",
  elliottAuto: "Elliott tự động", elliottOsc: "Elliott Oscillator", elliottFib: "Elliott Fibonacci", elliottProj: "Elliott kịch bản", elliottGuide: "Elliott kênh & mốc", elliottSub: "Elliott bậc nhỏ", elliottMine: "Elliott của tôi", elliottPro: "Elliott Pro", elliottV4: "Elliott theo bậc", wyckoffPro: "Wyckoff Pro (thử nghiệm)", wyckoffProFailed: "Wyckoff Pro · cấu trúc thất bại", pring: "Mô hình giá (Pring)", structure: "Cấu trúc MTF", priceAction: "Price Action", baseMap: "Nền giá", season: "Mùa vụ", timeEvents: "Thời điểm và sự kiện", volSmart: "Khối lượng thông minh",
};

const LEGACY_ELLIOTT = new Set<LayerKey>(["elliottAuto", "elliottOsc", "elliottFib", "elliottProj", "elliottGuide", "elliottSub"]);
// PA3 / T-238: lớp Price Action và Nền giá chỉ bật từ menu Lớp / hộp Chỉ báo, không thêm vào thanh này.
const NOT_IN_BAR = new Set<LayerKey>(["priceAction", "baseMap", "season", "timeEvents", "volSmart"]);

interface Props { state: LayerState; onToggle: (key: LayerKey) => void; onToggleMaster: (on: boolean) => void; }

export default function LayerToggleBar({ state, onToggle, onToggleMaster }: Props) {
  // EP4: lớp Elliott cũ (engine GET) chỉ bật trong tab "Theo sách" của bảng Elliott Pro — thanh lớp gọn: Elliott Pro + của tôi + vẽ tay cũ.
  const keys = (Object.keys(LABELS) as LayerKey[]).filter((k) => !LEGACY_ELLIOTT.has(k) && !NOT_IN_BAR.has(k));
  return (
    <div className="flex flex-wrap items-center gap-2 mb-3">
      {keys.map((key) => (
        <button key={key} onClick={() => onToggle(key)} aria-pressed={state[key]} data-layer={key}
          style={state[key]
            ? { background: "rgba(56,189,248,0.12)", border: "1px solid rgba(56,189,248,0.35)", color: "#38bdf8" }
            : { background: "rgba(2,6,15,0.5)", border: "1px solid rgba(148,163,184,0.12)", color: "#64748b" }}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold transition">
          <span className="w-6 h-3.5 rounded-full relative transition"
            style={{ background: state[key] ? "#38bdf8" : "rgba(100,116,139,0.4)" }}>
            <span className="absolute top-[1px] w-3 h-3 rounded-full bg-white transition-all"
              style={{ left: state[key] ? "13px" : "1px" }} />
          </span>
          {LABELS[key]}
        </button>
      ))}
      <button onClick={() => onToggleMaster(!state.aiDetectionMaster)} aria-pressed={state.aiDetectionMaster} data-testid="confluence-engine"
        title="Đối chiếu hình vẽ tay / mẫu hình với SMC · VSA · Wyckoff (điểm theo luật, không phải mô hình AI)"
        style={state.aiDetectionMaster
          ? { background: "rgba(16,185,129,0.15)", border: "1px solid rgba(16,185,129,0.4)", color: "#34d399" }
          : { background: "rgba(2,6,15,0.5)", border: "1px solid rgba(148,163,184,0.12)", color: "#64748b" }}
        className="flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black ml-auto transition">
        <Zap className="w-3 h-3" /> Confluence Engine
      </button>
    </div>
  );
}
