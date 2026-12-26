// SC0 — BẢN KÊ BẢO TOÀN TÍNH NĂNG của phần Chart + bảng phân tích tab TA VN-Index (TA_SUPER_CHART, anh duyệt 24/10/2026).
// Mỗi tính năng ĐANG CÓ: nhóm, vị trí cũ, vị trí trong workspace Super Chart và phép kiểm tự động (E2E backend/e2e/ta-parity.ts).
// SC1–SC6 dời vị trí nhưng KHÔNG được làm đỏ dòng nào; selector là hợp đồng ổn định (data-testid / data-layer / data-tf / data-tool …).
// REVEAL: "đường mở" tới một phần tử theo bố cục (menu Lớp & pane, tab dock, bảng chi tiết, bảng trượt di động) — E2E tự mở rồi kiểm.
// Chỉ dùng cú pháp xoá-được-kiểu (type stripping của Node 24 chạy trực tiếp tệp này).

export type ParityGroup = "header" | "chart" | "pane" | "overlay" | "engine" | "drawing" | "analysis" | "elliott" | "structure" | "handoff" | "workspace";
export type ParityTarget = "Header" | "Toolbar" | "Lớp & pane" | "Chart" | "Inspector" | "Dock" | "Đối tượng";

export type ParityCheck =
  | { kind: "visible"; sel: string }
  | { kind: "layer"; key: string; pane?: boolean; expect?: string }
  | { kind: "tf"; tf: string }
  | { kind: "keys" }
  | { kind: "draw"; tool: string; clicks?: 1 | 2 }
  | { kind: "click"; sel: string; expect: string }
  | { kind: "steps"; clicks: string[]; expect: string }
  | { kind: "tabs"; sel: string; min: number }
  | { kind: "custom"; name: "ticker" | "pin" | "structureEvent" | "drawSaved" | "clearAll" | "countSave" | "preset" | "palette" | "range" | "undoRedo" | "selectDelete" | "dragMove" | "objectHide" | "png" | "classic" | "inspector" | "paneClose" | "patternHighlight" };

export interface ParityItem { id: string; group: ParityGroup; feature: string; now: string; target: ParityTarget; check: ParityCheck; since?: "SC0" | "SC1" | "SC2" | "SC3" | "SC4" | "T3" | "T4" | "T5" | "T6a" | "T6b" | "C11" | "SN2" | "PhaB" | "PA5" }

/** Bố cục khi kiểm: "docked" (bảng chi tiết cố định), "drawer" / "off" (ngăn kéo), "mobile" (thanh hành động + bảng trượt). */
export type LayoutMode = "docked" | "drawer" | "off" | "mobile";
const DOCK = (tab: string) => ({ any: [[`[data-dock-tab="${tab}"]`]] });
const INSPECTOR = (tab: string) => ({ docked: [[`[data-inspector-tab="${tab}"]`], ["[data-testid=inspector-btn]", `[data-inspector-tab="${tab}"]`]], drawer: [[`[data-inspector-tab="${tab}"]`], ["[data-testid=inspector-btn]", `[data-inspector-tab="${tab}"]`]], off: [["[data-testid=inspector-btn]", `[data-inspector-tab="${tab}"]`]] });
/** Đường mở theo bố cục (mỗi phương án là chuỗi nút cần bấm, thử lần lượt). Khớp theo selector. */
export const REVEAL: { match: RegExp; by: Partial<Record<LayoutMode | "any", string[][]>> }[] = [
  // TA-T3 (Q4): khung thời gian gộp một nút xổ xuống — mở nút rồi chọn khung (mục luôn nằm trong trang, ẩn khi đóng).
  { match: /^\[data-tf=/, by: { any: [["[data-testid=tf-menu-btn]"]] } },
  { match: /^\[data-charttype=|^\[data-volmode=/, by: { any: [["[data-testid=charttype-btn]"]] } },
  // TA-T6a: công cụ hình chung nằm trong nhóm của thanh vẽ dọc (máy tính) / bảng "Vẽ" (điện thoại).
  // TA-T6b: thêm nhóm mẫu hình, Elliott, chu kỳ, cọ vẽ, mũi tên, hình học (test shapes.test đối chiếu với SHAPE_SPEC).
  ...(([["lines", "hline|hray|vline|ray|extended|channel"], ["patterns", "xabcd|cypher|headShoulders|abcd|trianglePattern|threeDrives"],
    ["elliott", "impulse|correction|triangleE|wxy|wxyxz"], ["cycles", "cyclicLines|timeCycles|sineLine"], ["position", "long|short"],
    ["measure", "priceRange|dateRange|measure"], ["brushes", "brush|highlighter"], ["annotate", "text"], ["arrows", "arrowMarker|arrow|arrowUp|arrowDown"],
    ["geometry", "rotatedRect|path|circle|ellipse|polyline|triangleShape|arc|curve|doubleCurve"]] as const).map(([g, kinds]) => ({
    match: new RegExp(`^\\[data-shape="?(${kinds})"?\\]`),
    by: { docked: [[`[data-testid=shape-group-${g}]`]], drawer: [[`[data-testid=shape-group-${g}]`]], off: [[`[data-testid=shape-group-${g}]`]], mobile: [["[data-testid=mobile-draw]"]] },
  }))),
  // TA-T5: điện thoại không có thanh công cụ — nút hộp Chỉ báo nằm trong bảng trượt "Lớp".
  { match: /indicators-btn/, by: { mobile: [["[data-testid=mobile-layers]"]] } },
  { match: /^\[data-layer=/, by: { docked: [["[data-testid=layers-menu-btn]"]], drawer: [["[data-testid=layers-menu-btn]"]], off: [["[data-testid=layers-menu-btn]"]], mobile: [["[data-testid=mobile-layers]"]] } },
  // Yêu cầu 25/10: công cụ Fibonacci nằm trong nhóm "Fibonacci" của thanh công cụ (di động: bảng trượt Vẽ).
  { match: /data-tool="?fibonacci|data-tool="?fibTimeZone|fib-ext/, by: { docked: [["[data-testid=fib-group-btn]"]], drawer: [["[data-testid=fib-group-btn]"]], off: [["[data-testid=fib-group-btn]"]], mobile: [["[data-testid=mobile-draw]"]] } },
  { match: /^\[data-tool=|fib-ext|toolbar-count-edit|toolbar-undo|toolbar-redo|toolbar-delete/, by: { mobile: [["[data-testid=mobile-draw]"]] } },
  { match: /confluence-engine|structure-open/, by: { mobile: [["[data-testid=mobile-layers]"]] } },
  // T-146 (cờ taToolbarV2): nút Cấu trúc MTF rời thanh trên, nằm đầu menu "Lớp & pane" (cờ tắt: vẫn ở thanh trên, thấy ngay).
  { match: /structure-open/, by: { docked: [["[data-testid=layers-menu-btn]"]], drawer: [["[data-testid=layers-menu-btn]"]], off: [["[data-testid=layers-menu-btn]"]] } },
  { match: /^\[data-range=|png-btn/, by: { mobile: [["[data-testid=mobile-more]"]] } },
  { match: /^\[data-preset=|layout-classic|preset-save-mine/, by: { docked: [["[data-testid=preset-menu-btn]"]], drawer: [["[data-testid=preset-menu-btn]"]], off: [["[data-testid=preset-menu-btn]"]], mobile: [["[data-testid=mobile-more]"]] } },
  { match: /tf-note|data-testid=data-context\]/, by: { any: [["[data-testid=data-context-btn]"]] } },
  { match: /smart-note|pattern-notes/, by: { ...INSPECTOR("notes"), mobile: [["[data-testid=mobile-more]"]] } },
  { match: /object-|drawings-saved-state|drawings-clear-all/, by: { ...INSPECTOR("objects"), mobile: [["[data-testid=mobile-objects]"]] } },
  { match: /smc-panel|vsa-panel|wyckoff/, by: DOCK("methods") },
  { match: /backtest-panel|backtest-intraday/, by: DOCK("backtest") },
  // T-075: Trung tâm Thời gian (cờ timeCenter) thay tab Backtest ở cùng vị trí.
  { match: /time-center-panel|time-space/, by: DOCK("time") },
  { match: /orderflow-panel/, by: DOCK("flow") },
  { match: /pa-dock/, by: DOCK("priceaction") },
  { match: /signal-log/, by: DOCK("log") },
  { match: /elliott-pro-panel|elliott-pro-tab|elliott-edit|elliott-count|elliott-alerts|elliott-pro-book/, by: DOCK("elliott") },
  { match: /structure-panel|data-structure-mode|structure-replay/, by: DOCK("structure") },
];

const LAYER = (id: string, feature: string, target: ParityTarget, pane = false, expect?: string): ParityItem =>
  ({ id: `layer-${id}`, group: pane ? "pane" : "overlay", feature, now: "Hàng công tắc lớp trên chart", target, check: { kind: "layer", key: id, pane, ...(expect ? { expect } : {}) } });

export const PARITY_MANIFEST = [
  // ---- Thanh đầu: mã, dữ liệu, khung thời gian
  { id: "ticker-selector", group: "header", feature: "Chọn mã (ô nhập + VN-Index/VN30/HNX)", now: "Đầu tab", target: "Header", check: { kind: "visible", sel: "[data-testid=ta-ticker-selector]" } },
  { id: "ticker-change", group: "header", feature: "Đổi mã -> tải lại nến + phân tích", now: "Đầu tab", target: "Header", check: { kind: "custom", name: "ticker" } },
  { id: "price-basis", group: "header", feature: "Cơ sở giá · số phiên · khoảng ngày · cảnh báo · sự kiện quyền", now: "Dòng chữ nhỏ trên khung thời gian", target: "Header", check: { kind: "visible", sel: "[data-testid=data-context-btn]" } },
  ...["1m", "5m", "15m", "1H", "D", "W", "M"].map((tf): ParityItem => ({ id: `tf-${tf}`, group: "header", feature: `Khung ${tf}`, now: "Hàng khung thời gian", target: "Header", check: { kind: "tf", tf } })),
  { id: "tf-note", group: "header", feature: "Ghi chú nguồn nến (phút SSI / gộp từ D)", now: "Cuối hàng khung thời gian", target: "Header", check: { kind: "visible", sel: "[data-testid=tf-note]" } },
  // ---- Chart
  { id: "chart-canvas", group: "chart", feature: "Biểu đồ nến (Lightweight Charts v5) + crosshair", now: "Giữa tab", target: "Chart", check: { kind: "visible", sel: "[data-testid=ta-chart] [role=application]" } },
  { id: "chart-keys", group: "chart", feature: "Bàn phím ← → (Shift) + − Home End", now: "Khi chart được focus", target: "Chart", check: { kind: "keys" } },
  { id: "chart-pin", group: "chart", feature: "Lớp phủ ghim chặt vào nến khi kéo / zoom", now: "Lớp phủ canvas", target: "Chart", check: { kind: "custom", name: "pin" } },
  // ---- Pane + lớp phủ + engine
  LAYER("volume", "Pane Khối lượng", "Lớp & pane", true), LAYER("rsi", "Pane RSI 14", "Lớp & pane", true),
  LAYER("macd", "Pane MACD 12/26/9 (R4)", "Lớp & pane", true),
  LAYER("maSet", "EMA 21 · 50 · 100 + MA 200 (25/10)", "Lớp & pane"), LAYER("ichimoku", "Mây Ichimoku 9/26/52 (25/10)", "Lớp & pane"), LAYER("bollinger", "Bollinger Bands", "Lớp & pane"), LAYER("supertrend", "SuperTrend", "Lớp & pane"), LAYER("msgarch", "Dải rủi ro MS-GARCH", "Lớp & pane"), LAYER("adx", "Pane ADX · DI± (R4)", "Lớp & pane", true),
  LAYER("orderflow", "Pane Order Flow (delta / CVD)", "Lớp & pane"), LAYER("foreign", "Pane Khối ngoại", "Lớp & pane"),
  LAYER("vprofile", "Volume Profile", "Lớp & pane"), LAYER("avwap", "Anchored VWAP", "Lớp & pane"),
  LAYER("smcMsb", "Cấu trúc MSB (SM3, 05/12)", "Lớp & pane"), LAYER("smcOb", "Order Block (SM3, 05/12)", "Lớp & pane"),
  LAYER("smcObHist", "OB đã thủng · mờ (SM3, 05/12)", "Lớp & pane"), LAYER("smcObStats", "Thẻ Thống kê OB (SM3, 05/12)", "Lớp & pane", false, "[data-testid=smc-ob-stats]"),
  LAYER("smc", "SMC (OB, FVG, BOS/CHoCH, thanh khoản, premium/discount)", "Lớp & pane"), LAYER("vsa", "VSA", "Lớp & pane"),
  LAYER("wyckoff", "Wyckoff · vùng nén (v2)", "Lớp & pane"), LAYER("corporate", "Sự kiện quyền ■", "Lớp & pane"),
  LAYER("pring", "Mô hình giá (Pring)", "Lớp & pane"), LAYER("wyckoffPro", "Wyckoff Pro (thử nghiệm · mô tả, 04/12)", "Lớp & pane"), LAYER("wyckoffProFailed", "Wyckoff Pro · cấu trúc thất bại (04/12)", "Lớp & pane"),
  LAYER("structure", "Cấu trúc MTF (lớp + bảng)", "Lớp & pane", false, "[data-testid=structure-panel]"),
  LAYER("priceAction", "Price Action (pa-book-2, 16/12)", "Lớp & pane"),
  LAYER("elliottPro", "Elliott Pro (lớp + chip 3 chế độ)", "Lớp & pane", false, "[data-testid=elliott-pro-chip]"),
  LAYER("elliottV4", "Elliott v4 (nhãn bậc tuyệt đối · vô hiệu · vùng mục tiêu)", "Lớp & pane"),
  LAYER("elliottMine", "Elliott của tôi (cách đếm chỉnh tay)", "Lớp & pane"),
  LAYER("trendline", "Lớp hình vẽ Trendline", "Lớp & pane"), LAYER("demandzone", "Lớp hình vẽ Demand Zone", "Lớp & pane"),
  LAYER("elliott", "Elliott vẽ tay cũ (chỉ đọc)", "Lớp & pane"),
  { id: "confluence", group: "engine", feature: "Confluence Engine (đối chiếu hình vẽ với SMC·VSA·Wyckoff)", now: "Cuối hàng công tắc", target: "Toolbar", check: { kind: "click", sel: "[data-testid=confluence-engine]", expect: "[data-testid=confluence-engine][aria-pressed=true]" } },
  // ---- Vẽ
  { id: "draw-trendline", group: "drawing", feature: "Vẽ Trendline", now: "Thanh icon dọc trên chart", target: "Toolbar", check: { kind: "draw", tool: "trendline" } },
  { id: "draw-zone", group: "drawing", feature: "Vẽ Zone (chữ nhật)", now: "Thanh icon dọc trên chart", target: "Toolbar", check: { kind: "draw", tool: "rectangle" } },
  { id: "draw-fib", group: "drawing", feature: "Fibonacci thoái lui", now: "Thanh icon dọc trên chart", target: "Toolbar", check: { kind: "draw", tool: "fibonacci" } },
  { id: "draw-fibtime", group: "drawing", feature: "Fibonacci Time Zones (1 click)", now: "Thanh icon dọc trên chart", target: "Toolbar", check: { kind: "draw", tool: "fibTimeZone", clicks: 1 } },
  { id: "fib-ext", group: "drawing", feature: "Fib Extension 127,2/161,8/261,8%", now: "Nút 'Ext'", target: "Toolbar", check: { kind: "click", sel: "[data-testid=fib-ext]", expect: "[data-testid=fib-ext][aria-pressed=true]" } },
  { id: "draw-saved", group: "drawing", feature: "Lưu hình vẽ theo mã (máy / tài khoản) + báo đã lưu", now: "Chip trên chart", target: "Đối tượng", check: { kind: "custom", name: "drawSaved" } },
  { id: "draw-undo", group: "drawing", feature: "Hoàn tác / làm lại hình vẽ (Ctrl+Z / Ctrl+Shift+Z)", now: "(mới)", target: "Toolbar", check: { kind: "custom", name: "undoRedo" }, since: "SC3" },
  { id: "draw-select-delete", group: "drawing", feature: "Bấm chọn hình trên chart + Delete xoá hình đang chọn", now: "(mới)", target: "Chart", check: { kind: "custom", name: "selectDelete" }, since: "SC3" },
  { id: "draw-drag", group: "drawing", feature: "Kéo thân hình để dời (không làm cuộn biểu đồ)", now: "(mới)", target: "Chart", check: { kind: "custom", name: "dragMove" }, since: "SC3" },
  { id: "object-hide", group: "drawing", feature: "Danh sách đối tượng: ẩn / hiện từng hình", now: "(mới)", target: "Đối tượng", check: { kind: "custom", name: "objectHide" }, since: "SC3" },
  { id: "draw-clear", group: "drawing", feature: "Xoá tất cả hình vẽ (có xác nhận, hoàn tác được)", now: "Nút đỏ trên chart", target: "Đối tượng", check: { kind: "custom", name: "clearAll" } },
  // ---- Bảng phân tích
  { id: "smart-note", group: "analysis", feature: "Smart Note (tóm tắt + hỏi AI)", now: "Nút đè góc phải chart", target: "Inspector", check: { kind: "visible", sel: "[data-testid=smart-note]" } },
  // Smart Note v2 (N2): khối "Bộ lọc đang phát hiện" + thẻ mô hình mẫu / trên mã trong Smart Note.
  { id: "pattern-notes", group: "analysis", feature: "Smart Note — mô hình bộ lọc phát hiện (mẫu + trên mã)", now: "(mới)", target: "Inspector", check: { kind: "visible", sel: "[data-testid=pattern-notes]" }, since: "SN2" } as ParityItem,
  { id: "smc-panel", group: "analysis", feature: "Thẻ SMC", now: "Dưới chart", target: "Dock", check: { kind: "visible", sel: "[data-testid=smc-panel]" } },
  { id: "vsa-panel", group: "analysis", feature: "Thẻ VSA", now: "Dưới chart", target: "Dock", check: { kind: "visible", sel: "[data-testid=vsa-panel]" } },
  { id: "backtest", group: "analysis", feature: "Event study CHoCH (khung D/W/M)", now: "Dưới chart", target: "Dock", check: { kind: "visible", sel: "[data-testid=backtest-panel]" } },
  { id: "orderflow-panel", group: "analysis", feature: "Bảng Order Flow / Khối ngoại", now: "Dưới chart", target: "Dock", check: { kind: "visible", sel: "[data-testid=orderflow-panel]" } },
  // PA5 (16/12/2026, docs/price-action-dock): thẻ RSI / MACD / ADX + MS-GARCH của tab "Chỉ báo" đã gỡ (pane RSI / MACD / ADX và lớp MS-GARCH vẫn còn);
  // tab "Price Action" thay ở cùng vị trí.
  { id: "price-action-dock", group: "analysis", feature: "Tab Price Action (pa-book-2: setup, vùng, mẫu nến, đỉnh/đáy, thống kê, cảnh báo)", now: "(mới, thay tab Chỉ báo)", target: "Dock", check: { kind: "visible", sel: "[data-testid=pa-dock]" }, since: "PA5" },
  { id: "signal-log", group: "analysis", feature: "Nhật ký tín hiệu (AI Signal Log)", now: "Cuối phần chart", target: "Dock", check: { kind: "visible", sel: "[data-testid=signal-log]" } },
  // ---- Elliott Pro
  { id: "elliott-pro", group: "elliott", feature: "Bảng Elliott Pro", now: "Dưới chart", target: "Dock", check: { kind: "visible", sel: "[data-testid=elliott-pro-panel]" } },
  { id: "elliott-pro-tabs", group: "elliott", feature: "6 tab Elliott Pro (Tổng quan…Theo sách)", now: "Trong bảng Elliott Pro", target: "Dock", check: { kind: "tabs", sel: "[data-testid^=elliott-pro-tab-]", min: 6 } },
  { id: "elliott-edit", group: "elliott", feature: "Chỉnh tay cách đếm (trình chỉnh + undo/redo)", now: "Tab 'Của tôi'", target: "Toolbar", check: { kind: "steps", clicks: ["[data-testid=elliott-pro-tab-mine]", "[data-testid=elliott-edit]"], expect: "[data-testid=elliott-count-editor]" } },
  { id: "elliott-history", group: "elliott", feature: "Lưu phiên bản cách đếm + lịch sử phiên bản", now: "Tab 'Của tôi'", target: "Dock", check: { kind: "custom", name: "countSave" } },
  { id: "elliott-alerts", group: "elliott", feature: "Cảnh báo giá Elliott", now: "Tab 'Của tôi'", target: "Dock", check: { kind: "steps", clicks: ["[data-testid=elliott-pro-tab-mine]"], expect: "[data-testid=elliott-alerts]" } },
  { id: "elliott-book", group: "elliott", feature: "Tab 'Theo sách' (engine GET, 6 lớp cũ)", now: "Bảng Elliott Pro", target: "Dock", check: { kind: "steps", clicks: ["[data-testid=elliott-pro-tab-book]"], expect: "[data-testid=elliott-pro-book]" } },
  // ---- Cấu trúc MTF
  { id: "structure-open", group: "structure", feature: "Nút 'Phân tích cấu trúc' -> bật lớp + bảng", now: "Dưới hàng công tắc", target: "Toolbar", check: { kind: "click", sel: "[data-testid=structure-open]", expect: "[data-testid=structure-panel]" } },
  { id: "structure-modes", group: "structure", feature: "3 chế độ Tổng quan / Giao dịch / Chuyên sâu", now: "Bảng Cấu trúc", target: "Dock", check: { kind: "tabs", sel: "[data-structure-mode]", min: 3 } },
  { id: "structure-replay", group: "structure", feature: "Phát lại (khung D/W)", now: "Bảng Cấu trúc", target: "Dock", check: { kind: "visible", sel: "[data-testid=structure-replay]" } },
  { id: "structure-chip", group: "structure", feature: "Chip kết luận trên chart", now: "Góc phải chart", target: "Chart", check: { kind: "visible", sel: "[data-testid=structure-chip]" } },
  // ---- Bàn giao từ bộ lọc
  { id: "handoff-structure", group: "handoff", feature: "Bộ lọc 'Mở trên biểu đồ với cấu trúc' (sự kiện gq:structure-open)", now: "Bảng phụ bộ lọc -> chart", target: "Chart", check: { kind: "custom", name: "structureEvent" } },
  { id: "handoff-pattern", group: "handoff", feature: "Pattern Scanner v2 'Mở biểu đồ TA' -> khoanh vùng mẫu hình (nối lại SC4)", now: "(đứt từ khi thay bộ lọc cũ)", target: "Chart", check: { kind: "custom", name: "patternHighlight" }, since: "SC4" },
  // ---- Workspace mới (SC1–SC5)
  { id: "ws-legend", group: "workspace", feature: "Chú giải OHLC · % · KL theo crosshair", now: "(mới)", target: "Chart", check: { kind: "visible", sel: "[data-testid=ohlc-legend]" }, since: "SC2" },
  { id: "ws-pane-close", group: "workspace", feature: "Tiêu đề pane + nút ✕ tắt pane", now: "(mới)", target: "Chart", check: { kind: "custom", name: "paneClose" }, since: "SC2" },
  { id: "ws-range", group: "workspace", feature: "Mốc khoảng nhìn 5N/1T/3T/6T/Đầu năm/1Năm/3Năm/5Năm/Tất cả (T3: dưới trục thời gian)", now: "(mới)", target: "Chart", check: { kind: "custom", name: "range" }, since: "SC2" },
  ...(["stoch", "stochRsi", "atr", "obv", "mfi"] as const).map((key): ParityItem => ({ id: `layer-${key}`, group: "pane", feature: `Pane ${key} (T4, công thức TradingView)`, now: "(mới)", target: "Lớp & pane", check: { kind: "layer", key, pane: true }, since: "T4" })),
  { id: "layer-psar", group: "overlay", feature: "Parabolic SAR (T4)", now: "(mới)", target: "Lớp & pane", check: { kind: "layer", key: "psar" }, since: "T4" } as ParityItem,
  // Pha B (03/12/2026): pane CCI · Williams %R; TB khối lượng vẽ trên pane KL (không tạo pane riêng).
  ...(["cci", "willr"] as const).map((key): ParityItem => ({ id: `layer-${key}`, group: "pane", feature: `Pane ${key} (Pha B, công thức TradingView)`, now: "(mới)", target: "Lớp & pane", check: { kind: "layer", key, pane: true }, since: "PhaB" })),
  { id: "layer-volMa", group: "overlay", feature: "TB khối lượng trên pane KL (Pha B)", now: "(mới)", target: "Lớp & pane", check: { kind: "layer", key: "volMa" }, since: "PhaB" } as ParityItem,
  ...(["hline", "ray", "channel", "measure", "long", "text"] as const).map((k) => ({ id: `draw-shape-${k}`, group: "drawing", feature: `Công cụ vẽ ${k} (T6a, thanh vẽ dọc)`, now: "(mới)", target: "Toolbar", check: { kind: "click", sel: `[data-shape=${k}]`, expect: `[data-shape=${k}][aria-pressed=true]` }, since: "T6a" }) as ParityItem),
  ...(["xabcd", "impulse", "sineLine", "brush", "arrowUp", "ellipse"] as const).map((k) => ({ id: `draw-shape-${k}`, group: "drawing", feature: `Công cụ vẽ ${k} (T6b, thanh vẽ dọc)`, now: "(mới)", target: "Toolbar", check: { kind: "click", sel: `[data-shape=${k}]`, expect: `[data-shape=${k}][aria-pressed=true]` }, since: "T6b" }) as ParityItem),
  // C11: trung tâm cảnh báo trên thanh trên (giá chạm · giá cắt hình vẽ · giá cắt EMA / SMA · Elliott).
  { id: "alerts-center", group: "drawing", feature: "Trung tâm cảnh báo (C11)", now: "(mới)", target: "Toolbar", check: { kind: "click", sel: "[data-testid=alerts-btn]", expect: "[data-testid=alerts-center-body]" }, since: "C11" } as ParityItem,
  { id: "ws-indicators", group: "workspace", feature: "Hộp Chỉ báo (tìm, nhóm, yêu thích, tham số) — T5", now: "(mới)", target: "Toolbar", check: { kind: "click", sel: "[data-testid=indicators-btn]", expect: "[data-testid=indicator-search]" }, since: "T5" } as ParityItem,
  { id: "ws-charttype", group: "workspace", feature: "Kiểu biểu đồ: Nến · Nến rỗng · Heikin Ashi · Thanh · Đường · Vùng · Đường nền; KL pane riêng / chồng giá", now: "(mới)", target: "Header", check: { kind: "click", sel: "[data-charttype=heikin]", expect: "[data-chart-type=heikin]" }, since: "T3" },
  { id: "ws-scale", group: "workspace", feature: "Thang giá % · log · 100 · Đảo", now: "(mới)", target: "Chart", check: { kind: "click", sel: "[data-testid=scale-log]", expect: "[data-testid=scale-log][aria-pressed=true]" }, since: "T3" },
  { id: "ws-preset", group: "workspace", feature: "6 preset bố cục (chỉ đổi lớp hiển thị)", now: "(mới)", target: "Header", check: { kind: "custom", name: "preset" }, since: "SC1" },
  { id: "ws-palette", group: "workspace", feature: "Bảng lệnh Ctrl/⌘+K (tìm không dấu)", now: "(mới)", target: "Header", check: { kind: "custom", name: "palette" }, since: "SC4" },
  { id: "ws-png", group: "workspace", feature: "Xuất ảnh PNG của biểu đồ", now: "(mới)", target: "Toolbar", check: { kind: "custom", name: "png" }, since: "SC2" },
  { id: "ws-inspector", group: "workspace", feature: "Bảng chi tiết (Tổng quan / Đối tượng / Smart Note)", now: "(mới)", target: "Inspector", check: { kind: "custom", name: "inspector" }, since: "SC4" },
  { id: "ws-dock-tabs", group: "workspace", feature: "Dock 7 tab bảng phân tích", now: "(mới)", target: "Dock", check: { kind: "tabs", sel: "[data-dock-tab]", min: 7 }, since: "SC4" },
  { id: "ws-classic", group: "workspace", feature: "Bố cục cổ điển (xếp dọc như cũ) — giữ 2 tuần", now: "(mới)", target: "Header", check: { kind: "custom", name: "classic" }, since: "SC4" },
] as const satisfies readonly ParityItem[];

export const PARITY_IDS = PARITY_MANIFEST.map((x) => x.id);

/** T-075: bảng kiểm theo công tắc timeCenter. Tắt = PARITY_MANIFEST (y như main); bật = mục "backtest" được thay bằng "time" (Trung tâm Thời gian). */
export function parityManifestFor(timeEnabled: boolean): readonly ParityItem[] {
  if (!timeEnabled) return PARITY_MANIFEST;
  return PARITY_MANIFEST.map((x): ParityItem => x.id === "backtest"
    ? { id: "time", group: "analysis", feature: "Trung tâm Thời gian", now: "Dock (thay Backtest)", target: "Dock", check: { kind: "visible", sel: "[data-testid=time-center-panel]" } }
    : x);
}
