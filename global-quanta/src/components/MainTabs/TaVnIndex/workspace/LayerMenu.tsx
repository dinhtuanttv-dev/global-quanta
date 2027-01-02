"use client";
// Super Chart SC1 — menu "Lớp & pane": 18 công tắc chia NHÓM theo vai trò (pane · lớp phủ giá · phương pháp · hình vẽ) thay cho
// một hàng chip phẳng. Giữ nguyên data-layer (hợp đồng E2E) và LayerManager (không đổi engine). Mặc định mọi lớp TẮT.
import type { ComponentProps } from "react";
import type { LayerKey, LayerState } from "../../../../lib/ta-command-center/LayerManager";
import IndicatorSettingsForm from "./IndicatorSettingsForm";

export const LAYER_LABEL: Record<LayerKey, string> = {
  volume: "Khối lượng", rsi: "RSI 14", macd: "MACD 12/26/9", adx: "ADX · DI± 14",
  stoch: "Stochastic 14 · 1 · 3", stochRsi: "Stoch RSI 3 · 3 · 14 · 14", atr: "ATR 14", obv: "OBV", mfi: "MFI 14", cci: "CCI 20", willr: "Williams %R 14", volMa: "TB khối lượng 20", psar: "Parabolic SAR", maSet: "EMA 21/50/100 · MA 200", ichimoku: "Mây Ichimoku", bollinger: "Bollinger Bands", supertrend: "SuperTrend", msgarch: "MS-GARCH 20 phiên", vprofile: "Volume Profile", avwap: "Anchored VWAP", orderflow: "Order Flow", foreign: "Khối ngoại", smc: "SMC", smcMsb: "Cấu trúc (MSB)", smcOb: "Order Block", smcObHist: "OB đã thủng (lịch sử)", smcObStats: "Thống kê OB", vsa: "VSA",
  wyckoff: "Wyckoff · vùng nén (v2)", corporate: "Sự kiện quyền", trendline: "Trendline", demandzone: "Demand Zone", elliott: "Elliott (vẽ tay)",
  elliottAuto: "Elliott tự động", elliottOsc: "Elliott Oscillator", elliottFib: "Elliott Fibonacci", elliottProj: "Elliott kịch bản", elliottGuide: "Elliott kênh & mốc",
  elliottSub: "Elliott bậc nhỏ", elliottMine: "Elliott của tôi", elliottPro: "Elliott Pro", elliottV4: "Elliott theo bậc", wyckoffPro: "Wyckoff Pro (thử nghiệm)", wyckoffProFailed: "Wyckoff Pro · cấu trúc thất bại", pring: "Mô hình giá (Pring)", structure: "Cấu trúc MTF",
  priceAction: "Price Action", baseMap: "Nền giá", season: "Mùa vụ 5 năm · 10 năm", timeEvents: "Thời điểm và sự kiện", volSmart: "Khối lượng thông minh",
};

export const LAYER_GROUPS: { id: string; label: string; hint: string; keys: LayerKey[] }[] = [
  { id: "panes", label: "Pane chỉ báo", hint: "Khung phụ dưới biểu đồ giá (kéo vạch ngăn để đổi chiều cao)", keys: ["volume", "volMa", "rsi", "macd", "adx", "stoch", "stochRsi", "atr", "obv", "mfi", "cci", "willr", "orderflow", "foreign"] },
  { id: "overlays", label: "Lớp phủ giá", hint: "Vẽ trên nến", keys: ["maSet", "ichimoku", "bollinger", "supertrend", "psar", "msgarch", "vprofile", "avwap", "corporate"] },
  { id: "methods", label: "Phương pháp phân tích", hint: "Kết quả engine, ghim vào nến", keys: ["smcMsb", "smcOb", "smcObHist", "smcObStats", "smc", "vsa", "wyckoff", "wyckoffPro", "wyckoffProFailed", "pring", "structure", "priceAction", "elliottPro", "elliottV4", "elliottMine"] },
  { id: "drawings", label: "Hình vẽ tay", hint: "Hiện / ẩn nhóm hình bạn đã vẽ", keys: ["trendline", "demandzone", "elliott"] },
];
/** T-238 (cờ mtfBaseMap): thêm lớp Nền giá ngay sau Cấu trúc MTF. Cờ tắt -> đúng LAYER_GROUPS của main (cùng mảng). */
const GROUPS_BASE_MAP: typeof LAYER_GROUPS = LAYER_GROUPS.map((g) => (g.id === "methods" ? { ...g, keys: g.keys.flatMap((k) => (k === "structure" ? [k, "baseMap" as const] : [k])) } : g));
/** T-253 (cờ taSeason): thêm Mùa vụ ở cuối nhóm pane. */
const withSeason = (groups: typeof LAYER_GROUPS): typeof LAYER_GROUPS => groups.map((g) => (g.id === "panes" ? { ...g, keys: [...g.keys, "season" as const] } : g));
/** T-249: bộ vẽ mới — hình vẽ tay không còn phụ thuộc công tắc lớp (ẩn / hiện ở thanh vẽ và mục Đối tượng), nên bỏ nhóm "Hình vẽ tay". */
export const layerGroupsFor = (baseMap: boolean, drawV2 = false, season = false, timeEvents = false, volSmart = false): typeof LAYER_GROUPS => {
  const base = baseMap ? GROUPS_BASE_MAP : LAYER_GROUPS, s = season ? withSeason(base) : base;
  // T-292 (cờ taTimeEvents): đặt sau cùng nhóm pane.
  const g = timeEvents ? s.map((x) => (x.id === "panes" ? { ...x, keys: [...x.keys, "timeEvents" as const] } : x)) : s;
  // T-330 (cờ taVolumeSmart): ngay sau TB khối lượng.
  const v = volSmart ? g.map((x) => (x.id === "panes" ? { ...x, keys: x.keys.flatMap((k) => (k === "volMa" ? [k, "volSmart" as const] : [k])) } : x)) : g;
  return drawV2 ? v.filter((x) => x.id !== "drawings") : v;
};

export default function LayerMenu({ state, onToggle, dense = false, settings, baseMap = false, drawV2 = false, season = false, timeEvents = false, volSmart = false }: {
  state: LayerState; onToggle: (k: LayerKey) => void; dense?: boolean;
  /** R5: tham số chỉ báo (chu kỳ, ngưỡng, kiểu tính, neo AVWAP). */ settings?: ComponentProps<typeof IndicatorSettingsForm>;
  /** T-238: cờ mtfBaseMap — có lớp Nền giá trong danh sách. */ baseMap?: boolean;
  /** T-249: cờ taDrawV2 — bỏ nhóm "Hình vẽ tay". */ drawV2?: boolean;
  /** T-253: cờ taSeason — có Mùa vụ trong danh sách. */ season?: boolean;
  /** T-292: cờ taTimeEvents — có Thời điểm và sự kiện trong danh sách. */ timeEvents?: boolean;
  /** T-330: cờ taVolumeSmart. */ volSmart?: boolean;
}) {
  return (
    <div className="space-y-2.5" data-testid="layer-menu">
      {layerGroupsFor(baseMap, drawV2, season, timeEvents, volSmart).map((g) => (
        <section key={g.id} aria-label={g.label}>
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <h3 className="text-[10px] font-bold uppercase tracking-wide text-slate-300">{g.label}</h3>
            {!dense && <span className="text-[10px] text-slate-500 truncate">{g.hint}</span>}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {g.keys.map((key) => (
              <button key={key} type="button" onClick={() => onToggle(key)} aria-pressed={state[key]} data-layer={key}
                className={`ws-toggle ${state[key] ? "ws-toggle-on" : ""}`}>
                <span className="ws-switch" aria-hidden><span /></span>
                <span className="truncate">{LAYER_LABEL[key]}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {settings && <IndicatorSettingsForm {...settings} />}
      <p className="text-[10px] text-slate-500">Mặc định mọi lớp tắt. Preset chỉ đổi lớp hiển thị — không xoá hình vẽ hay kết quả phân tích.</p>
      <p className="text-[10px] text-slate-500" data-testid="pit-legend">Point-in-time: phần <b>mờ, nét đứt</b> của vùng OB / FVG / thanh khoản là đoạn TRƯỚC khi tín hiệu được xác nhận (lúc đó chưa biết); marker "Div · sau N nến" đặt tại nến xác nhận.</p>
    </div>
  );
}
