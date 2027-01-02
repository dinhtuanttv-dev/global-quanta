import { fanScene, fanBlockReason, type FanTarget } from "./AIPatternFinder/fan";
import { day as finderDay } from "./AIPatternFinder/format";
"use client";

// Biểu đồ TA VN-Index — P3 (TA_VNINDEX_UPGRADE_SPEC §2.1.1):
//   - Lightweight Charts v5: pane giá · khối lượng · RSI14; lớp phủ canvas (OverlayPrimitive) cắt đúng trong vùng giá,
//     tự theo zoom/pan, tối đa 12 nhãn không chồng nhau — thay lớp SVG + forceTick cũ.
//   - Pointer Events: vẽ bằng chuột, cảm ứng, bút (khoá kéo/zoom biểu đồ khi đang vẽ).
//   - quant-core chạy trong Web Worker (AnalysisController); hình vẽ lưu theo mã + tài khoản (chartDrawingsStore).
//   - MẶC ĐỊNH TẮT mọi chỉ báo/công cụ (chỉ có nến); bật lớp nào mới vẽ lớp đó. Mọi thứ là series/marker/primitive
//     của thư viện -> kéo chuột, cuộn, zoom và BÀN PHÍM (← → + − Home End) đều di chuyển cùng nến.
import { useRef, useEffect, useState, useMemo, useCallback, useDeferredValue, lazy, Suspense, startTransition, type ReactNode } from "react";
import {
  Activity, Camera, ChevronDown, ChevronsRight, Clock3, Command as CommandIcon, Expand, Keyboard, Layers3, LayoutGrid, Magnet, Maximize2, Minimize2,
  Cloud, HardDrive, MoreHorizontal, PanelRight, PencilLine, Redo2, Shapes, Square, Trash2, TrendingUp, Undo2, Waves, XCircle, ZoomIn, ZoomOut,
} from "lucide-react";
import "./workspace/workspace.css";
import { useCloudState, useWorkspace, workspaceStore } from "./workspace/workspaceStore";
import { useOverflowFlag } from "./workspace/useOverflowFlag";
import { dockTabsFor, PRESETS, RANGE_TITLE, fullLayers, layersToSave, matchPreset, presetLayers, presetsFor, rangeBars, rangesFor, resolveDockTab, type DockTab, type RangeId } from "./workspace/workspaceModel";
import ChartTypeMenu from "./workspace/ChartTypeMenu";
import { useChartPrefs } from "./workspace/chartPrefs";
import LayerMenu, { LAYER_LABEL, layerGroupsFor } from "./workspace/LayerMenu";
import ObjectList from "./workspace/ObjectList";
import CommandPalette, { ShortcutsDialog, type Command } from "./workspace/CommandPalette";
import ChartLegend, { type LegendKey } from "./workspace/ChartLegend";
import { computeVolumeSmart } from "../../../lib/ta-command-center/volumeSmart/compute";
import { volumeStatusLine } from "../../../lib/ta-command-center/volumeSmart/statusLine";
import { useVolumeContext } from "../../../hooks/useVolumeContext";
import IndicatorPicker, { CATALOG } from "./workspace/IndicatorPicker";
import { NOTE_DY, SHAPE_GROUPS, SHAPE_KINDS, SHAPE_SPEC, TEXT_KINDS, V2_ONLY_KINDS, movePoint, type ShapeKind } from "../../../lib/ta-command-center/drawing/shapes";
import { TouchGate } from "../../../lib/ta-command-center/drawing/touchGate";
import { ArrowRight, ArrowUpRight, Eye, EyeOff, Lock, LockOpen, Minus, MoveDiagonal, SeparatorVertical, Wand2, Rows3, Ruler, Type as TypeIcon, CandlestickChart, Calendar, MoveHorizontal,
  Waypoints, Brush, Highlighter, Circle, Triangle, Spline, ArrowBigUp, ArrowBigDown, Repeat, Hexagon, PanelsTopLeft, RectangleHorizontal, Route, ChartNetwork, GitCommitHorizontal, CircleDashed, MoveUpRight, PanelRightOpen, LayoutDashboard, NotebookPen, Pin } from "lucide-react";
import BarCountdown from "./workspace/BarCountdown";
import InspectorBrief from "./workspace/InspectorBrief";
import SessionKpiStrip, { SessionKpiButton } from "./workspace/SessionKpiStrip";
import { fmtPct, fmtPrice } from "./workspace/sessionKpis";
import { Modal, Popover, useToasts, useWidth } from "./workspace/ui";
import AlertsCenter, { ADD_MESSAGE, useAlertCenter, type OpenAlertEvent } from "./workspace/AlertsCenter";
import type { ElliottAlert } from "./ElliottAlertsPanel";
import { drawingAlert, priceAlert, type CenterAlertDraft, type PatternAlertMetaLite } from "../../../lib/ta-command-center/alerts/alertCenter";
import ProvenanceBadge from "./ProvenanceBadge";
import { hitTest, type HitPart } from "../../../lib/ta-command-center/chart/drawingHit";
import { shiftPrimitive, type PrimitivePatch } from "../../../lib/ta-command-center/DrawingManager";
import type { SceneItem } from "../../../lib/ta-command-center/chart/scene";
import { TVChartManager, MIN_RIGHT_OFFSET, type ChartMarkerInput, type PaneKind } from "../../../lib/ta-command-center/TVChartManager";
/** TA-T7 (D5): tên ngắn của pane chỉ báo trên thanh chip điện thoại. */
const PANE_LABEL: Partial<Record<PaneKind, string>> = { volume: "KL", rsi: "RSI", macd: "MACD", adx: "ADX", flow: "Dòng tiền", foreign: "Khối ngoại", eosc: "Dao động Elliott", timeEvents: "Sự kiện",
  stoch: "Stoch", stochRsi: "Stoch RSI", atr: "ATR", obv: "OBV", mfi: "MFI", cci: "CCI", willr: "%R" };
import { AnalysisController, EMPTY_SMC, type ChochBacktest, type SmcState } from "../../../lib/ta-command-center/AnalysisController";
import { buildScene } from "../../../lib/ta-command-center/chart/buildScene";
import { GQ_COLORS, LABEL_BUDGET } from "../../../lib/ta-command-center/chart/scene";
import { keepLocal, loadCloud, loadLocal, mergeFrom, resolveOnLoad, saveLocal, syncDrawings, type SyncOutcome } from "../../../lib/ta-command-center/chartDrawingsStore";
import { userScope } from "../../../lib/ta-command-center/userScope";
import AISignalLogPanel from "./AISignalLogPanel";
import SetupLibraryLog from "./SetupLibraryLog";
import TimeframeSelector from "./TimeframeSelector";
import SmartNotePanel from "./SmartNotePanel";
import PatternNotesBlock, { type NoteFocus } from "./smartnote/PatternNotesBlock";
import { noteSceneItems, notePrimitives } from "../../../lib/ta-command-center/patternNotes/noteScene";
import { usePatternNotes, type NoteModel } from "../../../hooks/usePatternNotes";
import { useNotePins } from "../../../hooks/useNotePins";
import { decidePin, PIN_GRACE_SESSIONS } from "../../../lib/ta-command-center/patternNotes/notePins";
import { drawnFitsTimeframe } from "../../../lib/ta-command-center/patternNotes/levelLabels";
import BacktestPanel from "./BacktestPanel";
import { SMCPanel, VSAPanel, WyckoffPanel } from "./MethodPanels";
import WyckoffPanelV2 from "./WyckoffPanelV2";
import ElliottWavePanel, { ElliottDeepPanel } from "./ElliottWavePanel";
import { ElliottCountEditor, ElliottCountHistory, useElliottUserCounts, useUndo } from "./ElliottCountEditor";
import ElliottAlertsPanel from "./ElliottAlertsPanel";
import ElliottProPanel from "./ElliottProPanel";
import ElliottProPanelV2 from "./ElliottProPanelV2";
import { useElliottV4 } from "../../../hooks/useElliottV4";
import { V4_OPTS_KEY, V4_OPTS_OFF, parseV4Opts, scaleV4Model, v4PriceUnit, type V4Opts } from "../../../lib/ta-command-center/chart/elliottV4Extras";
import { elliottMapItems, type MapOverlay } from "../../../lib/ta-command-center/chart/elliottMapScene";
import { useElliottHistory } from "../../../hooks/useElliottHistory";
import { wyckoffPro } from "../../../lib/quant-core/wyckoffPro/engine";
import { wyckoffProScreen } from "../../../lib/quant-core/wyckoffPro/screen";
import { WyProDeepBlock } from "./wyckoff/WyckoffProScreen";
import { wyckoffAnnotate } from "../../../lib/quant-core/wyckoffPro/annotate";
import { dayWeekLinks } from "../../../lib/quant-core/wyckoffPro/dw";
import ElliottCountPicker from "./ElliottCountPicker";
import { ElliottMineEditor } from "./ElliottMineEditor";
import { ElliottTreeEditor, MineViewToggles } from "./ElliottTreeEditor";
import { dragInTree, EMPTY_TREE, fitVersions, groupAt, machineTrees, placeInTree, savedOf, treeErrors, treeLevels, treeOf, treeStatus, type MineTree } from "../../../lib/quant-core/elliott/mineTree";
import { MINE_VIEW_ALL, type MineView } from "../../../lib/ta-command-center/chart/mineTreeScene";
import { checkMine, dragPoint, draftOf, EMPTY_DRAFT, machineDrafts, mineLevels, mineStatus, mineText, nextMineLabel, patternOf, refitPoints, type MineDraft } from "../../../lib/quant-core/elliott/mineCount";
import { barOf } from "../../../lib/ta-command-center/chart/elliottStdScene";
import { COUNT_LABELS, displayStatus, draftFromState, newVersionId, snapToCandle, validateUserCount, type UserCountPoint, type UserCountVersion } from "../../../lib/quant-core/elliott/userCount";
import { TA_INDICES } from "./TickerSelector";
import type { WyckoffResult } from "../../../lib/ta-command-center/detectors/wyckoffDetector";
import { calculateRSI, calculateMACD, calculateADX } from "../../../lib/ta-command-center/detectors/technicalOscillators";
import type { OhlcvBar, PatternMatch } from "../../../lib/ta-command-center/types";
import type { DrawingToolType, DrawnPrimitive, DomainPoint } from "../../../lib/ta-command-center/DrawingManager";
import type { AnalysisController as Controller } from "../../../lib/ta-command-center/AnalysisController";
import type { LayerState, LayerKey } from "../../../lib/ta-command-center/LayerManager";
import { usePatternDetail } from "../../../hooks/usePatterns";
import { insightsOf } from "../../../lib/ta-command-center/patterns/patternInsights";
import { alertOverlayItems, type PinAlert } from "../../../lib/ta-command-center/chart/alertOverlayScene";
import { alertTagRect, bellHitBox } from "../../../lib/ta-command-center/chart/OverlayPrimitive";
import { futureDates } from "../../../lib/ta-command-center/chart/futureDates";
import { patternFullSceneItems } from "../../../lib/ta-command-center/chart/patternFullScene";
import { cupHandleSceneItems } from "../../../lib/ta-command-center/chart/cupHandleScene";
import { cupHandleSceneV2Items } from "../../../lib/ta-command-center/chart/cupHandleSceneV2";
import { ihsSceneItems } from "../../../lib/ta-command-center/chart/ihsScene";
import { sepaSceneItems } from "../../../lib/ta-command-center/chart/sepaScene";
import { patternSketchSceneItems } from "../../../lib/ta-command-center/chart/patternSketchScene";
import { patternSketchGeometry } from "../../../lib/ta-command-center/patternSketch/patternSketchGeometry";
import { useTechnicalFilter } from "../../../hooks/useTechnicalFilter";
import { sepaGeometry } from "../../../lib/ta-command-center/sepa/sepaGeometry";
import { useSepa } from "../../../hooks/useSepa";
import { cupConfluence } from "../../../lib/ta-command-center/cupHandle/cupConfluence";
import { CupAlertBar, CupNoteHeader, cupMilestones } from "./smartnote/CupAlertBar";
import { IhsAlertBar, IhsNoteHeader, ihsMilestones } from "./smartnote/IhsAlertBar";
import PringInsightBlock from "./smartnote/PringInsightBlock";
import { pringChainMarkers, type PringInsightDoc } from "../../../hooks/usePringInsight";
import { alertActions, resolveAlertPrice, usePriceAlerts } from "../../../lib/priceAlerts";
import { cupKeyOf, ihsKeyOf, milestonesOf, noteIdFromKey, patternKeyOf, type Milestone } from "../../../lib/ta-command-center/patterns/milestones";
import type { PatternInsight } from "../../../lib/ta-command-center/patterns/patternInsights";
import { InsightAlertBar, InsightHeader } from "./smartnote/PatternInsightBar";
import { toChartWeekly } from "../../../lib/ta-command-center/chart/pringScene";
import { attachMapEvidence } from "../../../lib/ta-command-center/chart/insightMap";
import { insightPatternScene, isDrawingInsight, type InsightView } from "../../../lib/ta-command-center/chart/pringInsightFocus";
import { structure3Levels, structure3Markers, structure3SceneItems, structure3TfFor, type StructureMode } from "../../../lib/ta-command-center/chart/structure3Scene";
import { useStructureSummary } from "../../../hooks/useStructure";
import { useMsGarchBands } from "../../../hooks/useMsGarchBands";
import PriceActionPanel, { type PaAlerts } from "./PriceActionPanel";
import { paAlertDraft } from "../../../lib/price-action/alerts.ts";
import { usePriceAction } from "../../../hooks/usePriceAction";
import { buildPaView } from "../../../lib/price-action/view.ts";
import { isIndexTicker, normalizeVenue, venueTickSize } from "../../../lib/price-action/market.ts";
import { exchangePeriods } from "../../../lib/price-action/venueMove.ts";
import { PA_LAYER_LABEL_BUDGET, priceActionSceneItems } from "../../../lib/ta-command-center/chart/priceActionScene";
import { useStructure3, type Structure3Doc } from "../../../hooks/useStructure3";
import Mtf3Panel, { ReplayBar, type ReplayControl } from "./mtf3/Mtf3Panel";
import { STAGE_STYLE } from "./mtf3/StructureFrames";
import { useBmPrefs, useBaseMapLayer } from "./baseMap/useBaseMapLayer";
import { useDrawV2 } from "./useDrawV2";
import type { MarketRule } from "../../../lib/ta-command-center/draw2/position";
import { isDrawTool, isStroke, type DrawEngine, type DrawTool } from "../../../lib/ta-command-center/draw2/engine";
import { SNAP_LABEL } from "../../../lib/ta-command-center/draw2/snap";
import { BASE_MAP_LABEL_BUDGET } from "../../../lib/ta-command-center/chart/baseMapScene";
import { BOTH_LABEL_BUDGET, structureBesideBaseMap, structureLevelsBesideBaseMap, structureMarksOf } from "../../../lib/ta-command-center/chart/baseMapBeside";
import { STRUCTURE_OPEN_EVENT } from "./StructureCells";
import { buildStructure3 } from "../../../lib/quant-core/mtf3/doc";
import { mondayOf } from "../../../lib/ta-command-center/chart/pringScene";
import type { SignalLogEntry } from "../../../lib/ta-command-center/AIEngine";
import { suggestElliottPoints } from "../../../lib/ta-command-center/detectors/zigzagSuggest";
import type { VsaSignal } from "../../../lib/quant-core";
import type { Timeframe } from "../../../lib/ta-command-center/TimeframeController";
import { isDefaultSection, paneTitles, type IndicatorSettings } from "./workspace/indicatorSettings";
import ChartSignalsValidation from "./ChartSignalsValidation";
import { lastBarForming, seriesFreshness } from "../../../lib/ta-command-center/dataStatus";
import { applyLiveToFrame, dailyBarState } from "../../../lib/ta-command-center/liveBar";
import { elliottBriefParts, officialBriefParts } from "../../../lib/ta-command-center/brief/elliott";
import type { MarketQuote } from "../../../services/marketDataClient";
import SmcObOverlay, { SmcObNote } from "./SmcObOverlay";
import { STUDY_BASE, V2_TYPES, computeStudy, isPaneStudy, isStudyId, removeStudy, studyLabel, studyValueAt, updateStudy, type Study, type StudyId, type StudyType } from "../../../lib/ta-command-center/chart/studies";
import { priceDigitsFor, viPrice } from "../../../lib/ta-command-center/chart/viFormat";
import { TV_STYLE } from "../../../lib/ta-command-center/chart/indicatorStyle";
import { PLOT_SPEC, patchPlotStyle, plotColor, type PlotStyles } from "../../../lib/ta-command-center/chart/plotStyles";
import { atr as atrOf, cci as cciOf, mfi as mfiOf, obv as obvOf, parabolicSar, stochRsi as stochRsiOf, stochastic as stochOf, williamsR as willrOf } from "../../../lib/ta-command-center/detectors/extraIndicators";
import type { SeriesProvenance, SeriesQuality } from "../../../hooks/useTaSeries";
import PanelBoundary from "./workspace/PanelBoundary";
import { MA_SET, ema, ichimoku, sma, wma } from "../../../lib/ta-command-center/detectors/movingAverages";
import { BB_COLORS, ST_COLORS, bollingerBands, superTrend, type BollingerResult, type SuperTrendResult } from "../../../lib/ta-command-center/detectors/bandsTrend";
import { anchoredVwap, anchorIndexOf, buildVolumeProfile } from "../../../lib/quant-core";
import type { CorporateActionMark, PriceBasis } from "../../../hooks/useTaSeries";
import { useTaIntraday } from "../../../hooks/useTaIntraday";
import { useTaHours } from "../../../hooks/useTaHours";
import { useSeason } from "./season/useSeason";
import { useMultiTf } from "./multiTf/useMultiTf";
import { useTaFlow, type ForeignDay } from "../../../hooks/useTaFlow";
import OrderFlowPanel from "./OrderFlowPanel";
import FlowCenter from "./flowCenter/FlowCenter";
import FlowCenterV3 from "./flowCenter/FlowCenterV3";
import { useMarketFeatures } from "../../../hooks/useMarketFeatures";
import { aggregateToWeekly, isIntradayTf } from "../../../lib/ta-command-center/TimeframeController";
import { elliottMtf } from "../../../lib/quant-core/elliott/mtf";
import { elliottOscData, type ElliottState } from "../../../lib/quant-core/elliott";
import { elliottProjection } from "../../../lib/quant-core/elliott/projection";
import { intradayElliottState } from "../../../lib/quant-core/elliott/intraday";
import { buildWaveTree } from "../../../lib/quant-core/elliott/v3/waveTree";
import { evaluateLifecycle, scenariosFromTree } from "../../../lib/quant-core/elliott/v3/scenarios";
import { ELLIOTT_PRO_MODES, elliottProSummary, type ElliottProMode } from "../../../lib/ta-command-center/chart/elliottProScene";
import { elliottCountPoints } from "../../../lib/ta-command-center/chart/elliottScene";
import type { Analysis } from "../../../lib/quant-core";

// T-075: Trung tâm Thời gian tải lười — chỉ nạp mã khi cờ timeCenter bật VÀ tab đang mở (cờ tắt: không tải gì, y như main).
const MultiTfGrid = lazy(() => import("./multiTf/MultiTfGrid")); // T-254: chỉ tải khi bật Đa khung
const TimeEventsPanel = lazy(() => import("./timeEvents/TimeEventsPanel")); // T-292: chỉ tải khi bật Thời điểm và sự kiện
const SeasonPanel = lazy(() => import("./season/SeasonPanel")); // T-253: chỉ tải khi bật Mùa vụ
const TimeCenterPanel = lazy(() => import("./timeCenter/TimeCenterPanel"));

interface Props {
  bars: OhlcvBar[];
  /** Điện thoại: bảng phân tích đang mở hay không, do tab cha giữ (đổi mã là chart dựng lại, trạng thái trong chart mất). */
  mobileDock?: { current: boolean };
  ticker: string;
  onRequestTickerChange?: (ticker: string) => void;
  /** Mẫu hình vừa chọn ở Pattern Scanner (tầng cha) — khoanh vùng ngày trên biểu đồ. */
  highlightPattern?: PatternMatch | null;
  /** Ngày GDKHQ đã điều chỉnh trong chuỗi giá (Gateway /ta-series) — đánh dấu ■ trên biểu đồ. */
  corporateActions?: CorporateActionMark[];
  /** Nến ngày VN-Index — so sánh sức mạnh tương đối trong 9 phép thử Wyckoff (bỏ qua khi đang xem chỉ số). */
  benchmarkBars?: OhlcvBar[] | null;
  /** T-077: nguồn gốc chuỗi VN-Index (Trung tâm Thời gian v2 loại nến đang hình thành). */
  benchmarkProvenance?: SeriesProvenance | null;
  /** Super Chart: ô chọn mã đặt trong thanh đầu của workspace. */
  tickerSlot?: ReactNode;
  /** Super Chart: nguồn gốc dữ liệu (cơ sở giá, số phiên, khoảng ngày, cảnh báo) — hiện trong thanh đầu. */
  dataContext?: { priceBasis: PriceBasis; label: string; warnings: string[]; provenance?: SeriesProvenance | null; quality?: SeriesQuality } | null;
  /** Super Chart SC4: khoanh vùng mẫu hình được chọn ở bộ lọc (Pattern Scanner v2). */
  highlight?: ChartHighlight | null;
  /** Smart Note v2 (N3): chọn mã từ một bộ lọc -> mở Smart Note ở nhóm mô hình của bộ lọc đó (không tự vẽ lên chart — Q2). */
  noteFocus?: NoteFocus | null;
  /** Nến ngày HÔM NAY từ luồng giá SSI (nhịp 1 giây) — chỉ vẽ nến cuối + giá, không tính lại phân tích (xem TaCommandCenterTab). */
  liveBar?: OhlcvBar | null;
  /** Thời điểm nhận bản tin giá gần nhất (ms). */
  liveAt?: number | null;
  /** T-065 ĐĐ PR 8: quote đầy đủ mới nhất (gồm sổ lệnh 10 bước) từ cùng luồng giá — cho đồng hồ áp lực sổ lệnh. */
  liveQuote?: MarketQuote | null;
  /** Phiên theo trạng thái luồng (ATO / LO / BREAK / CLOSED …). */
  liveSession?: string | null;
  /** T-236: thời điểm luồng báo phiên (ISO) — trạng thái phiên cũ hơn 2 phút thì không dùng. */
  liveSessionAt?: string | null;
  /** T-054: tab con chứa chart đang hiện (TaVnIndexTab ẩn bằng display:none) — false -> Trung tâm Dòng tiền không gọi API. Mặc định true. */
  paneVisible?: boolean;
}

/** Kết quả MSG-prereg.md, xem backend/src/market/volatility/MSG-results.md. */

export interface ChartHighlight { start: string; end: string; label: string; n: number; fan?: FanTarget }
const TOOLS: { id: DrawingToolType; label: string; short: string; icon: typeof Square; key: string }[] = [
  { id: "trendline", label: "Trendline", short: "Trend", icon: TrendingUp, key: "Alt+T" },
  { id: "rectangle", label: "Zone", short: "Zone", icon: Square, key: "Alt+R" },
  { id: "fibonacci", label: "Fibonacci", short: "Fib", icon: Activity, key: "Alt+F" },
  { id: "fibTimeZone", label: "Fibonacci Time Zones (1 click)", short: "Fib time", icon: Clock3, key: "Alt+Z" },
];

const NO_ACTIONS: CorporateActionMark[] = [];
const NO_PRIMS: DrawnPrimitive[] = [], NO_POINTS: DomainPoint[] = [];
/** Bề rộng bảng chi tiết (px): mặc định 320 (Pha A, trước 292); kéo trong [240, 720] (không quá 60% workspace). */
const INSP_W_KEY = "gq.ta.inspectorW.v1", INSP_W_DEFAULT = 320, INSP_W_MIN = 240, INSP_W_MAX = 720;
const VSA_LABEL: Record<string, string> = {
  "Selling Climax": "SC", "Buying Climax": "BC", "Stopping Volume": "SV", "No Demand": "ND", "No Supply": "NS",
  Upthrust: "UT", Shakeout: "SO", Absorption: "ABS",
};
const SAVE_DEBOUNCE_MS = 1000;
const STRUCTURE_MODE_KEY = "gq:structureMode";
/** Phát lại cần đủ nến để có EMA100 + vùng so sánh phân vị dải MA. */
const REPLAY_MIN_BARS = 130;
const readStructureMode = (): StructureMode => {
  try { const v = window.localStorage.getItem(STRUCTURE_MODE_KEY); return v === "trade" || v === "deep" ? v : "overview"; } catch { return "overview"; }
};
const VERDICT_CHIP = { bull: "text-emerald-300 border-emerald-400/40", bear: "text-rose-300 border-rose-400/40", warn: "text-amber-300 border-amber-400/40", neutral: "text-cyan-200 border-cyan-400/30" } as const;

/** Gợi ý vẽ Elliott từ engine: 6 điểm 0–5 của kịch bản chính (điểm 5 chưa có -> cực trị nến cuối, tạm). null nếu không đủ. */
export function engineElliottPoints(st: ElliottState | null, bars: OhlcvBar[]): DomainPoint[] | null {
  const cnt = st?.scenario ? elliottCountPoints(st) : null;
  if (!cnt || !bars.length) return null;
  const pts = cnt.points.slice(0, 6).map((p) => ({ date: p.date, price: p.price }));
  if (pts.length === 5) {
    const last = bars[bars.length - 1];
    if (last.date <= pts[4].date) return null;
    pts.push({ date: last.date, price: st!.dir === "up" ? last.high : last.low });
  }
  const dates = new Set(bars.map((b) => b.date));
  return pts.length === 6 && pts.every((p) => dates.has(p.date)) ? pts : null;
}

/** Hình vẽ tay thuộc lớp nào: vẽ xong / nạp hình đã lưu -> tự bật lớp đó (mặc định các lớp đều tắt). */
const LAYER_OF_TOOL: Partial<Record<DrawnPrimitive["toolType"], "trendline" | "demandzone" | "elliott">> = {
  trendline: "trendline", rectangle: "demandzone", elliott: "elliott",
};
function enableLayersFor(controller: Controller, list: DrawnPrimitive[]) {
  for (const p of list) {
    const layer = LAYER_OF_TOOL[p.toolType];
    if (layer) controller.layers.enable(layer);
  }
}

export default function TVChartPanel({ bars, ticker, onRequestTickerChange, highlightPattern, corporateActions = NO_ACTIONS, benchmarkBars = null, benchmarkProvenance = null, tickerSlot, dataContext = null, highlight = null, noteFocus = null, liveBar = null, liveAt = null, liveQuote = null, liveSession = null, liveSessionAt = null, mobileDock, paneVisible = true }: Props) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const tvManagerRef = useRef<TVChartManager | null>(null);
  const controllerRef = useRef<AnalysisController | null>(null);
  const drawingPointerRef = useRef<number | null>(null);
  const loadedSymbolRef = useRef<string | null>(null);
  // Nội dung đã nạp/lưu gần nhất — chỉ lưu khi người dùng thật sự đổi hình vẽ (tránh ghi đè bản đám mây bằng bản cũ).
  const persistedRef = useRef<string>("[]");

  const [activeTool, setActiveTool] = useState<DrawingToolType | null>(null);
  // TA-T6a: công cụ hình chung đang chọn + bản nháp (các điểm đã bấm + điểm theo con trỏ) + menu chuột phải.
  const [activeShape, setActiveShape] = useState<ShapeKind | null>(null);
  const shapeDragRef = useRef<number | null>(null);
  /** T-247: phân biệt chạm một ngón (đặt điểm khi nhấc ngón) với chụm / vuốt khi đang cầm công cụ vẽ. */
  const touchGateRef = useRef(new TouchGate());
  // Smart Note v2 (N3): mô hình bộ lọc đang vẽ lên chart (lớp tạm; đổi mã thì tắt).
  const [noteDrawn, setNoteDrawn] = useState<NoteModel | null>(null);
  const { pringInsightV2, timeCenter, timeCenterV2, timeSeasonCheck, mtf3PanelV2, mtfBaseMap, mtfBaseSteps, mtfBaseBoard, mtfBaseLife, mtfBaseExit, elliottPanelV2, elliottMap, elliottOfficial, elliottStyle, elliottClear, elliottRead, elliottLineBtn, elliottMine2, elliottNest, wyckoffPanelV2 } = useMarketFeatures();
  const timeEnabled = timeCenter === true;
  const { taSetupLibrary } = useMarketFeatures(); // T-206: Thư viện setup trong Nhật ký tín hiệu — tắt: Nhật ký y như main.
  // T-231 S2 (FEATURE_PSV2_EW): mô hình Pattern Scanner trên chart thay nhãn Đỉnh/Đáy bằng đếm sóng Elliott (mô tả) — tắt: y như main.
  const { psv2Ew, snV3, snV4 } = useMarketFeatures();
  const { snPin } = useMarketFeatures(); // SN-PIN: ghim mô hình Smart Note lên chart theo tài khoản — tắt: không nút ghim, không tự vẽ (như main)
  const notePins = useNotePins(snPin === true);
  const { taBriefAutoload } = useMarketFeatures(); // T-235: Tổng quan = Bản tin tổng hợp (PR 5 gỡ bảng cũ); cờ con: nạp lười Gateway
  const [waveLabels, setWaveLabelsState] = useState<boolean>(() => { try { return window.localStorage.getItem("gq.ta.patternWaves") !== "0"; } catch { return true; } });
  const setWaveLabels = (v: boolean) => { setWaveLabelsState(v); try { window.localStorage.setItem("gq.ta.patternWaves", v ? "1" : "0"); } catch { /* riêng tư */ } };

  // PI-1 giữ trạng thái Hiện/Tắt và tài liệu chuỗi riêng.
  const [pi1MarkDoc, setPringMarkDoc] = useState<PringInsightDoc | null>(null);
  const [pringShown, setPringShown] = useState(false);

  // T-062: một chế độ chung cho inspector, cổ điển và sheet Thêm.
  const [insightView, setInsightView] = useState<InsightView>({ mode: "off" });
  const [insightDoc, setInsightDoc] = useState<PringInsightDoc | null>(null);
  const activeInsightDoc = insightDoc?.symbol === ticker.toUpperCase() ? insightDoc : null;

  // Marker effect nhận null ở cả hai chế độ off và pattern của v2.
  const pringMarkDoc = pringInsightV2 === true
    ? (insightView.mode === "chain" ? activeInsightDoc : null)
    : pi1MarkDoc;

  useEffect(() => {
    setPringShown(false);
    setPringMarkDoc(null);
    setInsightDoc(null);
    setInsightView({ mode: "off" });
  }, [ticker, pringInsightV2]);
  useEffect(() => { setNoteDrawn(null); }, [ticker]);
  // TA-T8: ô gõ chữ đang mở (id null = chữ mới) — toạ độ màn hình của điểm neo.
  const [textEdit, setTextEdit] = useState<{ id: string | null; kind: ShapeKind; point: DomainPoint; value: string; left: number; top: number } | null>(null);
  const [shapeDraft, setShapeDraft] = useState<{ kind: ShapeKind; points: DomainPoint[]; hover: DomainPoint | null } | null>(null);
  const [paFocus, setPaFocus] = useState<{date:string; key:string}>();
  const paDownRef = useRef<{ x: number; y: number } | null>(null); // vị trí bấm xuống: phân biệt bấm chọn nến với kéo (pan) biểu đồ
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; point: DomainPoint | null } | null>(null);
  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", esc); window.addEventListener("scroll", close, true);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); window.removeEventListener("scroll", close, true); };
  }, [ctxMenu]);
  const [primitives, setPrimitives] = useState<DrawnPrimitive[]>([]);
  const [layerState, setLayerState] = useState<LayerState | null>(null);
  const [log, setLog] = useState<SignalLogEntry[]>([]);
  const [smc, setSmc] = useState<SmcState>(EMPTY_SMC);
  const [vsa, setVsa] = useState<VsaSignal[]>([]);
  const [wyckoffResult, setWyckoffResult] = useState<WyckoffResult | null>(null);
  const [chochBacktest, setChochBacktest] = useState<ChochBacktest | null>(null);
  const [draftPrimitive, setDraftPrimitive] = useState<{ toolType: DrawingToolType; p1: DomainPoint; p2: DomainPoint } | null>(null);
  const [timeframe, setTimeframeState] = useState<Timeframe>("D");
  // T-237 F6: đổi khung chart sau khi vẽ -> mô hình khác khung (tuần trên chart ngày) bị tắt, không vẽ lệch nến.
  useEffect(() => { setNoteDrawn((m) => (drawnFitsTimeframe(m, timeframe) ? m : null)); }, [timeframe]);
  useEffect(() => {
    if (pringInsightV2 === true) setInsightView((v) => v.mode === "pattern" ? { mode: "pattern", key: null } : v);
  }, [timeframe, pringInsightV2]);
  // P4: khung intraday — chỉ tải nến phút khi người dùng chọn 1m/5m/15m/1H lần đầu; khung chờ áp dụng khi dữ liệu về.
  const [wantIntraday, setWantIntraday] = useState(false);
  const [pendingTf, setPendingTf] = useState<Timeframe | null>(null);
  // T-255 (cờ ta4h): khung 4 giờ dùng nến giờ lịch sử dài — chỉ tải khi chọn 4 giờ lần đầu. Cờ tắt: không tải, không có khung này.
  const { ta4h, taSeason, taMultiTf, taTimeEvents, timeCoreFix, taTimeContext, taTimeZone, taTimeSeason, dilutionV2, taTimePlan, taTimeOnchart, taTimeRefine, taTimeSources } = useMarketFeatures();
  // T-292 (cờ taTimeEvents): số nến làn sự kiện xin chừa bên phải; lớp tắt = 0.
  const [timeRoom, setTimeRoom] = useState(0);
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null); // T-306: chỗ gắn câu và thẻ của Thời điểm và sự kiện
  const [wantHours, setWantHours] = useState(false);
  const [volumeExtras, setVolumeExtras] = useState<{ profile: Analysis["profile"]; avwap: Analysis["avwap"]; orderFlow: Analysis["orderFlow"] } | null>(null);
  const orderFlow = volumeExtras?.orderFlow ?? null;
  const [currentBars, setCurrentBars] = useState<OhlcvBar[]>(bars);
  const [highlightRange, setHighlightRange] = useState<{ start: string; end: string } | null>(null);
  const [elliottDraft, setElliottDraft] = useState<DomainPoint[]>([]);
  const [fibExtensionMode, setFibExtensionMode] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "local" | "cloud" | "rejected">("idle");
  // T-247: báo MỘT lần cho mỗi mã khi tài khoản không nhận hình (quá 100 hình / quá 64 KB); lưu lại được thì mở khoá báo.
  const saveWarnedRef = useRef<string | null>(null);
  const noteSaved = (symbol: string, r: SyncOutcome) => {
    setSaveState(r.state);
    if (r.state === "cloud") saveWarnedRef.current = null;
    if (r.state !== "rejected" || saveWarnedRef.current === symbol) return;
    saveWarnedRef.current = symbol;
    toasts.push(`Hình vẽ ${symbol} chưa lưu được theo tài khoản: ${r.reason}. Hình vẫn còn trên máy này, xoá bớt hình không dùng để lưu lại.`);
  };
  // ---- Super Chart: bố cục (theo tài khoản), lựa chọn hình vẽ, bảng lệnh, toàn màn hình ----
  const [ws, setWs] = useWorkspace();
  // PA5: tab "Price Action" thay hẳn "Chỉ báo" (bỏ công tắc FEATURE_PA_DOCK); "indicators" đã lưu đọc thành Price Action.
  // T-075: cờ timeCenter bật -> "Backtest" đọc thành "Thời gian" (giá trị đã lưu không bị ghi đè; cờ tắt đọc lại thành Backtest).
  // T-098: cờ wyckoffPanelV2 bật -> tab "SMC · VSA · Wyckoff" đổi tên "Wyckoff" (id nội bộ "methods" giữ nguyên để không mất trạng thái đã lưu).
  const baseMapEnabled = mtfBaseMap === true;
  const { taDrawV2 } = useMarketFeatures(); // T-249: bộ thao tác vẽ mới + nét trắng — tắt: vẽ, chọn, kéo y như main
  const dockTabsBase = dockTabsFor(timeEnabled, baseMapEnabled);
  const dockTabs = useMemo(() => (wyckoffPanelV2 === true ? dockTabsBase.map((x) => (x.id === "methods" ? { ...x, label: "Wyckoff" } : x)) : dockTabsBase), [dockTabsBase, wyckoffPanelV2]);
  const dockTab = resolveDockTab(ws.dockTab, timeEnabled, baseMapEnabled);
  const cloudState = useCloudState();
  // A2: bố cục vừa đổi ở thiết bị khác (409) -> báo một lần.
  useEffect(() => { if (workspaceStore.notice) { toasts.push(workspaceStore.notice); workspaceStore.notice = null; } }, [cloudState]); // eslint-disable-line react-hooks/exhaustive-deps
  const [wsRef, wsWidth] = useWidth<HTMLElement>();
  const toasts = useToasts();
  // C11: trung tâm cảnh báo (giá · hình vẽ · chỉ báo · Elliott) — lần báo mới hiện thành thông báo trong ứng dụng.
  const onAlertEvent = useCallback((e: { message: string }) => toasts.push(e.message), [toasts]); // eslint-disable-line react-hooks/exhaustive-deps
  const alertApi = useAlertCenter(onAlertEvent);
  const addAlert = (d: CenterAlertDraft | null) => {
    setCtxMenu(null);
    if (!d) { toasts.push("Hình này chưa hỗ trợ cảnh báo (dùng đường ngang, đường xu hướng / tia ở khung ngày / tuần, hoặc vùng)."); return; }
    void alertApi.add(ticker, d).then((r) => toasts.push(ADD_MESSAGE[r]));
  };
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const v2Ref = useRef<DrawEngine | null>(null);
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [sheet, setSheet] = useState<null | "draw" | "layers" | "objects" | "more">(null);
  const inspectorBodyRef = useOverflowFlag<HTMLDivElement>(); // T-236 PR E (U8)
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Bảng chi tiết co giãn: kéo mép trái (hoặc ← → khi đang chọn tay nắm), bấm đúp để về mặc định. Nhớ theo máy (localStorage).
  const [inspW, setInspW] = useState<number>(() => { try { const v = Number(window.localStorage.getItem(INSP_W_KEY)); return v >= INSP_W_MIN && v <= INSP_W_MAX ? v : INSP_W_DEFAULT; } catch { return INSP_W_DEFAULT; } });
  const setInspWidth = (w: number) => {
    const max = Math.min(INSP_W_MAX, Math.max(INSP_W_MIN, Math.round((wsRef.current?.getBoundingClientRect().width ?? 1600) * 0.6)));
    const v = Math.round(Math.min(max, Math.max(INSP_W_MIN, w)));
    setInspW(v);
    try { window.localStorage.setItem(INSP_W_KEY, String(v)); } catch { /* chế độ riêng tư */ }
  };
  const inspDrag = useRef<{ x: number; w: number; id: number } | null>(null);
  const [mobilePaneOpen, setMobilePaneOpen] = useState<PaneKind[]>([]);
  const [mobilePanes, setMobilePanes] = useState<{ kind: PaneKind; open: boolean }[] | null>(null);
  // TA-T7 (Q5): bề rộng cửa sổ — dưới 1700px bảng chi tiết thu gọn thành ngăn kéo (mặc định đóng, nút ☰ mở) để chart rộng như TradingView.
  const [viewportW, setViewportW] = useState(() => (typeof window === "undefined" ? 0 : window.innerWidth));
  useEffect(() => {
    const on = () => setViewportW(window.innerWidth);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const [fullscreen, setFullscreen] = useState(false);
  const [rangeId, setRangeId] = useState<RangeId | null>(null);
  // Di động: dock mặc định thu gọn (chỉ hàng tab) để các bộ lọc ở ngay dưới; chạm tab mới mở.
  const [mobileDockOpen, setMobileDockOpen] = useState(() => mobileDock?.current ?? false);
  useEffect(() => { if (mobileDock) mobileDock.current = mobileDockOpen; }, [mobileDock, mobileDockOpen]);
  const [elliottTabReq, setElliottTabReq] = useState<{ tab: string; n: number } | null>(null);
  const [tvApi, setTvApi] = useState<TVChartManager | null>(null);
  // TA-T3: kiểu biểu đồ · thang giá · KL chồng lên giá (Q3) — áp lại mỗi khi chart được dựng lại (đổi mã / khung).
  const [chartPrefs, setChartPrefs] = useChartPrefs();
  const { taVolumeSmart } = useMarketFeatures(); // T-330
  const { cupDrawV2 } = useMarketFeatures(); // T-342
  const tvSmartRef = useRef(false); // pane KL do khối lượng thông minh giữ (effect lớp chạy trước phần tính)
  useEffect(() => {
    if (!tvApi) return;
    tvApi.setVolumeOverlay(chartPrefs.volOverlay && !tvSmartRef.current);
    tvApi.setChartType(chartPrefs.type);
    tvApi.setScaleMode(chartPrefs.scale, chartPrefs.inverted);
  }, [tvApi, chartPrefs]);
  const toggleScale = (m: "log" | "percent" | "indexed") => setChartPrefs({ scale: chartPrefs.scale === m ? "normal" : m });
  const dragRef = useRef<{ id: string; part: HitPart; index?: number; start: DomainPoint; orig: DrawnPrimitive; pointerId: number; moved: boolean } | null>(null);
  const layersRestoredRef = useRef(false);
  const dockRef = useRef<HTMLElement>(null);
  // E5 — Elliott: engine GET hai khung (tuần gộp từ chuỗi ngày), bản nháp "Gợi ý", bảng phân tích chi tiết.
  const mtf = useMemo(() => (bars.length >= 60 ? elliottMtf(bars) : null), [bars]);
  const weeklyBars = useMemo(() => aggregateToWeekly(bars), [bars]);
  const [elliottDetail, setElliottDetail] = useState(false);
  // DW1: cách đếm đang vẽ (0 = chính, 1–2 = phương án) — về "chính" khi đổi mã / khung / dữ liệu.
  const [elliottPick, setElliottPick] = useState(0);
  useEffect(() => { setElliottPick(0); }, [ticker, timeframe, mtf]); // eslint-disable-line react-hooks/exhaustive-deps
  // DW8: cách đếm chỉnh tay của tài khoản (theo mã + khung D/W) + trạng thái chỉnh sửa.
  const countTf = timeframe === "W" ? "W" : timeframe === "1H" || timeframe === "15m" ? timeframe : "D";
  const userCounts = useElliottUserCounts(ticker, countTf);
  const [countEditing, setCountEditing] = useState(false);
  const [countPlacing, setCountPlacing] = useState<number | null>(null);
  const countDraft = useUndo<UserCountPoint[]>([]);
  // EW-57: bản nháp của bản 2 (loại, bậc, dạng, điểm) và điểm đang kéo trên biểu đồ (chỉ ghi vào lịch sử hoàn tác khi thả).
  const mineDraft = useUndo<MineDraft>(EMPTY_DRAFT), [mineDrag, setMineDrag] = useState<{ k: number; points: UserCountPoint[] } | null>(null);
  const mineDragRef = useRef<{ k: number; pointerId: number; from: UserCountPoint[]; points: UserCountPoint[] } | null>(null);
  // EW-58: cây nhiều bậc, nhóm đang chỉnh, và lựa chọn ẩn/hiện (nhớ theo trình duyệt).
  const treeDraft = useUndo<MineTree>(EMPTY_TREE), [treeDrag, setTreeDrag] = useState<{ k: number; tree: MineTree } | null>(null), [treeSelRaw, setTreeSel] = useState(0);
  const treeDragRef = useRef<{ k: number; pointerId: number; from: MineTree; tree: MineTree } | null>(null);
  const [mineView, setMineViewState] = useState<MineView>(() => { try { return { ...MINE_VIEW_ALL, ...JSON.parse(window.localStorage.getItem("gq.ta.elliottMineView") ?? "{}") }; } catch { return MINE_VIEW_ALL; } });
  const setMineView = (v: MineView) => { setMineViewState(v); try { window.localStorage.setItem("gq.ta.elliottMineView", JSON.stringify(v)); } catch { /* riêng tư */ } };
  useEffect(() => { setCountEditing(false); setCountPlacing(null); setMineDrag(null); mineDragRef.current = null; setTreeDrag(null); treeDragRef.current = null; setTreeSel(0); }, [ticker, timeframe]);
  // T5 — Cấu trúc MTF: chỉ tải khi bật lớp; chế độ hiển thị nhớ trên máy.
  const [structureMode, setStructureModeState] = useState<StructureMode>(readStructureMode);
  const setStructureMode = (m: StructureMode) => { setStructureModeState(m); try { window.localStorage.setItem(STRUCTURE_MODE_KEY, m); } catch { /* bỏ qua */ } };
  const structurePanelRef = useRef<HTMLDivElement>(null);
  const structureOn = Boolean(layerState?.structure);
  // T-238: lớp "Nền giá" riêng (cờ mtfBaseMap), bật cùng Cấu trúc MTF được. Cờ tắt: luôn false, kể cả khi lớp còn nằm trong bố cục đã lưu.
  const baseMapOn = baseMapEnabled && Boolean(layerState?.baseMap);
  const bmPrefs = useBmPrefs();
  // MTF v3 (S6): Ngày · Tuần · Tháng từ Gateway /api/market/structure3.
  const structure = useStructure3(structureOn ? ticker : null);
  const structureSummary = useStructureSummary(structureOn);
  // Phát lại: chỉ số nến NGÀY; tính lại tài liệu v3 trên trình duyệt bằng CÙNG hàm buildStructure3 của Gateway (không Elliott).
  const [replayIdx, setReplayIdx] = useState<number | null>(null);
  useEffect(() => { setReplayIdx(null); }, [ticker]);
  const replayIdxDeferred = useDeferredValue(replayIdx);
  const replayOn = structureOn && replayIdxDeferred != null && (timeframe === "D" || timeframe === "W");
  const replayed = useMemo((): Structure3Doc | null => {
    if (!replayOn || !structure.data || (replayIdxDeferred as number) < REPLAY_MIN_BARS - 1) return null;
    const doc = buildStructure3(bars.slice(0, (replayIdxDeferred as number) + 1), { elliott: false });
    return { ...doc, symbol: structure.data.symbol, priceBasis: structure.data.priceBasis, evidence: structure.data.evidence } as Structure3Doc;
  }, [replayOn, bars, replayIdxDeferred, structure.data]);
  const structureDoc = replayed ?? structure.data;
  const replayAsOf = replayed && replayIdxDeferred != null ? (timeframe === "W" ? mondayOf(bars[replayIdxDeferred].date) : bars[replayIdxDeferred].date) : undefined;

  // R5: tham số chỉ báo theo tài khoản (mặc định = công thức chuẩn).
  const ind = ws.indicators;
  // TA-T5: hộp "Chỉ báo" (focus = mở thẳng tới chỉ báo, từ nút ⚙ trên chú giải).
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerFocus, setPickerFocus] = useState<LayerKey | null>(null);
  const [pickerStudy, setPickerStudy] = useState<StudyType | null>(null);
  const openSettings = (k: LayerKey) => { setPickerStudy(null); setPickerFocus(k); setPickerOpen(true); };
  const rsiResult = useMemo(() => calculateRSI(currentBars, ind.rsi.period, ind.rsi.method), [currentBars, ind.rsi.period, ind.rsi.method]);
  const macdResult = useMemo(() => calculateMACD(currentBars, ind.macd.fast, ind.macd.slow, ind.macd.signal), [currentBars, ind.macd.fast, ind.macd.slow, ind.macd.signal]);
  const adxResult = useMemo(() => calculateADX(currentBars, ind.adx.period), [currentBars, ind.adx.period]);
  useEffect(() => { tvApi?.setRsi(rsiResult.series); }, [tvApi, rsiResult]);
  useEffect(() => { tvApi?.setRsiLevels(ind.rsi.upper, ind.rsi.lower); tvApi?.setAdxLevel(ind.adx.threshold); }, [tvApi, ind.rsi.upper, ind.rsi.lower, ind.adx.threshold]);
  const setIndicators = (patch: Partial<IndicatorSettings>) => setWs({ indicators: { ...ws.indicators, ...patch } });
  const anchorFor = ind.avwap.anchors[ticker] ?? null;
  const setAnchor = (date: string | null) => {
    const anchors = { ...ind.avwap.anchors };
    if (date) anchors[ticker] = date; else delete anchors[ticker];
    setIndicators({ avwap: { anchors } });
  };
  const [anchorPick, setAnchorPick] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const settingsProps = {
    value: ind, onChange: (next: IndicatorSettings) => setWs({ indicators: next }), ticker, anchor: anchorFor,
    // Đóng menu / bảng trượt đang mở để nến không bị che khi bấm chọn ngày neo.
    onPickAnchor: () => { setSheet(null); closeOpenPopovers(); setAnchorPick(true); }, onClearAnchor: () => setAnchor(null),
  };

  /** A4: (mã | khung) của dữ liệu đang vẽ — để biết lần nạp tiếp là LÀM MỚI (giữ khung nhìn) hay đổi mã. */
  const dataKeyRef = useRef<string | null>(null);
  // ---- Khởi tạo / cập nhật bộ điều phối + biểu đồ khi dữ liệu đổi ----
  useEffect(() => {
    if (bars.length === 0) return;
    const isIndex = TA_INDICES.some((x) => x.symbol === ticker);
    if (!controllerRef.current) controllerRef.current = new AnalysisController(bars, { isIndex });
    else controllerRef.current.updateDailyBars(bars, { isIndex });
    const controller = controllerRef.current;
    const activeBars = controller.getCurrentBars();
    setCurrentBars(activeBars);

    if (!tvManagerRef.current && chartContainerRef.current) {
      tvManagerRef.current = new TVChartManager(chartContainerRef.current, activeBars, { theme: "glass" }); // T-011 P3: chuẩn kính tối
      const saved = workspaceStore.getSnapshot();
      tvManagerRef.current.applyPaneStretch(saved.paneStretch);
      tvManagerRef.current.setMagnet(saved.magnet);
      setTvApi(tvManagerRef.current);
      dataKeyRef.current = `${ticker}|${controller.getCurrentTimeframe()}`;
    } else if (tvManagerRef.current) {
      // A4: dữ liệu cùng mã + khung được làm mới -> giữ khung nhìn; đổi mã -> về 250 nến gần nhất.
      const key = `${ticker}|${controller.getCurrentTimeframe()}`;
      tvManagerRef.current.setData(activeBars, calculateRSI(activeBars).series, { keepView: dataKeyRef.current === key });
      dataKeyRef.current = key;
    }

    const unsubs = [
      controller.onPrimitivesUpdated(setPrimitives),
      controller.onLogUpdated(setLog),
      controller.onSmcUpdated((s) => {
        setSmc(s);
        setChochBacktest(controller.getChochBacktest());
        const a = controller.getAnalysis();
        setVolumeExtras(a ? { profile: a.profile, avwap: a.avwap, orderFlow: a.orderFlow } : null);
      }),
      controller.onVsaUpdated(setVsa),
      controller.onWyckoffUpdated(setWyckoffResult),
      controller.onLayersChanged(setLayerState),
      controller.onAnalysisError(setAnalysisError),
      controller.onTimeframeChanged(({ timeframe: tf, bars: newBars, refresh }) => {
        setTimeframeState(tf);
        setCurrentBars(newBars);
        tvManagerRef.current?.setData(newBars, calculateRSI(newBars).series, { keepView: Boolean(refresh) });
        dataKeyRef.current = `${(dataKeyRef.current ?? "").split("|")[0]}|${tf}`;
      }),
      controller.drawing.on("elliott:draft-updated", setElliottDraft),
      controller.drawing.on("fibExtension:changed", setFibExtensionMode),
      controller.drawing.on("primitive:draft-updated", setDraftPrimitive),
      controller.drawing.on("shape:draft-updated", setShapeDraft),
      controller.drawing.on("primitive:created", (p) => enableLayersFor(controller, [p])),
      controller.drawing.on("history:changed", setHistory),
    ];
    // Super Chart SC1: khôi phục lớp người dùng đã bật lần trước (một lần khi mở tab).
    if (!layersRestoredRef.current) {
      layersRestoredRef.current = true;
      controller.layers.setMany(fullLayers(workspaceStore.getSnapshot().layers, controller.getLayerState()));
    }
    setPrimitives(controller.drawing.getPrimitives());
    setLog(controller.getLog());
    setSmc(controller.getSmc());
    setVsa(controller.getVsa());
    setWyckoffResult(controller.getWyckoff());
    setChochBacktest(controller.getChochBacktest());
    setLayerState(controller.getLayerState());
    setTimeframeState(controller.getCurrentTimeframe());
    setElliottDraft(controller.drawing.getElliottDraft());
    setFibExtensionMode(controller.drawing.getFibExtensionMode());
    return () => unsubs.forEach((u) => u());
  }, [bars, ticker]);

  // VN-Index (tải riêng, có thể tới sau) -> 9 phép thử Wyckoff so sánh sức mạnh tương đối.
  useEffect(() => {
    if (bars.length === 0) return;
    controllerRef.current?.setBenchmark(TA_INDICES.some((x) => x.symbol === ticker) ? null : benchmarkBars?.length ? benchmarkBars : null);
  }, [benchmarkBars, bars, ticker]);

  useEffect(() => {
    if (!chartContainerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      const h = entries[0]?.contentRect.height;
      if (w && h && tvManagerRef.current) tvManagerRef.current.resize(w, h);
    });
    observer.observe(chartContainerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => {
    tvManagerRef.current?.destroy(); tvManagerRef.current = null;
    controllerRef.current?.destroy(); controllerRef.current = null;
  }, []);

  // ---- Hình vẽ theo mã + tài khoản: nạp khi đổi mã; ghi máy NGAY khi thay đổi, đẩy lên tài khoản sau 1 giây (đổi mã / rời tab thì đẩy luôn) ----
  const pendingSaveRef = useRef<{ symbol: string; scope: string; primitives: DrawnPrimitive[]; timer: ReturnType<typeof setTimeout> } | null>(null);
  const pushDrawings = (symbol: string, sent: DrawnPrimitive[]) => {
    setSaveState("local");
    void syncDrawings(symbol, sent).then((r) => {
      const controller = controllerRef.current;
      if (!controller || loadedSymbolRef.current !== symbol) return;
      noteSaved(symbol, r);
      // A2: thiết bị khác vừa lưu hình cho mã này -> đã GỘP; hình vẽ thêm trong lúc chờ mạng vẫn giữ.
      if (!r.merged) return;
      const best = mergeFrom(sent, controller.drawing.getPrimitives(), r.primitives);
      persistedRef.current = JSON.stringify(r.primitives);
      controller.drawing.replaceAll(best);
      enableLayersFor(controller, best);
      toasts.push(`Hình vẽ ${symbol} vừa được lưu ở thiết bị khác — đã gộp, giữ hình của cả hai.`);
    });
  };
  /** `leaving` = đổi mã / rời tab: đang kéo dở một hình thì hình về chỗ cũ trước, rồi lưu đúng danh sách đang có. */
  const flushDrawings = (leaving = false) => {
    if (leaving) {
      v2Ref.current?.abort();
      const from = loadedSymbolRef.current, now = controllerRef.current?.drawing.getPrimitives();
      if (from && now && JSON.stringify(now) !== persistedRef.current) {
        if (pendingSaveRef.current) clearTimeout(pendingSaveRef.current.timer);
        pendingSaveRef.current = { symbol: from, scope: pendingSaveRef.current?.scope ?? userScope(), primitives: now, timer: setTimeout(() => {}, 0) };
      }
    }
    const p = pendingSaveRef.current;
    if (!p) return;
    clearTimeout(p.timer);
    pendingSaveRef.current = null;
    // Vừa đăng xuất / đổi tài khoản: bản trên máy của tài khoản cũ đã ghi rồi, không đẩy hình đó sang tài khoản mới.
    if (p.scope === userScope()) pushDrawings(p.symbol, p.primitives);
  };
  const flushRef = useRef(flushDrawings);
  flushRef.current = flushDrawings;

  useEffect(() => {
    flushRef.current(true);
    const controller = controllerRef.current;
    if (!controller || !bars.length) return;
    let cancelled = false;
    loadedSymbolRef.current = null;
    const local = loadLocal(ticker);
    persistedRef.current = JSON.stringify(local.primitives);
    controller.drawing.replaceAll(local.primitives);
    enableLayersFor(controller, local.primitives);
    loadedSymbolRef.current = ticker;
    void loadCloud(ticker).then((cloud) => {
      if (cancelled || !cloud) return;
      // A2: máy chưa có thay đổi chưa đồng bộ -> dùng bản đám mây; có -> gộp theo id rồi đẩy lên (không so giờ máy khách).
      const current = controller.drawing.getPrimitives(), best = resolveOnLoad(local, cloud, current);
      if (pendingSaveRef.current) { clearTimeout(pendingSaveRef.current.timer); pendingSaveRef.current = null; }
      saveLocal(ticker, best);
      persistedRef.current = JSON.stringify(best.primitives);
      if (JSON.stringify(best.primitives) !== JSON.stringify(current)) {
        controller.drawing.replaceAll(best.primitives);
        enableLayersFor(controller, best.primitives);
      }
      if (!best.dirty) { setSaveState("cloud"); return; }
      pushDrawings(ticker, best.primitives);
    });
    return () => { cancelled = true; };
  }, [ticker, bars.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { flushRef.current(true); loadedSymbolRef.current = null; }, []);
  // Đóng / tải lại trang trong lúc còn chờ: ghi máy ngay (lúc đang kéo hình thì chưa ghi từng bước kéo).
  useEffect(() => {
    const keep = () => { const p = pendingSaveRef.current; if (p && p.scope === userScope()) keepLocal(p.symbol, p.primitives); };
    window.addEventListener("pagehide", keep);
    return () => window.removeEventListener("pagehide", keep);
  }, []);

  useEffect(() => {
    // Danh sách trong React có thể đi sau bộ vẽ một nhịp (vừa mở mã): chỉ lưu khi hai bên là một, nếu không sẽ ghi đè bằng danh sách cũ / rỗng.
    if (loadedSymbolRef.current !== ticker || controllerRef.current?.drawing.getPrimitives() !== primitives) return;
    const json = JSON.stringify(primitives), symbol = ticker, waiting = pendingSaveRef.current;
    if (json === persistedRef.current) return;
    persistedRef.current = json;
    if (waiting) clearTimeout(waiting.timer);
    if (!dragRef.current && !v2Ref.current?.dragging) keepLocal(symbol, primitives);
    pendingSaveRef.current = { symbol, scope: userScope(), primitives, timer: setTimeout(() => flushRef.current(), SAVE_DEBOUNCE_MS) };
  }, [primitives]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Marker: sự kiện quyền, BOS/CHoCH, Sweep, VSA ----
  useEffect(() => {
    if (!tvManagerRef.current || !layerState) return;
    const markers: ChartMarkerInput[] = [];
    const visibleDates = new Set(currentBars.map((b) => b.date));
    if (layerState.corporate && timeframe === "D") {
      corporateActions.forEach((c) => {
        if (visibleDates.has(c.date)) markers.push({ time: c.date, position: "belowBar", color: GQ_COLORS.amber, shape: "square", text: c.label });
      });
    }
    if (layerState.smc) {
      smc.bos.forEach((b) => markers.push({ time: b.date, position: b.type === "bullish" ? "belowBar" : "aboveBar", color: b.type === "bullish" ? GQ_COLORS.bull : GQ_COLORS.bear, shape: b.type === "bullish" ? "arrowUp" : "arrowDown", text: "" })); // BOS: chỉ mũi tên — nhãn chữ do lớp phủ quản lý ngân sách
      smc.choch.forEach((c) => markers.push({ time: c.date, position: c.type === "bullish" ? "belowBar" : "aboveBar", color: GQ_COLORS.amber, shape: "circle", text: "CHoCH" }));
      smc.sweeps.forEach((l) => {
        if (l.stateDate) markers.push({ time: l.stateDate, position: l.type === "EQL" ? "belowBar" : "aboveBar", color: GQ_COLORS.uv, shape: l.type === "EQL" ? "arrowUp" : "arrowDown", text: l.type === "EQL" ? "SSL Sweep" : "BSL Sweep" });
      });
    }
    if (layerState.vsa) {
      vsa.forEach((v) => markers.push({
        time: v.date, position: v.dir === "bullish" ? "belowBar" : "aboveBar",
        color: v.dir === "bullish" ? GQ_COLORS.bull : v.dir === "bearish" ? GQ_COLORS.bear : GQ_COLORS.uv, shape: "circle", text: VSA_LABEL[v.type] ?? v.type.slice(0, 4),
      }));
    }
    if (layerState.structure) markers.push(...structure3Markers(currentBars, timeframe, structureDoc, structureMode));
    if (layerState.orderflow && orderFlow) {
      for (const a of orderFlow.absorption) markers.push({ time: a.date, position: a.dir === "bullish" ? "belowBar" : "aboveBar", color: GQ_COLORS.uv, shape: "square", text: "ABS" });
      markers.push(...divergenceMarkers(orderFlow.divergences, currentBars));
    }
    // PI-1 giữ chuỗi ngày. Với v2, chỉ chế độ chuỗi mới cấp pringMarkDoc.
    if (pringMarkDoc && timeframe === "D") markers.push(...pringChainMarkers(pringMarkDoc, { bull: GQ_COLORS.bull, bear: GQ_COLORS.bear, warn: GQ_COLORS.amber, uv: GQ_COLORS.uv }));
    tvManagerRef.current.setMarkers(markers.filter((m) => visibleDates.has(m.time)));
  }, [smc, vsa, layerState, corporateActions, currentBars, timeframe, orderFlow, structureDoc, structureMode, pringMarkDoc]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Super Chart: nhớ lớp đang bật + preset tương ứng (theo tài khoản); bố cục đám mây sau đăng nhập ----
  useEffect(() => {
    if (!layerState || !layersRestoredRef.current) return;
    setWs((w) => ({ layers: layersToSave(layerState), preset: matchPreset(layerState, w.mine, presetsFor(elliottOfficial)) }));
  }, [layerState]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    void workspaceStore.loadCloud().then(() => {
      const c = controllerRef.current;
      if (c) c.layers.setMany(fullLayers(workspaceStore.getSnapshot().layers, c.getLayerState()));
    });
  }, []);
  useEffect(() => { tvManagerRef.current?.setMagnet(ws.magnet); }, [ws.magnet, tvApi]);
  // Đổi mã / khung: tự huỷ nét vẽ dở + bỏ chọn (anh duyệt, lựa chọn 4).
  const viewKeyRef = useRef(`${ticker}|${timeframe}`);
  useEffect(() => {
    const k = `${ticker}|${timeframe}`;
    if (viewKeyRef.current === k) return;
    const tickerChanged = viewKeyRef.current.split("|")[0] !== ticker;
    viewKeyRef.current = k;
    setSelectedId(null); setRangeId(null); setAnchorPick(false);
    // A1 (D-09/C-03): đổi mã bằng BẤT KỲ đường nào (ô mã, radar, bảng lệnh…) -> bỏ vùng khoanh mẫu hình của mã cũ.
    // Khoanh vùng mới đi kèm lần đổi mã (Pattern Scanner) được effect `highlight` đặt lại ngay sau (chạy sau effect này).
    if (tickerChanged) setHighlightRange(null);
    const c = controllerRef.current;
    if (v2Ref.current?.tool) v2Ref.current.pick(null);
    if (activeTool || draftPrimitive || elliottDraft.length) {
      c?.drawing.cancelDraw(); c?.drawing.cancelElliottDraft(); setActiveTool(null);
      toasts.push("Đã huỷ nét vẽ dở khi đổi mã / khung thời gian.");
    }
  }, [ticker, timeframe]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (selectedId && !primitives.some((p) => p.id === selectedId)) setSelectedId(null); }, [primitives, selectedId]);
  useEffect(() => {
    const on = () => setFullscreen(document.fullscreenElement === wsRef.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, [wsRef]);

  // ---- Pane chỉ báo (khối lượng, RSI) theo công tắc lớp ----
  useEffect(() => {
    const tv = tvManagerRef.current;
    if (!tv || !layerState) return;
    tv.setVolumeVisible(layerState.volume || (layerState.volSmart && tvSmartRef.current));
    tv.setRsiVisible(layerState.rsi);
  }, [layerState]);
  useEffect(() => { tvManagerRef.current?.setRsi(rsiResult.series); }, [rsiResult]);

  // ---- P4: nến phút SSI cho khung intraday (làm mới 60 giây trong phiên) ----
  // T-254 (cờ taMultiTf): chart phụ ở khung khác. Tắt -> không chart nào thêm, không tải gì thêm.
  const multiTf = useMultiTf(taMultiTf === true, timeframe, ta4h === true);
  const intraday = useTaIntraday(ticker, wantIntraday || multiTf.needMinutes);
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller || !intraday.bars.length) return;
    controller.setIntradayBars(intraday.bars);
    if (pendingTf && pendingTf !== "4H") { controller.setTimeframe(pendingTf); setPendingTf(null); }
  }, [intraday.bars]); // eslint-disable-line react-hooks/exhaustive-deps
  const hours = useTaHours(ticker, ta4h === true && (wantHours || multiTf.needHours));
  const hoursTickerRef = useRef(ticker);
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    if (hoursTickerRef.current !== ticker) {
      // Đổi mã khi đang xem 4 giờ: bỏ nến của mã cũ, tạm về Ngày cho tới khi nến giờ của mã mới về.
      hoursTickerRef.current = ticker;
      controller.setHourBars([]);
      if (controller.getCurrentTimeframe() === "4H") { controller.setTimeframe("D"); setPendingTf("4H"); return; }
    }
    if (!hours.bars.length) return;
    controller.setHourBars(hours.bars);
    if (pendingTf === "4H") { controller.setTimeframe("4H"); setPendingTf(null); }
  }, [hours.bars, ticker, pendingTf]);
  useEffect(() => { tvManagerRef.current?.setTimeVisible(isIntradayTf(timeframe)); }, [timeframe]);

  // ---- A3: trạng thái dữ liệu (nguồn · thời điểm · tươi / cũ) + nến cuối đang hình thành + chất lượng nến phút ----
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNowTick(Date.now()), 60_000); return () => clearInterval(id); }, []);
  const provenance = dataContext?.provenance ?? null;
  // Giá trực tiếp (05/12/2026): nến cuối của khung đang xem cập nhật theo luồng giá SSI mỗi giây — trước đây chuỗi nến chỉ tải một lần.
  const liveFresh = Boolean(liveBar && liveAt != null && nowTick - liveAt < 3 * 60_000);
  const displayBars = useMemo(() => applyLiveToFrame(timeframe, currentBars, bars, liveBar), [timeframe, currentBars, bars, liveBar]);
  useEffect(() => {
    if (!tvApi || displayBars === currentBars || !displayBars.length) return;
    tvApi.setData(displayBars, undefined, { keepView: true });
  }, [tvApi, displayBars, currentBars]);
  const freshness = useMemo(() => {
    const base = seriesFreshness(provenance, bars[bars.length - 1]?.date ?? null, nowTick);
    if (!liveBar || liveAt == null) return base;
    const t = new Date(liveAt + 7 * 3600_000).toISOString().slice(11, 19);
    return liveFresh
      ? { state: "live" as const, label: "Giá trực tiếp", detail: `Luồng giá SSI · nến ${liveBar.date} đang hình thành · bản tin lúc ${t}.` }
      : { state: "stale" as const, label: "Luồng giá ngắt", detail: `Luồng giá SSI không có bản tin mới từ ${t} — giá có thể chưa cập nhật.` };
  }, [provenance, bars, nowTick, liveBar, liveAt, liveFresh]);
  // T-235/T-236: nến NGÀY cuối đang hình thành (bản tin tính tầng 1 trên nến ngày đã đóng) — theo ngày, giờ chốt của sàn và phiên
  // của luồng (L1: trước đây chỉ so ngày → sau giờ đóng và sáng hôm sau vẫn báo "đang trong phiên", bỏ mất một nến đã đóng).
  const dailyBar = dailyBarState({
    lastDate: bars[bars.length - 1]?.date ?? null, partialToday: Boolean(provenance?.partialToday), liveDate: liveBar ? String(liveBar.date) : null,
    session: liveSession, sessionAt: liveSessionAt, exchange: liveQuote?.exchange ?? ticker, now: nowTick,
  });
  const dailyForming = dailyBar.forming;
  const formingOf = (tf: Timeframe) => lastBarForming(tf, bars[bars.length - 1]?.date ?? null, Boolean(provenance?.partialToday) || Boolean(liveBar), (tf === "4H" ? hours.live : intraday.live) || Boolean(liveBar), nowTick);
  const forming = formingOf(timeframe);
  useEffect(() => { tvApi?.setFormingLast(forming); }, [tvApi, forming, currentBars, displayBars]);
  // T-330 (cờ taVolumeSmart): khối lượng thông minh — chỉ khung Ngày, chỉ vẽ trong pane KL. Tắt: không tải, không tính, pane KL y như main.
  const vsOn = taVolumeSmart === true && Boolean(layerState?.volSmart) && timeframe === "D";
  tvSmartRef.current = vsOn;
  const vsContext = useVolumeContext(ticker, vsOn);
  const vsResult = useMemo(() => (vsOn && displayBars.length ? computeVolumeSmart(displayBars, vsContext ?? undefined, { forming }) : null), [vsOn, displayBars, vsContext, forming]);
  // Chỉ đụng tới pane KL khi đang bật hoặc vừa tắt: cờ / lớp tắt thì effect này không gọi gì (y như main).
  const vsApplied = useRef<TVChartManager | null>(null);
  useEffect(() => {
    if (!tvApi) return;
    if (vsOn) {
      // Dựng pane một lần lúc bật: gọi lại theo từng tick sẽ xếp pane lại và cắt ngang thao tác kéo.
      if (vsApplied.current !== tvApi) { tvApi.setVolumeOverlay(false); tvApi.setVolumeVisible(true); } // KL thông minh ở pane riêng, không chồng lên giá
      tvApi.setVolumeSmart(vsResult);
      vsApplied.current = tvApi;
    } else if (vsApplied.current === tvApi) {
      vsApplied.current = null;
      tvApi.setVolumeSmart(null); // gỡ TRƯỚC khi trả KL về chỗ cũ
      tvApi.setVolumeOverlay(chartPrefs.volOverlay);
      tvApi.setVolumeVisible(Boolean(layerState?.volume));
    }
  }, [tvApi, vsOn, vsResult, layerState?.volume, chartPrefs.volOverlay]);
  const iq = intraday.quality;
  const minIntraday = iq?.coarse && iq.effectiveResolution ? iq.effectiveResolution : null;
  useEffect(() => {
    // Nến phút của mã chỉ có độ phân giải thô (VD ảnh chụp 15 phút) -> không gộp thành nến 1m/5m giả: chuyển sang khung thực tế.
    if (!minIntraday || !isIntradayTf(timeframe)) return;
    const order = ["1m", "5m", "15m", "1H", "4H"];
    if (order.indexOf(timeframe) >= order.indexOf(minIntraday)) return;
    toasts.push(`Nến phút ${ticker} chỉ có độ phân giải ~${minIntraday} — đã chuyển sang khung ${minIntraday} (khung mịn hơn sẽ là nến giả).`);
    handleTimeframeChange(minIntraday as Timeframe);
  }, [minIntraday, timeframe]); // eslint-disable-line react-hooks/exhaustive-deps

  const srStatus = [
    `Biểu đồ ${ticker}, khung ${timeframe}.`, `Dữ liệu: ${freshness.label}.`, forming ? "Nến cuối đang hình thành." : "",
    activeTool ? `Đang vẽ ${TOOLS.find((t) => t.id === activeTool)?.label ?? activeTool}.` : "",
    analysisError ? "Phân tích lỗi." : "",
    ws.dockOpen ? `Bảng ${dockTabs.find((t) => t.id === dockTab)?.label ?? ""} đang mở.` : "",
  ].filter(Boolean).join(" ");

  // ---- P5: Order Flow (Delta/CVD, Absorption, Divergence, VPIN) + Khối ngoại — chỉ tải khi bật lớp ----
  const flowEnabled = Boolean(layerState?.orderflow || layerState?.foreign);
  // T-053 Trung tâm Dòng tiền (FEATURE_TA_FLOW_CENTER): nút "Tải dòng lệnh" trong ngăn — cờ tắt -> fcTape luôn false -> y như main.
  const { taFlowCenter, taFlowState } = useMarketFeatures();
  const { flowCenterV3 } = useMarketFeatures(); // T-102: giữ nguyên dòng trên (hàng rào cờ FlowCenter.test); cờ v3 chỉ hiệu lực khi taFlowCenter bật
  const { taIndicatorStyle } = useMarketFeatures(); // T-143 (Chart Pro C1): kiểu dáng chỉ báo — tắt: không ghi đè nào, chart y như main
  const plotStyles = taIndicatorStyle ? ws.plotStyles : NO_STYLES;
  useEffect(() => { tvApi?.setPlotStyles(plotStyles); }, [tvApi, plotStyles]);
  // T-144 (Chart Pro C2): 👁 trên chú giải ẩn / hiện mọi đường của lớp (lưu như kiểu dáng), rê chuột làm nổi đường.
  const legendLive = useMemo(() => {
    if (!taIndicatorStyle) return undefined;
    const st = ws.plotStyles;
    const isLayerHidden = (k: LayerKey) => Boolean(PLOT_SPEC[k]?.length) && PLOT_SPEC[k].every((p) => st[`${k}.${p.key}`]?.visible === false);
    // T-147: bản thêm ẩn / hiện bằng cờ `hidden` của bản (không dùng kiểu dáng từng đường).
    const isHidden = (k: LegendKey) => (isStudyId(k) ? Boolean(ws.studies.find((x) => x.id === k)?.hidden) : isLayerHidden(k));
    return {
      canHide: (k: LegendKey) => isStudyId(k) || Boolean(PLOT_SPEC[k]?.length), isHidden,
      onToggleVisible: (k: LegendKey) => {
        if (isStudyId(k)) {
          const next = updateStudy(ws.studies, k, { hidden: !isHidden(k) });
          tvApi?.setHiddenStudies(next.filter((x) => x.hidden).map((x) => x.id));
          startTransition(() => setWs({ studies: next }));
          return;
        }
        const show = isHidden(k), next = (PLOT_SPEC[k] ?? []).reduce((acc, p) => patchPlotStyle(acc, `${k}.${p.key}`, { visible: show }), st);
        // Mượt: chart đổi NGAY trong khung hình này (chỉ applyOptions); lưu bố cục + vẽ lại bảng để React làm nền (không chặn khung hình).
        tvApi?.setPlotStyles(next);
        startTransition(() => setWs({ plotStyles: next }));
      },
      onHover: (k: LegendKey | null) => tvApi?.highlightLayer(k),
    };
  }, [taIndicatorStyle, ws.plotStyles, ws.studies, tvApi]); // eslint-disable-line react-hooks/exhaustive-deps
  // T-145 (Chart Pro C3): công cụ pane — thứ tự + thu gọn lưu theo tài khoản, phóng to chỉ trong phiên. Cờ tắt: không gọi gì (bố cục y như main).
  const { taPaneTools } = useMarketFeatures();
  // T-146 (Chart Pro C5a): thanh trên gọn — nút Cấu trúc MTF vào menu Lớp & pane, dải KPI thành nút "Phiên". Cờ tắt: y như main.
  const { taToolbarV2 } = useMarketFeatures();
  const [maxPane, setMaxPane] = useState<PaneKind | null>(null);
  useEffect(() => { tvApi?.setPaneTools(taPaneTools ? { order: ws.paneOrder, collapsed: ws.paneCollapsed, max: maxPane } : null); }, [tvApi, taPaneTools, ws.paneOrder, ws.paneCollapsed, maxPane]);
  const paneToolsKey = taPaneTools ? `|${ws.paneOrder.join(",")}|${ws.paneCollapsed.join(",")}|${maxPane ?? ""}` : "";
  const paneToolsUi = useMemo(() => {
    if (!taPaneTools) return undefined;
    return {
      max: maxPane, collapsed: ws.paneCollapsed,
      onMove: (k: PaneKind, dir: -1 | 1) => {
        const cur = (tvApi?.paneLayout() ?? []).filter((x) => x.kind !== "price").map((x) => x.kind);
        const i = cur.indexOf(k), j = i + dir;
        if (i < 0 || j < 0 || j >= cur.length) return;
        [cur[i], cur[j]] = [cur[j], cur[i]];
        setWs({ paneOrder: [...cur, ...ws.paneOrder.filter((x) => !cur.includes(x))] });
      },
      onToggleMax: (k: PaneKind) => setMaxPane((m) => (m === k ? null : k)),
      onToggleCollapse: (k: PaneKind) => { setMaxPane(null); setWs({ paneCollapsed: ws.paneCollapsed.includes(k) ? ws.paneCollapsed.filter((x) => x !== k) : [...ws.paneCollapsed, k] }); },
    };
  }, [taPaneTools, maxPane, ws.paneCollapsed, ws.paneOrder, tvApi]); // eslint-disable-line react-hooks/exhaustive-deps
  const { flowPressure, bookRecorder, flowBand } = useMarketFeatures(); // T-065: mục Áp lực trong Trung tâm Dòng tiền (tắt: y như main)
  // fcTape giữ MÃ đã bấm tải (không phải boolean) -> đổi mã là tự hết hiệu lực ngay trong cùng lần render, không chờ effect.
  const [fcTapeFor, setFcTapeFor] = useState<string | null>(null);
  const fcTape = fcTapeFor === ticker;
  // fcVisible: ngăn Dòng tiền đang hiện (đặt từ effect sau khi biết dockShown) -> đóng ngăn / chuyển tab con là ngừng thăm dò /ta-flow.
  const [fcVisible, setFcVisible] = useState(false);
  // OB / FVG còn hiệu lực trên TOÀN chuỗi (smc.obs chỉ là 10 vùng vẽ) — tính lại khi phân tích đổi (smc đổi cùng nhịp).
  const fcZones = useMemo(() => {
    const a = taFlowCenter ? controllerRef.current?.getAnalysis() : null;
    if (!a) return { obs: [], fvgs: [] };
    return {
      obs: a.orderBlocks.filter((o) => o.status === "ACTIVE").map((o) => ({ top: o.top, bottom: o.bottom, dir: o.dir, status: o.status, date: o.date })),
      fvgs: a.fvgs.filter((g) => g.state === "OPEN" || g.state === "PARTIAL").map((g) => ({ top: g.top, bottom: g.bottom, dir: g.dir, status: g.state, date: g.startDate })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [smc, taFlowCenter]);
  const flow = useTaFlow(ticker, flowEnabled || (taFlowCenter && fcTape && fcVisible));
  useEffect(() => {
    controllerRef.current?.setFlowMinutes(layerState?.orderflow && flow.data ? flow.data.minutes : null);
  }, [flow.data, layerState?.orderflow]);
  useEffect(() => {
    const tv = tvManagerRef.current;
    if (!tv) return;
    tv.setFlowPane(layerState?.orderflow && orderFlow ? orderFlow.bars : null);
  }, [orderFlow, layerState?.orderflow]);
  useEffect(() => {
    const tv = tvManagerRef.current;
    if (!tv) return;
    if (!layerState?.foreign || isIntradayTf(timeframe) || !flow.data?.foreign.length) { tv.setForeignPane(null); return; }
    tv.setForeignPane(foreignByBar(currentBars, flow.data.foreign));
  }, [flow.data, layerState?.foreign, currentBars, timeframe]);
  // R3: nguồn + giới hạn hiển thị ngay trên tiêu đề pane.
  const basisShort = dataContext ? (dataContext.priceBasis === "ADJUSTED_CUMULATIVE" ? "giá điều chỉnh" : dataContext.priceBasis === "INDEX_POINTS" ? "điểm chỉ số" : dataContext.label) : null;
  const paneNotes = useMemo(() => paneNotesFor(orderFlow, flow.data?.coverage ?? null, currentBars.length, basisShort), [orderFlow, flow.data?.coverage, currentBars.length, basisShort]);
  // Vì sao pane Khối ngoại không hiện (thay vì im lặng biến mất).
  const foreignNote = foreignUnavailable(ticker, timeframe, Boolean(flow.data), flow.data?.foreign.length ?? 0);

  // ---- Bàn phím: ← → dịch 5 nến (Shift: 20), + − zoom, Home/End về đầu/cuối dữ liệu ----
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tv = tvManagerRef.current;
    if (!tv) return;
    if (v2.key(e.nativeEvent)) { e.preventDefault(); return; }
    const step = e.shiftKey ? 20 : 5;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => tv.panBars(-step), ArrowRight: () => tv.panBars(step),
      ArrowUp: () => tv.zoom(0.8), ArrowDown: () => tv.zoom(1.25), "+": () => tv.zoom(0.8), "=": () => tv.zoom(0.8), "-": () => tv.zoom(1.25),
      Home: () => tv.goToStart(), End: () => tv.goToEnd(),
      Escape: () => { v2.clear(); controllerRef.current?.drawing.cancelDraw(); setActiveTool(null); setActiveShape(null); setCtxMenu(null); setSelectedId(null); setAnchorPick(false); },
    };
    const act = actions[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  };

  // ---- 25/10: bộ EMA 21/50/100 · MA 200 và Ichimoku (lớp phủ giá, mặc định tắt) ----
  // TA-T5: 4 đường TB theo chu kỳ / kiểu người dùng chọn (mặc định EMA 21 · 50 · 100 · SMA 200 = đúng như trước). Mã đường (ema21…) giữ làm khoá nội bộ.
  const maLabel = useMemo(() => Object.fromEntries(MA_SET.map((m, j) => { const k = (j + 1) as 1 | 2 | 3 | 4; const t = ind.ma[`t${k}`]; return [m.id, `${t === "ema" ? "EMA" : t === "wma" ? "WMA" : "MA"} ${ind.ma[`p${k}`]}`]; })) as Record<string, string>, [ind.ma]);
  const maValues = useMemo(() => {
    if (!layerState?.maSet) return null;
    return maSetValues(currentBars, ind.ma);
  }, [layerState?.maSet, currentBars, ind.ma]);
  // Pha B: tham số Ichimoku chỉnh được (mặc định 9 / 26 / 52, dịch 26 — như trước).
  const ichiValues = useMemo(() => (layerState?.ichimoku ? ichimoku(currentBars, ind.ichimoku) : null), [layerState?.ichimoku, currentBars, ind.ichimoku]);
  useEffect(() => {
    tvApi?.setOverlayLines("ma", maValues ? maSetLines(maValues) : null);
  }, [tvApi, maValues]);
  // T-254: chart phụ tính cùng bộ đường trên nến của khung nó.
  const companionMa = useMemo(() => (layerState?.maSet ? (b: OhlcvBar[]) => maSetLines(maSetValues(b, ind.ma)) : null), [layerState?.maSet, ind.ma]);
  useEffect(() => {
    tvApi?.setOverlayLines("ichi", ichiValues ? [
      { id: "tenkan", color: ICHI_COLORS.tenkan, values: ichiValues.tenkan },
      { id: "kijun", color: ICHI_COLORS.kijun, values: ichiValues.kijun },
      { id: "chikou", color: ICHI_COLORS.chikou, values: ichiValues.chikou },
    ] : null);
  }, [tvApi, ichiValues]);
  const bbValues = useMemo(() => (layerState?.bollinger ? bollingerBands(currentBars, ind.bollinger) : null), [layerState?.bollinger, currentBars, ind.bollinger]);
  const stValues = useMemo(() => (layerState?.supertrend ? superTrend(currentBars, ind.supertrend) : null), [layerState?.supertrend, currentBars, ind.supertrend]);
  useEffect(() => {
    tvApi?.setOverlayLines("bb", bbValues ? [
      // TA-T2 (Q2): Bollinger màu mặc định TradingView (Basis xanh dương, Upper đỏ, Lower xanh lá).
      { id: "upper", color: TV_STYLE.bb.upper, values: bbValues.upper },
      { id: "mid", color: TV_STYLE.bb.mid, values: bbValues.mid },
      { id: "lower", color: TV_STYLE.bb.lower, values: bbValues.lower },
    ] : null);
  }, [tvApi, bbValues]);
  const priceDigits = useMemo(() => priceDigitsFor(currentBars), [currentBars]);
  // Pha B: bước / tối đa PSAR chỉnh được (bước = điểm khởi đầu = mức tăng; mặc định 0,02 / 0,2 như trước).
  const psarV = useMemo(() => (layerState?.psar ? parabolicSar(currentBars, { start: ind.psar.step, increment: ind.psar.step, maximum: ind.psar.max }) : null), [layerState?.psar, currentBars, ind.psar]);
  const priceExtras = useMemo(() => priceExtrasReader(maValues, ichiValues, bbValues, stValues, priceDigits, psarV, maLabel, plotStyles), [maValues, ichiValues, bbValues, stValues, priceDigits, psarV, maLabel, plotStyles]);
  // MS-GARCH là dải từ hiện tại nên chỉ có ở khung ngày, không vẽ khi đang xem lại lịch sử.
  const msgarchOn = Boolean(layerState?.msgarch);
  const msgarchApplies = timeframe === "D" && replayIdxDeferred == null;
  const msgarch = useMsGarchBands(msgarchOn && msgarchApplies ? ticker : null);
  const msgarchBands = msgarchOn && msgarchApplies && msgarch.doc?.available ? msgarch.doc.bands ?? null : null;

  // ---- R4: pane MACD / ADX (khung phụ, bật/tắt bằng lớp macd / adx) ----
  useEffect(() => {
    const tv = tvManagerRef.current;
    if (!tv) return;
    tv.setMacdPane(layerState?.macd ? currentBars.map((b, i) => ({ date: b.date, macd: macdResult.macdLine[i], signal: macdResult.signalLine[i], hist: macdResult.histogram[i] })) : null);
  }, [layerState?.macd, currentBars, macdResult]);
  useEffect(() => {
    const tv = tvManagerRef.current;
    if (!tv) return;
    tv.setAdxPane(layerState?.adx ? currentBars.map((b, i) => ({ date: b.date, adx: adxResult.series[i], plus: adxResult.plusDI[i], minus: adxResult.minusDI[i] })) : null);
  }, [layerState?.adx, currentBars, adxResult]);
  // ---- TA-T4 (Q6): Stochastic · Stoch RSI · ATR · OBV · MFI (pane) + Parabolic SAR (phủ giá) — chỉ tính khi bật lớp ----
  const stochV = useMemo(() => (layerState?.stoch ? stochOf(currentBars, ind.stoch) : null), [layerState?.stoch, currentBars, ind.stoch]);
  const stochRsiV = useMemo(() => (layerState?.stochRsi ? stochRsiOf(currentBars, ind.stochRsi) : null), [layerState?.stochRsi, currentBars, ind.stochRsi]);
  const atrV = useMemo(() => (layerState?.atr ? atrOf(currentBars, ind.atr.period) : null), [layerState?.atr, currentBars, ind.atr.period]);
  const obvV = useMemo(() => (layerState?.obv ? obvOf(currentBars) : null), [layerState?.obv, currentBars]);
  const mfiV = useMemo(() => (layerState?.mfi ? mfiOf(currentBars, ind.mfi.period) : null), [layerState?.mfi, currentBars, ind.mfi.period]);
  // Pha B (03/12/2026): CCI · Williams %R (pane) và TB khối lượng (trên pane KL) — chỉ tính khi bật lớp.
  const cciV = useMemo(() => (layerState?.cci ? cciOf(currentBars, ind.cci.period) : null), [layerState?.cci, currentBars, ind.cci.period]);
  const willrV = useMemo(() => (layerState?.willr ? willrOf(currentBars, ind.willr.period) : null), [layerState?.willr, currentBars, ind.willr.period]);
  const volMaV = useMemo(() => (layerState?.volMa ? sma(currentBars.map((b) => b.volume), ind.volMa.period) : null), [layerState?.volMa, currentBars, ind.volMa.period]);
  useEffect(() => {
    tvManagerRef.current?.setVolumeMa(volMaV ? currentBars.map((b, i) => ({ date: b.date, value: volMaV[i] })) : null);
  }, [volMaV, layerState?.volume, chartPrefs.volOverlay]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const tv = tvManagerRef.current;
    if (!tv) return;
    const dates = currentBars.map((b) => b.date);
    const lv8020 = [{ price: 80 }, { price: 50, dotted: true }, { price: 20 }];
    // Pha B: ngưỡng Stoch / MFI chỉnh được (mặc định 80 / 20 = như trước).
    const lvOf = (hi: number, lo: number) => [{ price: hi }, { price: 50, dotted: true }, { price: lo }];
    const sLv = ind.stoch, mLv = ind.mfi;
    tv.setOscPane("stoch", stochV ? { dates, lines: [{ values: stochV.k, color: TV_STYLE.stoch.k }, { values: stochV.d, color: TV_STYLE.stoch.d }], levels: lvOf(sLv.upper, sLv.lower), band: { lo: sLv.lower, hi: sLv.upper, color: TV_STYLE.stoch.band } } : null);
    tv.setOscPane("stochRsi", stochRsiV ? { dates, lines: [{ values: stochRsiV.k, color: TV_STYLE.stoch.k }, { values: stochRsiV.d, color: TV_STYLE.stoch.d }], levels: lv8020, band: { lo: 20, hi: 80, color: TV_STYLE.stoch.band } } : null);
    tv.setOscPane("atr", atrV ? { dates, lines: [{ values: atrV, color: TV_STYLE.atr }], format: "price" } : null);
    tv.setOscPane("obv", obvV ? { dates, lines: [{ values: obvV, color: TV_STYLE.obv }], format: "volume" } : null);
    tv.setOscPane("mfi", mfiV ? { dates, lines: [{ values: mfiV, color: TV_STYLE.mfi.line }], levels: lvOf(mLv.upper, mLv.lower), band: { lo: mLv.lower, hi: mLv.upper, color: TV_STYLE.mfi.band } } : null);
    tv.setOscPane("cci", cciV ? { dates, lines: [{ values: cciV, color: TV_STYLE.cci.line }], levels: [{ price: 100 }, { price: 0, dotted: true }, { price: -100 }], band: { lo: -100, hi: 100, color: TV_STYLE.cci.band } } : null);
    tv.setOscPane("willr", willrV ? { dates, lines: [{ values: willrV, color: TV_STYLE.willr.line }], levels: [{ price: -20 }, { price: -50, dotted: true }, { price: -80 }], band: { lo: -80, hi: -20, color: TV_STYLE.willr.band } } : null);
    tv.setPsar(psarV ? currentBars.map((b, i) => ({ date: b.date, value: psarV.sar[i] })) : null);
  }, [currentBars, stochV, stochRsiV, atrV, obvV, mfiV, psarV, cciV, willrV, ind.stoch.upper, ind.stoch.lower, ind.mfi.upper, ind.mfi.lower]); // eslint-disable-line react-hooks/exhaustive-deps
  // R4: giá trị từng pane tại nến dưới crosshair.
  const paneValue = useMemo(() => paneValueReader({ bars: currentBars, rsi: rsiResult, macd: macdResult, adx: adxResult, flow: orderFlow?.bars ?? null, extra: { stoch: stochV, stochRsi: stochRsiV, atr: atrV, obv: obvV, mfi: mfiV, cci: cciV, willr: willrV },
    foreign: layerState?.foreign && !isIntradayTf(timeframe) && flow.data?.foreign.length ? foreignByBar(currentBars, flow.data.foreign) : null }),
  [currentBars, rsiResult, macdResult, adxResult, orderFlow, layerState?.foreign, timeframe, flow.data, stochV, stochRsiV, atrV, obvV, mfiV, cciV, willrV]);

  // ---- T-147 (Chart Pro C4, cờ taMultiStudy): bản thêm của chỉ báo (tối đa 6) — cờ tắt: không vẽ, không gọi gì (y như main) ----
  const { taMultiStudy, taChartExtras: taChartExtrasOn, taStudiesV2 } = useMarketFeatures();
  // T-150 (C6, cờ taStudiesV2): cờ tắt -> bản loại mới (nếu có trong dữ liệu) không vẽ; bản C4 y như trước.
  const studies = useMemo(() => (taMultiStudy ? (taStudiesV2 ? ws.studies : ws.studies.filter((s) => !V2_TYPES.includes(s.type))) : NO_STUDIES), [taMultiStudy, taStudiesV2, ws.studies]);
  // T-149: nhãn Cao / Thấp vùng đang nhìn (cờ taChartExtras; tắt khi chưa từng bật = không gọi gì).
  useEffect(() => { tvApi?.setHighLowLabels(taChartExtrasOn); }, [tvApi, taChartExtrasOn]);
  const studyData = useMemo(() => studies.map((s) => ({ s, d: computeStudy(s, currentBars, timeframe) })), [studies, currentBars, timeframe]);
  const drawnStudies = useRef<Map<StudyId, string>>(new Map());
  useEffect(() => {
    if (!tvApi) return;
    const dates = currentBars.map((b) => b.date);
    const now = new Map<StudyId, string>();
    for (const { s, d } of studyData) {
      now.set(s.id, s.type);
      // T-151: cùng khoá nhưng đổi loại (VD đồng bộ bố cục từ tab khác: ROC -> Aroon) -> gỡ pane / đường cũ để dựng lại đúng số đường, mức, định dạng.
      const was = drawnStudies.current.get(s.id);
      if (was && was !== s.type) { tvApi.setOscPane(s.id, null); tvApi.setOverlayLines(s.id, null); }
      if (isPaneStudy(s.type)) {
        tvApi.setOscPane(s.id, { dates, lines: d.lines.map((l, j) => ({ values: l.values, color: l.color ?? (j === 0 ? s.color : "#FF6D00") })),
          levels: d.levels?.map((price) => ({ price })), band: d.band ? { lo: d.band[0], hi: d.band[1], color: "rgba(126,87,194,0.08)" } : undefined, format: s.type === "atr" ? "price" : d.format });
      } else {
        tvApi.setOverlayLines(s.id, d.lines.map((l) => ({ id: l.id, color: l.color ?? s.color, dashed: (s.type === "bb" && l.id === "mid") || l.style === "dashed", dots: l.style === "dots", values: l.values })));
      }
    }
    for (const id of drawnStudies.current.keys()) if (!now.has(id)) { tvApi.setOscPane(id, null); tvApi.setOverlayLines(id, null); }
    // Bản đổi loại (pane <-> lớp phủ) dưới cùng khoá: gỡ phần cũ.
    for (const { s } of studyData) { if (isPaneStudy(s.type)) tvApi.setOverlayLines(s.id, null); else tvApi.setOscPane(s.id, null); }
    drawnStudies.current = now;
    tvApi.setHiddenStudies(studies.filter((s) => s.hidden).map((s) => s.id));
  }, [tvApi, studyData, currentBars, studies]);
  const studyById = useMemo(() => new Map(studyData.map((x) => [x.s.id, x])), [studyData]);
  const priceExtrasAll = useMemo(() => {
    const over = studyData.filter((x) => !isPaneStudy(x.s.type));
    if (!over.length) return priceExtras;
    const f = (v: number) => viPrice(v, priceDigits);
    return (i: number) => [...priceExtras(i), ...over.map(({ s, d }) => ({ label: studyLabel(s), color: s.color, value: studyValueAt(d, i, f), group: s.id as LegendKey }))];
  }, [priceExtras, studyData, priceDigits]);
  const paneValueAll = useMemo(() => (studyById.size ? (kind: string, i: number) => {
    const x = isStudyId(kind) ? studyById.get(kind) : undefined;
    if (!x) return paneValue(kind, i);
    return studyValueAt(x.d, i, (v) => (x.s.type === "atr" ? viPrice(v, priceDigits) : x.s.type === "ad" ? fmtBig(v) : x.s.type === "trix" ? v.toFixed(3).replace(".", ",") : v.toFixed(1).replace(".", ",")));
  } : paneValue), [paneValue, studyById, priceDigits]);
  // T-330: dòng trạng thái của pane KL — nến cuối: câu kết luận + nhịp cùng giờ; nến cũ: chỉ số đo của nến đó.
  const vsStatus = useMemo(() => (vsResult ? { volume: (i: number) => volumeStatusLine(vsResult, i) } : undefined), [vsResult]);
  const paneTitleAll = useMemo(() => {
    const base: Partial<Record<PaneKind, string>> = paneTitles(ind);
    for (const { s } of studyData) if (isPaneStudy(s.type)) base[s.id] = studyLabel(s);
    return base;
  }, [ind, studyData]);
  const studiesKey = studyData.map((x) => x.s.id + x.s.type).join("");
  const setStudies = (next: Study[]) => setWs({ studies: next });
  const closeLegend = (k: LegendKey) => { if (isStudyId(k)) setStudies(removeStudy(ws.studies, k)); else toggleLayer(k); };
  const legendSettings = (k: LegendKey) => { const x = isStudyId(k) ? studyById.get(k) : undefined; if (x && !STUDY_BASE[x.s.type]) { setPickerStudy(x.s.type); setPickerFocus(null); setPickerOpen(true); return; } openSettings(x ? STUDY_BASE[x.s.type]! : (k as LayerKey)); };

  // ---- Elliott Oscillator (khung phụ, bật/tắt bằng lớp elliottOsc) ----
  useEffect(() => {
    const tv = tvManagerRef.current;
    if (!tv) return;
    tv.setElliottOscPane(layerState?.elliottOsc && currentBars.length > 40 ? elliottOscData(currentBars) : null);
  }, [layerState?.elliottOsc, currentBars]);

  // Đếm sóng tự động cho khung đang xem: D = khung ngày (+ đếm tuần ghim vào nến ngày), W = khung tuần; khung khác không vẽ.
  const countViolations = useMemo(() => (countEditing && !elliottMine2 ? validateUserCount(countDraft.value, currentBars, elliottStyle) : []), [elliottMine2, countEditing, countDraft.value, currentBars, elliottStyle]);
  const mineNow = useMemo(() => (mineDrag ? { ...mineDraft.value, points: mineDrag.points } : mineDraft.value), [mineDraft.value, mineDrag]);
  const mineActive = useMemo(() => (elliottMine2 && userCounts.active ? { ...userCounts.active, points: refitPoints(userCounts.active.points, currentBars) } : null), [elliottMine2, userCounts.active, currentBars]);
  const treeNow = treeDrag?.tree ?? treeDraft.value, treeSel = treeSelRaw <= treeNow.subs.length ? treeSelRaw : 0;
  const treeActive = useMemo(() => (elliottNest && userCounts.active ? treeOf(userCounts.active, currentBars) : null), [elliottNest, userCounts.active, currentBars]);
  const treeBad = useMemo(() => (elliottNest && countEditing ? treeErrors(treeNow, currentBars).length : 0), [elliottNest, countEditing, treeNow, currentBars]);
  const mineScene = useMemo(() => {
    if (elliottNest) {
      const t = countEditing ? treeNow : treeActive;
      return t && { points: t.points, editing: countEditing, violations: countEditing ? treeBad : userCounts.active!.violations.length,
        tree: { groups: [t, ...t.subs], sel: treeSel, levels: treeLevels(t), active: treeDrag?.k ?? countPlacing, view: mineView } };
    }
    if (elliottMine2) {
      const d = countEditing ? mineNow : mineActive ? draftOf(mineActive) : null;
      return d && { points: d.points, editing: countEditing, violations: countEditing ? checkMine(d, currentBars).errors.length : mineActive!.violations.length,
        v2: { degree: d.degree, levels: mineLevels(d), active: mineDrag?.k ?? countPlacing } };
    }
    if (countEditing) return { points: countDraft.value, editing: true, violations: countViolations.length };
    const a = userCounts.active;
    return a ? { points: a.points, editing: false, violations: a.violations.length, std: elliottStyle } : null;
  }, [countEditing, countDraft.value, countViolations, userCounts.active, elliottStyle, elliottMine2, mineNow, mineActive, mineDrag, countPlacing, currentBars, elliottNest, treeNow, treeActive, treeBad, treeSel, treeDrag, mineView]);
  // DW9: Elliott khung trong ngày (1H / 15m) tính trên chính nến đang xem.
  const intradayElliott = useMemo(() => intradayElliottState(currentBars, timeframe), [currentBars, timeframe]);
  // EP1: cây sóng nhiều bậc (engine v3) trên chính khung đang xem (D / W / 1H / 15m).
  const v3Candles = useMemo(() => (["D", "W", "1H", "15m"].includes(timeframe) && currentBars.length >= 60
    ? currentBars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume })) : null), [currentBars, timeframe]);
  const waveTree = useMemo(() => (v3Candles ? buildWaveTree(v3Candles) : null), [v3Candles]);
  // EP2: kịch bản ĐÃ XÁC NHẬN (cây trên pivot đã xác nhận — đúng thứ được ghi sổ) + vòng đời; thêm kịch bản "tạm" của chặng đang chạy.
  const v3Scenarios = useMemo(() => {
    if (!v3Candles) return [];
    const confirmed = scenariosFromTree(buildWaveTree(v3Candles, { confirmedOnly: true }), v3Candles, ticker);
    const live = scenariosFromTree(waveTree, v3Candles, ticker).filter((s) => s.provisional && !confirmed.some((c) => c.template === s.template && c.level === s.level));
    return [...confirmed, ...live].map((sc) => ({ sc, lc: evaluateLifecycle(sc, v3Candles) }));
  }, [v3Candles, waveTree, ticker]);
  // EP3: chế độ lớp Elliott Pro (nhớ theo trình duyệt — tiện ích riêng của người xem); mặc định "Phác đồ".
  const [proMode, setProModeState] = useState<ElliottProMode>(() => {
    try { const v = window.localStorage.getItem("gq.ta.elliottProMode"); return v === "compact" || v === "deep" ? v : "chart"; } catch { return "chart"; }
  });
  const setProMode = (m: ElliottProMode) => { setProModeState(m); try { window.localStorage.setItem("gq.ta.elliottProMode", m); } catch { /* riêng tư */ } };
  const elliottProInput = useMemo(() => (waveTree ? { tree: waveTree, scenarios: v3Scenarios, mode: proMode } : null), [waveTree, v3Scenarios, proMode]);
  const elliottProText = useMemo(() => (elliottProInput ? elliottProSummary(elliottProInput) : null), [elliottProInput]);
  // T-236 (L17): Bản tin đọc cấu trúc sóng (hướng sóng con đang chạy, nguồn từng vế), không tách chuỗi tóm tắt.
  const elliottParts = useMemo(() => (waveTree ? elliottBriefParts(waveTree, v3Scenarios) : null), [waveTree, v3Scenarios]);
  // EW5: lớp Elliott v4 (ew-v4.2, lịch sử dài Gateway) — chỉ tải khi bật lớp; chỉ vẽ trên khung Ngày / Tuần.
  const [v4Opts, setV4OptsState] = useState<V4Opts>(() => { try { return parseV4Opts(window.localStorage.getItem(V4_OPTS_KEY)); } catch { return V4_OPTS_OFF; } });
  // EW-55: khi v5.3 là bản chính thức, Bản tin cũng đọc cách đếm này nên tải lịch sử dài khi thẻ Bản tin đang mở (chung bộ nhớ đệm SWR).
  const briefOpen = elliottOfficial && ws.inspectorOpen && ws.inspectorTab === "overview";
  const v4Chart = useElliottV4(layerState?.elliottV4 || briefOpen || (elliottMine2 && countEditing) ? ticker : null, elliottOfficial);
  // Lịch sử dài Gateway tính bằng nghìn đồng, biểu đồ bằng đồng: đổi đơn vị theo giá đóng cửa cuối; không khớp -> không vẽ (tránh vẽ lệch thang giá).
  const v4Px = useMemo(() => v4PriceUnit(v4Chart.history?.bars[v4Chart.history.bars.length - 1]?.close, currentBars[currentBars.length - 1]?.close), [v4Chart.history, currentBars]);
  const elliottStd = useMemo(() => (elliottStyle ? { log: chartPrefs.scale === "log", forming, ...(elliottClear ? { clear: true, ...(elliottRead ? { read: true } : {}) } : {}) } : null), [elliottStyle, elliottClear, elliottRead, chartPrefs.scale, forming]);
  const elliottV4Model = layerState?.elliottV4 && (timeframe === "D" || timeframe === "W") && v4Px !== null ? v4Chart.model : null;
  const officialParts = useMemo(() => (briefOpen ? officialBriefParts(v4Chart.model && v4Px ? scaleV4Model(v4Chart.model, v4Px) : null) : null), [briefOpen, v4Chart.model, v4Px]);
  // Elliott Pro v5 · T-227: lớp thẻ "Bản đồ" (chỉ khi cờ elliottPanelV2 + elliottMap bật VÀ người dùng bật một lớp trong thẻ Hiển thị); chỉ khung Ngày / Tuần.
  const [mapOverlay, setMapOverlay] = useState<MapOverlay | null>(null);
  const mapLayerOn = elliottPanelV2 === true && elliottMap === true;
  const elliottMapScene = useMemo(() => (mapLayerOn && mapOverlay && (timeframe === "D" || timeframe === "W") ? elliottMapItems(mapOverlay, currentBars) : null),
    [mapLayerOn, mapOverlay, timeframe, currentBars]);
  // Wyckoff Pro (thử nghiệm · mô tả): chỉ tải lịch sử dài khi bật lớp, chỉ khung Ngày / Tuần; engine thấy 750 nến cuối như dòng trong thẻ Wyckoff.
  const wyProTf: "D" | "W" | null = layerState?.wyckoffPro && (timeframe === "D" || timeframe === "W") ? timeframe : null;
  const wyProHist = useElliottHistory(wyProTf ? ticker : null, wyProTf ?? "D");
  // Ngày ↔ Tuần: khi chart khung Ngày, tải thêm lịch sử Tuần để gắn mỗi cấu trúc Ngày với cấu trúc Tuần chứa nó (docs/wyckoff-pro/22).
  const wyProWeek = useElliottHistory(wyProTf === "D" ? ticker : null, "W");
  const wyckoffProScene = useMemo(() => {
    const b = wyProHist.data?.bars;
    if (!wyProTf || !b || wyProHist.data?.tf !== wyProTf || b.length < (wyProTf === "D" ? 60 : 30)) return null;
    const win = b.slice(-750);
    const result = wyckoffPro(win, wyProTf);
    const wb = wyProTf === "D" && wyProWeek.data?.tf === "W" ? wyProWeek.data.bars.slice(-750) : null;
    const links = wb && wb.length >= 30 ? dayWeekLinks(result, wb, win[win.length - 1].date).links : null;
    return { result, hist: win.map((x) => ({ date: x.date, close: x.close })), ann: wyckoffAnnotate(win, result, wyProTf), links };
  }, [wyProHist.data, wyProWeek.data, wyProTf]);
  // "Mẫu Wyckoff" trong Smart Note (docs/wyckoff-pro/30): cùng hàm + cùng loại dữ liệu (nến Ngày điều chỉnh, Tuần gộp, tuần đã đóng)
  // như cột của Bộ lọc Hợp lưu → cùng kết luận. Chỉ khung Ngày. Thử nghiệm · mô tả.
  const wyScreen = useMemo(() => {
    if (timeframe !== "D" || bars.length < 60) return null;
    try { return wyckoffProScreen(bars); } catch { return null; }
  }, [timeframe, bars]);
  const elliottScene = useMemo(() => {
    if (intradayElliott) {
      const p = elliottPick > 0 ? intradayElliott.alternates?.[elliottPick - 1] ?? intradayElliott : intradayElliott;
      return { primary: p, alternate: elliottPick === 0 ? intradayElliott.alternates?.[0] ?? null : intradayElliott, mine: mineScene };
    }
    if (!mtf) return mineScene ? { primary: null, mine: mineScene } : null;
    const pick = (st: ElliottState | null) => (st && elliottPick > 0 ? st.alternates?.[elliottPick - 1] ?? st : st);
    // DW7: kịch bản phụ = phương án kế tiếp sau cách đếm đang vẽ (chính -> PA2; PA2 -> chính).
    const other = (st: ElliottState | null) => (!st ? null : elliottPick === 0 ? st.alternates?.[0] ?? null : st);
    if (timeframe === "W") return { primary: pick(mtf.week), alternate: other(mtf.week), mine: mineScene };
    if (timeframe !== "D") return null;
    const higher = mtf.week?.scenario
      ? { points: mtf.weekPivotsOnDaily.map((p) => ({ date: p.dayDate, price: p.price })), labels: mtf.weekPivotsOnDaily.map((_, k) => `(${k})`) } : null;
    return { primary: pick(mtf.day), alternate: other(mtf.day), higher, mine: mineScene };
  }, [mtf, timeframe, elliottPick, mineScene, intradayElliott]);

  // P5: mô hình giá Pring (Pattern Scanner v2) — chỉ tải khi bật lớp, khung D / W.
  const pringOn = Boolean(layerState?.pring) && (timeframe === "D" || timeframe === "W") && !TA_INDICES.some((x) => x.symbol === ticker);
  const pringDetail = usePatternDetail(pringOn ? ticker : null);
  // Smart Note Blueprint v2 (Bước 2): chi tiết Pattern Scanner khi mở Smart Note hoặc đang vẽ mô hình -> sao / Form-Fit / hội tụ nến.
  const smartDetail = usePatternDetail(ws.inspectorTab === "notes" || noteDrawn?.source === "patterns" || ws.layout === "classic" || wsWidth < 760 ? ticker : null);
  const localAlerts = usePriceAlerts();
  // Bước 4: cảnh báo loại "pattern" của tài khoản (kho chung — cùng nút 🔔 Cảnh báo).
  const serverPatternAlerts = useMemo(() => (alertApi.data?.alerts ?? []).filter((a) => a.kind === "pattern") as (ElliottAlert & { meta?: PatternAlertMetaLite })[], [alertApi.data]);
  const [noteHover, setNoteHover] = useState<string | null>(null);
  const [bellMenu, setBellMenu] = useState<{ id: string; ids?: string[]; x: number; y: number } | null>(null);
  const [cardFocus, setCardFocus] = useState<NoteFocus | null>(null);
  // Bước 4: lần báo được bấm -> đổi mã (nếu khác) + khung của cảnh báo, rồi đưa nến kích hoạt vào giữa và khoanh nến đó.
  const [eventFocus, setEventFocus] = useState<{ symbol: string; date: string; n: number } | null>(null);
  const openAlertEvent = (e: OpenAlertEvent) => {
    if (e.symbol !== ticker.toUpperCase()) onRequestTickerChange?.(e.symbol);
    if ((e.timeframe === "D" || e.timeframe === "W") && e.timeframe !== timeframe) handleTimeframeChange(e.timeframe);
    setEventFocus({ symbol: e.symbol, date: e.date, n: Date.now() });
  };
  useEffect(() => {
    if (!eventFocus || eventFocus.symbol !== ticker.toUpperCase() || !currentBars.length) return;
    let i = currentBars.findIndex((b) => b.date.slice(0, 10) >= eventFocus.date);
    if (i < 0) i = currentBars.length - 1;
    setHighlightRange({ start: currentBars[i].date, end: currentBars[i].date });
    tvManagerRef.current?.showLast(Math.max(60, currentBars.length - i + 30));
    setEventFocus(null);
  }, [eventFocus, ticker, currentBars]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!bellMenu) return;
    const close = () => setBellMenu(null), esc = (e: KeyboardEvent) => { if (e.key === "Escape") setBellMenu(null); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [bellMenu]);
  // Chuông của cảnh báo mô hình đã đặt cho mã đang xem (giá đường động quy về nến cuối).
  const pinAlerts = useMemo<PinAlert[]>(() => {
    const lastDate = currentBars[currentBars.length - 1]?.date;
    if (!lastDate) return [];
    const day = lastDate.slice(0, 10), sym = ticker.toUpperCase();
    const local = localAlerts.filter((a) => a.ticker === sym && a.patternMeta).map((a) => ({
      id: a.id, date: lastDate, price: Math.round(resolveAlertPrice(a, day) * 100) / 100, label: a.label ?? a.patternMeta!.role,
      role: a.patternMeta!.role, triggered: !!a.triggeredAt,
    }));
    // Bước 4: cảnh báo mô hình theo tài khoản (mức / đường động) — giá quy về nến cuối như cảnh báo trên máy này.
    const server = serverPatternAlerts.filter((a) => a.symbol === sym && (a.condition.type === "level" || a.condition.type === "line")).map((a) => {
      const c = a.condition;
      const price = c.type === "level" ? c.price : c.type === "line" ? resolveAlertPrice({ price: c.b.price, patternMeta: { patternKey: "", role: "breakout", trendline: { d0: c.a.date, p0: c.a.price, d1: c.b.date, p1: c.b.price } } }, day) : 0;
      return { id: a.id, date: lastDate, price: Math.round(price * 100) / 100, label: a.label || "Mô hình", role: (a.meta?.role ?? "breakout") as PinAlert["role"], triggered: !a.enabled && !!a.lastFiredAt };
    });
    return [...local, ...server];
  }, [localAlerts, serverPatternAlerts, ticker, currentBars]);
  const insights = useMemo(() => insightsOf(smartDetail.data), [smartDetail.data]);
  // SN4: mô hình Pattern Scanner -> vẽ đủ lớp như "Mô phỏng trên giá thật" ở Bộ lọc (PatternFull);
  // CH3: CAN SLIM cốc tay cầm v2 -> đủ lớp như CupHandleSketch của Bộ lọc; nguồn khác giữ NoteModel.
  const notesDoc = usePatternNotes(ticker).data;
  const notesDaily = notesDoc?.bars.daily ?? null;
  // SN-PIN: mở mã có ghim -> /pattern-notes tải xong thì tự vẽ (đúng khung) hoặc chip chuyển khung; lần quét mới không còn mô hình -> bỏ ghim + báo.
  // Mỗi (mã, ghim, khung) xử lý một lần: người dùng bấm "tắt" thì không vẽ lại tới lần mở sau.
  const notePin = notePins.pinFor(ticker);
  const pinDecision = useMemo(() => decidePin(notePin, notesDoc && notesDoc.symbol === ticker.toUpperCase() ? notesDoc : null, timeframe, { grace: snV4 === true }), [notePin, notesDoc, ticker, timeframe, snV4]);
  const pinHandled = useRef<string | null>(null);
  useEffect(() => {
    if (!notePin || !pinDecision || pinDecision.kind === "wait") return;
    // T-237 (N1): tạm không thấy -> ghi phiên đầu tiên vắng; thấy lại -> xoá dấu. Không bỏ ghim.
    if (pinDecision.kind === "missing") { if (notePin.missingSince !== pinDecision.since) notePins.patch(ticker, { missingSince: pinDecision.since }); return; }
    if (notePin.missingSince && pinDecision.kind !== "gone") notePins.patch(ticker, { missingSince: undefined });
    if (pinDecision.kind === "other-tf") return;
    const key = `${ticker}|${notePin.id}|${timeframe}`;
    if (pinHandled.current === key) return;
    pinHandled.current = key;
    if (pinDecision.kind === "gone") {
      notePins.unpin(ticker);
      toasts.push(`Mô hình đã ghim "${notePin.title}" không còn trong lần quét mới của ${ticker} — đã bỏ ghim.`);
      return;
    }
    if (pringInsightV2 === true && pinDecision.model.source === "patterns") setInsightView({ mode: "off" });
    setNoteDrawn(pinDecision.model);
  }, [pinDecision, notePin, ticker, timeframe]); // eslint-disable-line react-hooks/exhaustive-deps
  // SN5-B: mô hình SEPA -> vẽ đủ lớp như SepaSketch của Bộ lọc, từ CÙNG hình học (sepaGeometry) trên dòng SEPA gốc;
  // chỉ tải tài liệu SEPA khi đang vẽ một mô hình SEPA (dùng chung bộ đệm với bảng SEPA).
  const sepaDoc = useSepa(noteDrawn?.source === "sepa").data;
  // SN5-C: Base Breakout + CAN SLIM cũ (chưa có hình học cốc v2) -> vẽ đủ lớp như PatternSketch của Bộ lọc, từ CÙNG hình học.
  const bbDoc = useTechnicalFilter("base-breakout", noteDrawn?.source === "base-breakout").data;
  const csDoc = useTechnicalFilter("camslim", noteDrawn?.source === "camslim" && !noteDrawn.cup).data;
  // Một câu chuyện trên chart (Elliott Pro v4): khi một lớp đếm sóng Elliott đang hiện chữ sóng, nhãn mô hình lùi về Đỉnh/Đáy.
  const ewLayerOn = !!(layerState?.elliottAuto || layerState?.elliottMine || layerState?.elliottV4 || layerState?.elliottPro || elliottMapScene);
  const patternWavesOn = psv2Ew === true && waveLabels && !ewLayerOn;
  const noteItems = useMemo(() => {
    if (!noteDrawn) return null;
    if (noteDrawn.source === "sepa") {
      const sym = ticker.toUpperCase();
      const row = sepaDoc?.results.find((r) => r.ticker === sym && `sepa:${r.pattern?.name}:${r.pattern?.baseStart}` === noteDrawn.id);
      const closed = currentBars.filter((b) => !(b as { partial?: boolean }).partial);
      const g = row ? sepaGeometry(closed, row) : null;
      if (g) return sepaSceneItems(g, closed);
    }
    if (noteDrawn.source === "base-breakout" || (noteDrawn.source === "camslim" && !noteDrawn.cup)) {
      const sym = ticker.toUpperCase(), bb = noteDrawn.source === "base-breakout";
      const row = (bb ? bbDoc : csDoc)?.results.find((r) => r.ticker === sym && !r.pattern?.cup
        && (bb ? `base-breakout:${r.base?.fromDate}` : `camslim:${r.pattern?.leftLipDate}`) === noteDrawn.id);
      const closed = currentBars.filter((b) => !(b as { partial?: boolean }).partial);
      const g = row ? patternSketchGeometry(closed, row, bb ? "base-breakout" : "camslim") : null;
      if (g) return patternSketchSceneItems(g, closed);
    }
    const ins = noteDrawn.source === "patterns" ? insights.get(noteDrawn.id) : undefined;
    if (ins) return patternFullSceneItems(ins.pattern, currentBars.map((b) => b.date), { planLevels: true, ...(patternWavesOn ? { waves: true } : {}) });
    // IHS: Vai đầu vai ngược -> đủ lớp như IhsSketch của bảng (đường cổ + chạm, 3 giai đoạn, mức phá vỡ, LAST FULL DAY, mục tiêu).
    if (noteDrawn.ihs) return ihsSceneItems(noteDrawn.ihs, currentBars.map((b) => b.date));
    if (noteDrawn.cup) {
      const plan = { stop: noteDrawn.plan?.stop ?? null, target: noteDrawn.plan?.target ?? null, buyZoneTop: noteDrawn.zones[0]?.high ?? null };
      // T-342 (cờ cupDrawV2): chữ U trơn + tay cầm tham khảo, chỉ khung Ngày. Tắt: lớp vẽ cũ, y như main.
      if (cupDrawV2 && timeframe === "D") return cupHandleSceneV2Items(noteDrawn.cup, currentBars.filter((b) => !(b as { partial?: boolean }).partial), plan);
      return cupHandleSceneItems(noteDrawn.cup, currentBars.map((b) => b.date), plan);
    }
    return noteSceneItems(noteDrawn, currentBars.map((b) => b.date));
  }, [noteDrawn, insights, currentBars, sepaDoc, bbDoc, csDoc, ticker, patternWavesOn, cupDrawV2, timeframe]);
  const cupCf = useMemo(() => (noteDrawn?.cup && notesDaily ? cupConfluence(noteDrawn.cup, notesDaily) : []), [noteDrawn, notesDaily]);
  const [noteEmphasis, setNoteEmphasis] = useState<string | null>(null);
  const alertOverlay = useMemo(() => {
    const ins = noteDrawn?.source === "patterns" ? insights.get(noteDrawn.id) : undefined;
    // CH3: cốc tay cầm chưa phá vỡ -> vòng "Dự kiến phá vỡ" ở pivot, nến cuối (bấm để gắn cảnh báo).
    const cup = noteDrawn?.cup && (noteDrawn.cup.status === "SETUP" || noteDrawn.cup.status === "FORMING" || noteDrawn.cup.status === "WEAK_BREAKOUT") ? noteDrawn.cup : null;
    // IHS chưa phá vỡ -> vòng "Dự kiến phá vỡ" ở mức cổ +3%, nến cuối (bấm để gắn cảnh báo) như cốc tay cầm.
    const ihsPre = noteDrawn?.ihs && (noteDrawn.ihs.status === "SETUP" || noteDrawn.ihs.status === "FORMING" || noteDrawn.ihs.status === "WEAK_BREAKOUT") && noteDrawn.ihs.trigger != null ? noteDrawn.ihs : null;
    const lastD = currentBars[currentBars.length - 1]?.date;
    const items = alertOverlayItems({
      topFit: ins?.fit?.isTopFit && ins.fit.projected ? { id: `fit:${ins.id}`, ...ins.fit.projected, label: "Dự kiến kích hoạt (Top-Fit)" }
        : cup && lastD && timeframe === "D" ? { id: `fit:${noteDrawn!.id}`, date: lastD, price: cup.pivot, label: cup.status === "FORMING" ? "Dự kiến phá vỡ (pivot dự kiến)" : "Dự kiến phá vỡ (pivot)" }
          : ihsPre && lastD && timeframe === "D" ? { id: `fit:${noteDrawn!.id}`, date: lastD, price: ihsPre.trigger!, label: "Dự kiến phá vỡ (cổ +3%)" } : null,
      confluence: ins?.confluence ?? (timeframe === "D" ? cupCf : []),
      alerts: pinAlerts,
      emphasisId: noteEmphasis,
      // Rê chuột vào thẻ -> nổi bật điểm Top-Fit + mọi chuông của mô hình đó.
      emphasisIds: noteHover ? [`fit:${noteHover}`, ...localAlerts.filter((a) => a.patternMeta && noteIdFromKey(a.patternMeta.patternKey) === noteHover).map((a) => a.id),
        ...serverPatternAlerts.filter((a) => a.meta && noteIdFromKey(a.meta.patternKey) === noteHover).map((a) => a.id)] : [],
    });
    return items.length ? items : null;
  }, [noteDrawn, insights, noteEmphasis, pinAlerts, noteHover, localAlerts, serverPatternAlerts, cupCf, currentBars, timeframe]);
  const pringScene = useMemo(() => (pringOn && pringDetail.data ? (timeframe === "W" ? toChartWeekly(pringDetail.data.weekly) : pringDetail.data.daily) : null), [pringOn, pringDetail.data, timeframe]);
  // T-062: chỉ chế độ Mô hình dựng hình Insight. D có thêm cấu trúc tuần ở nền.
  const pringInsightScene = useMemo(() => {
    if (pringInsightV2 !== true || insightView.mode !== "pattern" || !activeInsightDoc) return null;
    return insightPatternScene(currentBars, timeframe, attachMapEvidence(activeInsightDoc.geometry?.patterns ?? [], activeInsightDoc.map, "D"),
      attachMapEvidence(activeInsightDoc.weekly?.geometry?.patterns ?? [], activeInsightDoc.map, "W"), insightView.key,
      { daily: activeInsightDoc.geometry?.dataAsOf, weekly: activeInsightDoc.weekly?.geometry?.dataAsOf }, patternWavesOn ? { waves: true } : undefined);
  }, [pringInsightV2, insightView, activeInsightDoc, currentBars, timeframe, patternWavesOn]);

  // Chỉ tạm ẩn nguồn trùng khi thật sự có hình. Một nhãn dự phòng đơn độc không đủ.
  const drawingInsight = isDrawingInsight(pringInsightScene);
  const hideScanner = drawingInsight && noteDrawn?.source === "patterns";
  const visiblePring = drawingInsight ? null : pringScene;
  // T-231: nút "Nhãn: Sóng ↔ Đỉnh/Đáy" cũng hiện khi lớp Pring (P5) hoặc hình Pring Insight đang vẽ mà chip mô hình Smart Note không có mặt.
  const pringLabelChip = psv2Ew === true && !(noteDrawn && !hideScanner && noteDrawn.source === "patterns")
    && (drawingInsight || (Boolean(layerState?.pring) && (visiblePring?.length ?? 0) > 0));
  const visibleNoteItems = hideScanner ? null : noteItems;

  // ---- Lớp phủ canvas (lớp Cấu trúc MTF vẽ dưới cùng) ----
  const structureItems = useMemo(() => (structureOn ? structure3SceneItems(currentBars, timeframe, structureDoc, structureMode, { asOf: replayAsOf, v2: mtf3PanelV2 === true }) : []),
    [structureOn, currentBars, timeframe, structureDoc, structureMode, replayAsOf, mtf3PanelV2]); // eslint-disable-line react-hooks/exhaustive-deps
  // R5: Volume Profile / AVWAP theo tham số người dùng (mặc định -> giữ nguyên kết quả của Worker).
  const sceneProfile = useMemo(() => {
    const p = volumeExtras?.profile ?? null;
    if (!p?.composite || isDefaultSection(ind, "vprofile")) return p;
    return { ...p, composite: buildVolumeProfile(currentBars.slice(-ind.vprofile.bars), { method: ind.vprofile.method, isIndex: TA_INDICES.some((x) => x.symbol === ticker) }) };
  }, [volumeExtras, ind, currentBars, ticker]);
  const sceneAvwap = useMemo(() => manualAvwap(currentBars, anchorFor) ?? volumeExtras?.avwap ?? null, [currentBars, anchorFor, volumeExtras]);

  // PA3: lớp Price Action — cùng engine + cùng chọn lọc (buildPaView) với tab Price Action, trên chuỗi nến của khung D / W đang xem.
  const paLayerTf: "D" | "W" | null = layerState?.priceAction && (timeframe === "D" || timeframe === "W") ? timeframe : null;
  const paLayer = usePriceAction({ ticker, rawBars: paLayerTf === "W" ? weeklyBars : bars, priceBasis: dataContext?.priceBasis ?? null, timeframe: paLayerTf ?? "D", enabled: paLayerTf != null });
  // T-249: bộ thao tác vẽ mới — hình của người dùng sang lớp riêng trên cùng, lớp phủ chung không vẽ chúng nữa.
  // T-250: luật của mã đang xem cho công cụ vị thế — cổ phiếu: T+2, phí, bước giá theo sàn (giá đồng); chỉ số / phái sinh: không.
  // T-252: nhận chỉ số theo cả cơ sở giá và danh sách mã chỉ số (VN100, HNX30… trước đây bị coi là cổ phiếu); kết quả luôn xét trên nến ngày.
  const basis = dataContext?.priceBasis ?? null, venue = normalizeVenue(paLayer.venue ?? liveQuote?.exchange), isIndexNow = basis === "INDEX_POINTS" || isIndexTicker(ticker) || TA_INDICES.some((x) => x.symbol === ticker);
  const moved = paLayer.moved;
  const market = useMemo((): MarketRule => ({
    index: isIndexNow, daily: timeframe === "D", tick: isIndexNow || !venue || !basis || basis === "LEGACY" ? null : (p: number, day: string) => venueTickSize(moved && day.slice(0, 10) < moved.effective ? moved.from : venue, p), // mã vừa chuyển sàn: lệnh trước ngày chuyển theo bước giá sàn cũ
    dailyBars: bars, forming: dailyForming, adjusted: basis === "ADJUSTED_CUMULATIVE", actions: corporateActions.map((c) => c.date),
  }), [isIndexNow, venue, moved, basis, timeframe, bars, dailyForming, corporateActions]);
  const v2 = useDrawV2({
    market, scope: `${ticker}|${timeframe}`, notify: (text) => toasts.push(text),
    on: taDrawV2, tv: tvApi, el: () => chartContainerRef.current, drawing: () => controllerRef.current?.drawing ?? null, bars: currentBars, shown: displayBars, closeOnly: ["line", "area", "baseline"].includes(chartPrefs.type), log: chartPrefs.scale === "log", inverted: chartPrefs.inverted, tf: timeframe, digits: priceDigits,
    primitives, selectedId, select: setSelectedId, legacyActive: activeTool !== null || activeShape !== null || (countEditing && countPlacing != null), fibExtension: fibExtensionMode, shapeDraft, elliottDraft,
  });
  const v2TookRef = useRef(false);
  v2Ref.current = v2.engine;
  const visiblePrims = useMemo(() => (taDrawV2 ? NO_PRIMS : primitives.filter((p) => !p.hidden)), [primitives, taDrawV2]);
  // T-256: chart phụ không có lớp vẽ riêng của bộ vẽ mới -> vẫn nhận hình qua danh sách này.
  const companionPrims = useMemo(() => primitives.filter((p) => !p.hidden), [primitives]);
  // T-238: lớp Nền giá. Phát lại dùng chung thanh kéo với Cấu trúc MTF nên hai lớp luôn dừng ở cùng một phiên.
  const beside = useMemo(() => (structureOn ? { marks: structureMarksOf(structureItems) } : null), [structureOn, structureItems]);
  const actionDates = useMemo(() => corporateActions.map((c) => c.date), [corporateActions]);
  const bm = useBaseMapLayer({
    steps: { on: mtfBaseSteps === true, board: mtfBaseBoard === true, life: mtfBaseLife === true, exit: mtfBaseExit === true, actions: actionDates, onPickTicker: onRequestTickerChange },
    on: baseMapOn, state: bmPrefs, tv: tvApi, ticker, isIndex: TA_INDICES.some((x) => x.symbol === ticker), exchange: paLayer.venue ?? liveQuote?.exchange ?? null, moved: paLayer.moved, timeframe,
    dailyBars: bars, chartBars: currentBars, priceBasis: dataContext?.priceBasis ?? null, dailyForming,
    replayIndex: replayIdxDeferred != null && (timeframe === "D" || timeframe === "W") ? replayIdxDeferred : null, beside,
    compact: wsWidth > 0 && wsWidth < 760, onJumpDate: isIntradayTf(timeframe) ? undefined : (d) => jumpToStructureDate(d),
    logScale: chartPrefs.scale === "log", setLog: () => setChartPrefs({ scale: "log" }),
    alerts: {
      note: alertApi.data ? null : "Cần đăng nhập: cảnh báo theo giá đóng cửa do máy chủ kiểm theo tài khoản.",
      active: (d) => Boolean(alertApi.data?.alerts.some((x) => x.enabled && x.symbol === ticker && JSON.stringify(x.condition) === JSON.stringify(d.condition))),
      add: (d) => { if (alertApi.data) void alertApi.add(ticker, d).then((r) => toasts.push(r === "server" ? `Đã gắn cảnh báo ${ticker}: ${d.label}. Máy chủ kiểm sau phiên theo giá đóng cửa.` : ADD_MESSAGE[r])); },
    },
  });
  // Hai lớp cùng bật: Nền giá giữ nền màu, giai đoạn của MTF thành vạch mỏng ở đáy khung giá, nhãn của MTF mang chữ "MTF".
  const structureShown = useMemo(() => (bm.on && structureOn ? structureBesideBaseMap(structureItems, bm.drawn, currentBars) : structureItems), [bm.on, bm.drawn, structureOn, structureItems, currentBars]);
  const paLayerItems = useMemo((): SceneItem[] => {
    if (!paLayerTf || !paLayer.result || (!paLayer.instrumentsReady && !paLayer.instrumentsError)) return [];
    const view = buildPaView(paLayer.result, paLayer.bars, Boolean(paLayer.closed), paLayer.limit);
    return priceActionSceneItems(paLayer.result, paLayer.bars, view, currentBars.map((b) => b.date));
  }, [paLayerTf, paLayer.result, paLayer.bars, paLayer.closed, paLayer.venue, paLayer.limit, paLayer.instrumentsReady, paLayer.instrumentsError, currentBars]);

  const baseScene = useMemo(() => buildScene({
    bars: currentBars, smc, wyckoff: wyckoffResult, layers: layerState, primitives: visiblePrims, draft: draftPrimitive,
    elliottDraft: taDrawV2 ? NO_POINTS : elliottDraft, fibExtension: fibExtensionMode, highlight: highlightRange,
    profile: sceneProfile, avwap: sceneAvwap, ichimoku: ichiValues, bollinger: bbValues, superTrend: stValues, msGarch: msgarchBands, elliott: elliottScene, pring: visiblePring, pringWaves: patternWavesOn && (timeframe === "D" || timeframe === "W") ? { timeframe } : null, elliottPro: elliottProInput, elliottV4: elliottV4Model, elliottV4Opts: v4Opts, elliottV4Px: v4Px ?? 1, elliottStd, wyckoffPro: wyckoffProScene,
    shapeDraft: taDrawV2 ? null : shapeDraft, digits: priceDigits, sessionBreaks: isIntradayTf(timeframe) && timeframe !== "4H", /* T-256: 4 giờ chỉ 2 nến / phiên, vạch chia phiên thành sọc kín chart */ noteOverlay: visibleNoteItems, alertOverlay, pringInsight: pringInsightScene?.items ?? null, elliottMapOverlay: elliottMapScene,
  }), [elliottMapScene, pringInsightScene, currentBars, smc, wyckoffResult, layerState, visiblePrims, draftPrimitive, elliottDraft, fibExtensionMode, highlightRange, sceneProfile, sceneAvwap, ichiValues, bbValues, stValues, msgarchBands, elliottScene, visiblePring, elliottProInput, elliottV4Model, v4Opts, v4Px, elliottStd, wyckoffProScene, shapeDraft, priceDigits, timeframe, visibleNoteItems, alertOverlay, patternWavesOn, taDrawV2]);
  // SC3: hình đang chọn — vòng tròn ở các điểm neo (vàng = đã khoá).
  const selectionItems = useMemo((): SceneItem[] => {
    const p = primitives.find((x) => x.id === selectedId);
    if (!p || p.hidden || taDrawV2) return []; // bộ mới tự vẽ điểm kéo
    const pts = p.toolType === "fibTimeZone" ? [p.anchor] : p.toolType === "elliott" || p.toolType === "shape" ? p.points : [p.p1, p.p2];
    return pts.map((q) => ({ kind: "ring", t: q.date, price: q.price, color: p.locked ? GQ_COLORS.amber : GQ_COLORS.cyan, r: 5, width: 2 }));
  }, [primitives, selectedId, taDrawV2]);
  // T-253 (cờ taSeason): Mùa vụ — các năm trước chồng lên nhau theo lịch trong bảng dưới chart; vùng tương đồng tô nhẹ lên chart giá.
  const season = useSeason({ on: taSeason === true && Boolean(layerState?.season), ticker, dailyBars: bars, chartBars: currentBars, timeframe });
  const fanBlocked = fanBlockReason(basis,dailyForming,dailyBar.provisional,provenance);
  const fanItems = useMemo(() => !fanBlocked && timeframe==="D" && !replayed && highlightRange && highlightRange.start===highlight?.start && highlightRange.end===highlight?.end
    ? fanScene(highlight.fan,ticker,currentBars[currentBars.length-1]) : [], [fanBlocked,timeframe,replayed,highlightRange,highlight,ticker,currentBars]);
  const fanEnd = fanItems[0]?.kind === "cone" ? fanItems[0].steps[19] : null;
  const scene = useMemo(() => (fanItems.length || season.items.length || structureItems.length || bm.items.length || selectionItems.length || paLayerItems.length
    ? { ...baseScene, items: [...season.items, ...bm.items, ...structureShown, ...paLayerItems, ...baseScene.items, ...fanItems, ...selectionItems],
      // PA3: lớp Price Action cần nhiều nhãn hơn mặc định (đỉnh/đáy + vùng + setup); chỉ nâng khi lớp đang có phần tử.
      ...(paLayerItems.length || bm.on ? { labelBudget: Math.max(baseScene.labelBudget ?? LABEL_BUDGET, paLayerItems.length ? PA_LAYER_LABEL_BUDGET : 0, bm.on ? (structureOn ? BOTH_LABEL_BUDGET : BASE_MAP_LABEL_BUDGET) : 0) } : {}),
      ...(bm.on ? { keepClear: true } : {}) }
    : baseScene), [fanItems, season.items, structureItems.length, structureShown, bm.on, bm.items, structureOn, paLayerItems, baseScene, selectionItems]);
  useEffect(() => { tvManagerRef.current?.setScene(scene); }, [scene]);
  // Thang mức giá trục phải + khoảng trống tương lai (nón dự báo / mũi tên kịch bản).
  useEffect(() => {
    const tv = tvManagerRef.current;
    if (!tv) return;
    const close = currentBars[currentBars.length - 1]?.close ?? 0;
    const structureLevels = structureOn && !replayed ? structure3Levels(structure.data, structureMode, close) : [];
    tv.setPriceLevels(bm.on ? [...bm.levels, ...structureLevelsBesideBaseMap(structureLevels)] : structureLevels);
    const structureRoom = structureOn && structureMode !== "overview" && timeframe === "D" ? 18 : MIN_RIGHT_OFFSET;
    // DW3: chừa đủ chỗ cho đường kịch bản Elliott (nến xa nhất + 4, tối đa 60) khi lớp đang bật.
    const proj = layerState?.elliottProj && elliottScene?.primary ? elliottProjection(elliottScene.primary, close) : null;
    // EP3: mọi đường tương lai của scene (Elliott Pro, kịch bản cũ…) — chừa đủ chỗ (≤ 60 nến).
    const lastIdx = currentBars.length - 1;
    const futureK = Math.max(0, ...baseScene.items.flatMap((it) => (it.kind === "future" ? it.points.map((q) => q.k)
      : it.kind === "cone" ? it.steps.map((s) => s.k)
      : it.kind === "cloud" ? [Math.max(0, (it.points[it.points.length - 1]?.k ?? 0) - lastIdx)] : [])));
    const projRoom = Math.min(60, Math.max(proj?.legs.length ? proj.legs[proj.legs.length - 1].k + 4 : 0, futureK ? futureK + 4 : 0));
    tv.setRightOffset(Math.max(fanItems.length?24:0, structureRoom, projRoom, bm.rightBars ?? 0, timeRoom));
  }, [bm.on, bm.levels, bm.rightBars, structureOn, structure.data, structureMode, currentBars, timeframe, replayed, layerState?.elliottProj, elliottScene, baseScene, timeRoom, fanItems.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const openStructure = () => {
    const controller = controllerRef.current;
    if (!controller) return;
    controller.layers.enable("structure");
    if (structureMode === "overview") setStructureMode("trade");
    setWs({ dockTab: "structure", dockOpen: true });
    setMobileDockOpen(true);
    setTimeout(() => (structurePanelRef.current ?? dockRef.current)?.scrollIntoView?.({ behavior: "smooth", block: "start" }), 80);
  };
  // Bộ lọc -> "Mở trên biểu đồ với cấu trúc": bật lớp + chế độ Giao dịch sau khi đổi mã.
  useEffect(() => {
    const onOpen = () => { setTimeout(openStructure, 0); };
    window.addEventListener(STRUCTURE_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(STRUCTURE_OPEN_EVENT, onOpen);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const structureTfa = structure.data?.structure?.context ? structure.data.structure.context[structure3TfFor(timeframe) ?? "D"] : undefined;
  const structureHeadline = structure.data?.decision?.headline ?? "";

  // Smart Note v2 (N3): mở Smart Note khi chọn mã từ bộ lọc (bảng chi tiết hoặc ngăn kéo; điện thoại: trong bảng "Thêm").
  useEffect(() => {
    if (!noteFocus) return;
    setWs({ inspectorTab: "notes", inspectorOpen: true });
    setDrawerOpen(true);
    // Bộ lọc nằm dưới chart: cuộn lên để thấy chart + Smart Note của mã vừa chọn.
    wsRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [noteFocus?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!highlight) return;
    setHighlightRange({ start: highlight.start, end: highlight.end });
    if (!highlight.fan) toasts.push(`Đang khoanh vùng mẫu ${highlight.label} (${highlight.start} → ${highlight.end}).`);
    const i = currentBars.findIndex((b) => b.date >= highlight.start);
    if (i >= 0) tvManagerRef.current?.showLast(Math.max(60, currentBars.length - i + 20));
  }, [highlight]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!highlightPattern) return;
    setHighlightRange({ start: highlightPattern.dateRangeStart, end: highlightPattern.dateRangeEnd });
    controllerRef.current?.logPatternConfluence(highlightPattern);
  }, [highlightPattern]);

  // Khoá kéo/zoom biểu đồ khi đang chọn công cụ vẽ (để thao tác chạm/kéo vẽ hình thay vì cuộn biểu đồ).
  const dragShape = activeShape != null && SHAPE_SPEC[activeShape].mode === "drag";
  useEffect(() => { tvManagerRef.current?.setInteractionLocked(activeTool !== null || dragShape || v2.tool !== null, v2.tool !== null); }, [activeTool, dragShape, v2.tool]);
  useEffect(() => { touchGateRef.current = new TouchGate(); }, [activeTool, activeShape]);

  const handleTimeframeChange = (tf: Timeframe) => {
    const controller = controllerRef.current;
    if (!controller) return;
    if (tf === "4H") {
      if (ta4h !== true) return;
      setWantHours(true);
      if (!controller.hasHours()) { setPendingTf("4H"); return; } // áp dụng khung khi nến giờ về
      setPendingTf(null);
      controller.setTimeframe("4H");
      return;
    }
    if (isIntradayTf(tf) && !controller.hasIntraday()) {
      setWantIntraday(true); // tải nến phút, áp dụng khung khi dữ liệu về
      setPendingTf(tf);
      return;
    }
    if (isIntradayTf(tf)) setWantIntraday(true);
    setPendingTf(null);
    controller.setTimeframe(tf);
  };
  const handleToggleFibExtension = () => controllerRef.current?.drawing.setFibExtensionMode(!fibExtensionMode);
  // "Gợi ý": ưu tiên đếm sóng của engine GET (khung D/W) -> BẢN NHÁP nét đứt; chỉ thành hình vẽ khi người dùng chấp nhận.
  // Engine chưa có kịch bản 5 sóng -> dùng gợi ý Zigzag cũ (6 pivot gần nhất).


  // ---- DW8: chỉnh tay cách đếm Elliott ----
  const drawnState = elliottScene?.primary ?? null;
  const startCountEdit = () => {
    if (countEditing) { setCountEditing(false); setCountPlacing(null); return; }
    if (elliottNest) { treeDraft.reset(treeActive ?? EMPTY_TREE); setTreeSel(0); }
    else if (elliottMine2) mineDraft.reset(mineActive ? draftOf(mineActive) : EMPTY_DRAFT);
    else countDraft.reset(userCounts.active?.points ?? draftFromState(drawnState));
    setCountEditing(true);
  };
  const saveCountVersion = (meta: { note: string; pattern: UserCountVersion["pattern"]; confirm: boolean }) => {
    const v: UserCountVersion = {
      id: newVersionId(), createdAt: new Date().toISOString(), status: meta.confirm ? "user_confirmed" : "user_edited",
      points: countDraft.value, degree: drawnState?.degree ?? null, pattern: meta.pattern, note: meta.note,
      basedOn: { source: userCounts.active ? "user" : "engine", asOf: drawnState?.asOf ?? null, rank: elliottPick }, violations: countViolations,
    };
    void userCounts.save({ ...userCounts.doc, activeId: v.id, versions: [...userCounts.doc.versions, v].slice(-20) });
    setCountEditing(false); setCountPlacing(null);
    controllerRef.current?.layers.enable("elliottMine");
  };
  const saveMine2 = (meta: { note: string; confirm: boolean }) => {
    const d = mineDraft.value, v: UserCountVersion = {
      id: newVersionId(), createdAt: new Date().toISOString(), status: meta.confirm ? "user_confirmed" : "user_edited", points: d.points, degree: d.degree, pattern: patternOf(d), note: meta.note,
      basedOn: { source: userCounts.active ? "user" : "manual", asOf: currentBars[currentBars.length - 1]?.date ?? null, rank: null }, violations: checkMine(d, currentBars).errors,
    };
    void userCounts.save({ ...userCounts.doc, activeId: v.id, versions: [...userCounts.doc.versions, v].slice(-20) });
    setCountEditing(false); setCountPlacing(null);
    controllerRef.current?.layers.enable("elliottMine");
  };
  const saveTree = (meta: { note: string; confirm: boolean }) => {
    const { subs, ...d } = savedOf(treeDraft.value), v: UserCountVersion = {
      id: newVersionId(), createdAt: new Date().toISOString(), status: meta.confirm ? "user_confirmed" : "user_edited", ...d, note: meta.note,
      basedOn: { source: userCounts.active ? "user" : "manual", asOf: currentBars[currentBars.length - 1]?.date ?? null, rank: null }, violations: treeErrors(treeDraft.value, currentBars), ...(subs.length ? { subs } : {}),
    };
    void userCounts.save({ ...userCounts.doc, activeId: v.id, versions: fitVersions([...userCounts.doc.versions, v], v.id) });
    setCountEditing(false); setCountPlacing(null);
    controllerRef.current?.layers.enable("elliottMine");
  };
  // Cấu trúc máy đang đếm ở từng bậc, để lấy làm điểm xuất phát. Chỉ khung Ngày và Tuần (bộ đếm chính thức chạy trên nến Ngày).
  const mineRoot = useMemo(() => {
    const o = elliottMine2 && countEditing && (timeframe === "D" || timeframe === "W") ? v4Chart.official : null;
    const c = o?.map.counts.find((x) => x.id === o.model?.cards[0]?.countId) ?? o?.map.counts.find((x) => x.rank === 1);
    return c?.structure ?? null;
  }, [elliottMine2, countEditing, timeframe, v4Chart.official]);
  const mineMachine = useMemo(() => (elliottNest ? [] : machineDrafts(mineRoot, currentBars, (t) => barOf(currentBars, t))), [elliottNest, mineRoot, currentBars]);
  const treeMachine = useMemo(() => (elliottNest ? machineTrees(mineRoot, currentBars, (t) => barOf(currentBars, t)) : []), [elliottNest, mineRoot, currentBars]);
  const mineStateOf = (v: UserCountVersion) => elliottNest ? treeStatus(treeOf(v, currentBars), v.status, currentBars) : mineStatus({ ...v, points: refitPoints(v.points, currentBars) }, currentBars);
  const countStatusOf = (v: UserCountVersion) => elliottMine2 ? mineStateOf(v).status : displayStatus(v, currentBars[currentBars.length - 1]?.close ?? null, drawnState);

  // ---- Pointer Events (chuột · cảm ứng · bút) ----
  const toDomain = (e: React.PointerEvent) => tvManagerRef.current?.clientToDomain(e.clientX, e.clientY) ?? null;
  // SN3: kèm ngày tương lai (lịch phiên, bỏ ngày nghỉ) để kéo cả hình sang vùng trống bên phải nến cuối.
  const barDates = useMemo(() => { const d = currentBars.map((b) => b.date); return [...d, ...futureDates(d)]; }, [currentBars]);
  // SC3: bấm vào hình vẽ -> chọn; kéo điểm neo -> sửa, kéo thân -> dời (pha capture: khoá cuộn biểu đồ TRƯỚC khi thư viện nhận).
  // EW-57: kéo điểm của cách đếm đang chỉnh. Vùng bắt rộng hơn khi chạm bằng ngón tay.
  const startMineDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const tv = tvManagerRef.current, el = chartContainerRef.current, pts = elliottNest ? groupAt(treeDraft.value, treeSel).points : mineDraft.value.points;
    if (!tv || !el || !e.isPrimary) return false;
    const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, tol = e.pointerType === "touch" ? 22 : 12;
    const near = pts.map((p, k) => { const q = tv.domainToPixel(p.date, p.price); return { k, d: q ? Math.hypot(q.x - x, q.y - y) : Infinity }; }).sort((a, b) => a.d - b.d)[0];
    if (!near || near.d > tol) return false;
    e.preventDefault(); e.stopPropagation();
    tv.setInteractionLocked(true);
    if (elliottNest) { treeDragRef.current = { k: near.k, pointerId: e.pointerId, from: treeDraft.value, tree: treeDraft.value }; setTreeDrag({ k: near.k, tree: treeDraft.value }); }
    else { mineDragRef.current = { k: near.k, pointerId: e.pointerId, from: pts, points: pts }; setMineDrag({ k: near.k, points: pts }); }
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* không bắt được con trỏ */ }
    return true;
  };
  const moveMineDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const t = treeDragRef.current;
    if (t && t.pointerId === e.pointerId) {
      const q = toDomain(e);
      if (q) { t.tree = dragInTree(t.tree, treeSel, t.k, currentBars, q.date, q.price); setTreeDrag({ k: t.k, tree: t.tree }); }
      return true;
    }
    const d = mineDragRef.current;
    if (!d || d.pointerId !== e.pointerId) return false;
    const q = toDomain(e);
    if (q) { d.points = dragPoint(d.points, d.k, currentBars, q.date, q.price); setMineDrag({ k: d.k, points: d.points }); }
    return true;
  };
  const endMineDrag = (e: React.PointerEvent<HTMLDivElement>, keep: boolean) => {
    const t = treeDragRef.current;
    if (t && t.pointerId === e.pointerId) {
      treeDragRef.current = null; setTreeDrag(null);
      tvManagerRef.current?.setInteractionLocked(activeTool !== null || dragShape);
      if (keep && JSON.stringify(t.tree) !== JSON.stringify(t.from)) treeDraft.set(t.tree);
      return true;
    }
    const d = mineDragRef.current;
    if (!d || d.pointerId !== e.pointerId) return false;
    mineDragRef.current = null; setMineDrag(null);
    tvManagerRef.current?.setInteractionLocked(activeTool !== null || dragShape);
    const a = d.from[d.k], b = d.points[d.k];
    if (keep && (a.date !== b.date || a.price !== b.price)) mineDraft.set({ ...mineDraft.value, points: d.points });
    return true;
  };
  const onSelectPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    v2TookRef.current = false;
    if (anchorPick || activeTool || activeShape || (countEditing && countPlacing != null) || e.button > 0) return;
    if (elliottMine2 && countEditing && startMineDrag(e)) { v2TookRef.current = true; return; }
    if (v2.tool) { v2TookRef.current = v2.down(e); return; }
    const tv = tvManagerRef.current, ctl = controllerRef.current, el = chartContainerRef.current;
    if (!tv || !ctl || !el) return;
    const rect = el.getBoundingClientRect(), size = tv.pricePaneSize();
    const at = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    if (at.y > size.height || at.x > size.width) return;
    // Smart Note Blueprint v2: chuông cảnh báo / Top-Fit trên chart -> menu bật / xoá / xem thẻ.
    for (const it of alertOverlay ?? []) {
      // SN2: thẻ chuông mép phải của đường cảnh báo (nhiều cảnh báo trùng mức -> menu chọn từng cái).
      if (it.kind === "alertLine") {
        const y = tv.priceToPixel(it.price);
        if (y === null) continue;
        const r = alertTagRect(size.width, size.height, y, it.text);
        if (at.x >= r.x0 && at.x <= r.x1 && at.y >= r.y0 && at.y <= r.y1) {
          e.preventDefault(); e.stopPropagation();
          setBellMenu({ id: it.ids[0], ids: it.ids.length > 1 ? it.ids : undefined, x: e.clientX, y: e.clientY });
          return;
        }
        continue;
      }
      if (it.kind !== "ring" || !it.bell || !it.interactiveId) continue;
      const px = tv.domainToPixel(it.t, it.price);
      if (!px) continue;
      const b = bellHitBox(px.x, px.y, (it.r ?? 5) * (it.emphasis ? 1.5 : 1));
      if (at.x >= b.x0 && at.x <= b.x1 && at.y >= b.y0 && at.y <= b.y1) {
        e.preventDefault(); e.stopPropagation();
        setBellMenu({ id: it.interactiveId, x: e.clientX, y: e.clientY });
        return;
      }
    }
    if (taDrawV2) { v2TookRef.current = v2.down(e); return; }
    const hit = hitTest(primitives, at, (q) => tv.domainToPixel(q.date, q.price, q.f), { tol: e.pointerType === "touch" ? 14 : 7, height: size.height });
    if (!hit) { if (selectedId) setSelectedId(null); return; }
    setSelectedId(hit.id);
    const prim = primitives.find((x) => x.id === hit.id);
    const start = tv.clientToDomain(e.clientX, e.clientY);
    if (!prim || prim.locked || !start) return;
    e.preventDefault(); e.stopPropagation();
    tv.setInteractionLocked(true);
    dragRef.current = { id: hit.id, part: hit.part, index: hit.index, start, orig: prim, pointerId: e.pointerId, moved: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* không bắt được con trỏ */ }
  };
  const dragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current, ctl = controllerRef.current;
    if (!d || d.pointerId !== e.pointerId || !ctl) return false;
    const pt = toDomain(e);
    if (!pt) return true;
    if (!d.moved) { ctl.drawing.beginEdit(); d.moved = true; }
    let patch: PrimitivePatch;
    if (d.part === "body") patch = shiftPrimitive(d.orig, barDates.indexOf(pt.date) - barDates.indexOf(d.start.date), pt.price - d.start.price, barDates);
    else if (d.part === "anchor") patch = { anchor: pt };
    else if (d.part === "pt" && "points" in d.orig) patch = { points: d.orig.toolType === "shape" ? movePoint(d.orig.kind, d.orig.points, d.index ?? -1, pt) : d.orig.points.map((q, k) => (k === d.index ? pt : q)) };
    else patch = { [d.part]: pt } as PrimitivePatch;
    ctl.drawing.updatePrimitive(d.id, patch, { record: false });
    return true;
  };
  const dragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return false;
    dragRef.current = null;
    tvManagerRef.current?.setInteractionLocked(activeTool !== null || dragShape);
    return true;
  };
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // R5: đang chọn ngày neo AVWAP -> nến được bấm thành điểm neo (lưu theo mã).
    if (anchorPick) {
      const pt = toDomain(e);
      if (!pt) return;
      e.preventDefault();
      setAnchor(pt.date);
      setAnchorPick(false);
      if (layerState && !layerState.avwap) controllerRef.current?.layers.toggle("avwap");
      toasts.push(`Đã neo AVWAP ${ticker} tại ${pt.date.slice(0, 16).replace("T", " ")}.`);
      return;
    }
    // DW8: đang đặt điểm của cách đếm chỉnh tay -> bám high/low của nến gần nhất.
    if (countEditing && countPlacing != null) {
      const point = toDomain(e);
      const snapped = point ? snapToCandle(currentBars, point.date, point.price) : null;
      if (!snapped) return;
      e.preventDefault();
      if (elliottNest) {
        const r = placeInTree(treeDraft.value, treeSel, countPlacing, currentBars, point!);
        if (r) treeDraft.set(r); else toasts.push("Không còn nến trống cho điểm này.");
        setCountPlacing(null);
        return;
      }
      if (elliottMine2) {
        const d = mineDraft.value, label = d.points[countPlacing]?.label ?? nextMineLabel(d);
        if (label) mineDraft.set({ ...d, points: countPlacing < d.points.length ? d.points.map((p, k) => (k === countPlacing ? { ...snapped, label } : p)) : [...d.points, { ...snapped, label }] });
        setCountPlacing(null);
        return;
      }
      const cur = countDraft.value;
      const label = cur[countPlacing]?.label ?? COUNT_LABELS[cur.length] ?? "C";
      const next = countPlacing < cur.length ? cur.map((p, k) => (k === countPlacing ? { ...snapped, label } : p)) : [...cur, { ...snapped, label }];
      countDraft.set(next);
      setCountPlacing(null);
      return;
    }
    // T-247: cảm ứng — ngón thứ hai chạm xuống là đang chụm: bỏ nét đang kéo, không thêm điểm. Công cụ bấm từng điểm đặt điểm khi NHẤC ngón.
    if (activeShape || activeTool) {
      const g = touchGateRef.current.press(e);
      if (g === "multi") { dropDragDraft(); return; }
      if (g === "wait" && tapTool) return;
    }
    placePoint(e);
  };
  /** Công cụ đặt điểm bằng cú bấm (khác công cụ giữ và kéo: Trendline, Zone, Fibonacci, cọ vẽ). */
  const tapTool = activeShape ? SHAPE_SPEC[activeShape].mode !== "drag" : activeTool === "fibTimeZone" || activeTool === "elliott";
  const dropDragDraft = () => {
    if (shapeDragRef.current !== null) { shapeDragRef.current = null; controllerRef.current?.drawing.cancelShapeDraft(); }
    if (drawingPointerRef.current !== null) { drawingPointerRef.current = null; controllerRef.current?.drawing.cancelDraw(); }
  };
  const placePoint = (e: React.PointerEvent<HTMLDivElement>) => {
    const controller = controllerRef.current;
    // TA-T6a: hình chung — mỗi cú bấm thêm một điểm; đủ điểm thì tạo hình và trả về con trỏ thường (như TradingView).
    if (activeShape && controller && e.button === 0) {
      const pt = toDomain(e);
      if (!pt) return;
      e.preventDefault();
      // TA-T8: công cụ Chữ — mở ô gõ ngay tại chỗ bấm (thay hộp thoại window.prompt); Enter / bấm ra ngoài = xong, Esc = huỷ.
      if (activeShape === "text") { setActiveShape(null); openTextEditor(null, "text", pt, "", e.clientX, e.clientY); return; }
      // TA-T6b: cọ vẽ / bút dạ quang — giữ con trỏ, thêm điểm theo đường kéo, nhả chuột là xong.
      if (SHAPE_SPEC[activeShape].mode === "drag") {
        shapeDragRef.current = e.pointerId;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* không bắt được con trỏ */ }
      }
      const made = controller.drawing.addShapePoint(activeShape, pt);
      if (made) { setActiveShape(null); setSelectedId(made.id); }
      return;
    }
    if (!activeTool || !controller) return;
    const point = toDomain(e);
    if (!point) return;
    e.preventDefault();
    if (activeTool === "elliott") {
      controller.drawing.addElliottPoint(point);
      if (controller.drawing.getElliottDraft().length === 0) {
        setActiveTool(null);
        if (layerState && !layerState.elliott) controller.layers.toggle("elliott");
      }
      return;
    }
    if (activeTool === "fibTimeZone") { controller.drawing.addFibTimeZone(point); setActiveTool(null); return; }
    drawingPointerRef.current = e.pointerId;
    // Giữ con trỏ để kéo ra ngoài khung vẫn vẽ tiếp; một số trình duyệt di động không cho -> bỏ qua, vẫn vẽ bình thường.
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* không bắt được con trỏ */ }
    controller.drawing.startDraw(activeTool, point);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (moveMineDrag(e)) return;
    if (v2.move(e)) return;
    if (dragMove(e)) return;
    touchGateRef.current.move(e);
    if (touchGateRef.current.multiTouch) return;
    if (shapeDragRef.current === e.pointerId && activeShape) { const pt = toDomain(e); if (pt) controllerRef.current?.drawing.addShapePoint(activeShape, pt); return; }
    if (activeShape && !dragShape && controllerRef.current?.drawing.isDrawingShape()) { const pt = toDomain(e); if (pt) controllerRef.current.drawing.setShapeHover(pt); return; }
    if (drawingPointerRef.current !== e.pointerId) return;
    const point = toDomain(e);
    if (point) controllerRef.current?.drawing.updateDraw(point);
  };
  // ---- TA-T8: ô gõ chữ ngay trên chart (tạo chữ mới / sửa chữ của Chữ, Dấu mũi tên, Mũi tên lên / xuống) ----
  const openTextEditor = (id: string | null, kind: ShapeKind, point: DomainPoint, value: string, clientX: number, clientY: number) => {
    setCtxMenu(null);
    // Mở sau chuỗi sự kiện chuột hiện tại: nếu không, mousedown mặc định đưa focus về khung chart làm ô gõ mất focus và đóng ngay.
    setTimeout(() => setTextEdit({ id, kind, point, value, left: clientX, top: clientY }), 0);
  };
  /** Mở ô sửa đặt đúng chỗ chữ đang vẽ (điểm neo + lệch dọc của ghi chú). */
  const editShapeText = (id: string) => {
    const p = primitives.find((x) => x.id === id), tv = tvManagerRef.current, el = chartContainerRef.current;
    if (!p || p.toolType !== "shape" || !TEXT_KINDS.has(p.kind) || p.locked || !tv || !el) return false;
    const px = tv.domainToPixel(p.points[0].date, p.points[0].price);
    if (!px) return false;
    const r = el.getBoundingClientRect();
    openTextEditor(id, p.kind, p.points[0], p.text ?? "", r.left + px.x, r.top + px.y + (NOTE_DY[p.kind] ?? 0));
    return true;
  };
  const commitText = (cancel = false) => {
    const t = textEdit;
    if (!t) return;
    setTextEdit(null);
    const ctl = controllerRef.current, v = t.value.trim().slice(0, 200);
    if (cancel || !ctl) return;
    if (t.id == null) { if (v) { const made = ctl.drawing.createShape("text", [t.point], v); setSelectedId(made.id); } return; }
    const cur = primitives.find((x) => x.id === t.id);
    // Sửa: xoá hết chữ của công cụ Chữ = giữ chữ cũ (xoá hình bằng Delete); mũi tên được phép bỏ chữ.
    if (!cur || cur.toolType !== "shape" || (cur.text ?? "") === v || (!v && t.kind === "text")) return;
    ctl.drawing.updatePrimitive(t.id, { text: v || undefined });
  };
  // TA-T6b: kết thúc hình kéo tay / bấm nhiều điểm -> chọn hình vừa vẽ, trả về con trỏ thường (như TradingView).
  const finishShape = () => {
    const made = controllerRef.current?.drawing.finishShape();
    setActiveShape(null);
    if (made) setSelectedId(made.id);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (endMineDrag(e, true)) return;
    if (v2.up(e)) return;
    if (dragEnd(e)) return;
    const tap = touchGateRef.current.release(e);
    if (tap && tapTool && (activeShape || activeTool)) { placePoint(e); return; }
    if (shapeDragRef.current === e.pointerId) { shapeDragRef.current = null; finishShape(); return; }
    if (drawingPointerRef.current !== e.pointerId) return;
    drawingPointerRef.current = null;
    const point = toDomain(e);
    if (point) controllerRef.current?.drawing.finishDraw(point);
    else controllerRef.current?.drawing.cancelDraw();
    setActiveTool(null);
  };
  const onPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (endMineDrag(e, false)) return;
    v2.cancel(e);
    if (dragEnd(e)) return;
    touchGateRef.current.cancel(e.pointerId);
    if (shapeDragRef.current === e.pointerId) { shapeDragRef.current = null; controllerRef.current?.drawing.cancelShapeDraft(); return; }
    if (drawingPointerRef.current !== e.pointerId) return;
    drawingPointerRef.current = null;
    controllerRef.current?.drawing.cancelDraw();
  };

  // ================================================================ Super Chart — thao tác của workspace
  const ctlNow = () => controllerRef.current;
  const toggleLayer = (k: LayerKey) => ctlNow()?.layers.toggle(k);
  // T-097: bật một bản vẽ riêng của v4 thì tự bật lớp v4 (nếu đang tắt) để thấy ngay; lựa chọn nhớ theo trình duyệt.
  const toggleV4Opt = (k: keyof V4Opts) => {
    const next = { ...v4Opts, [k]: !v4Opts[k] };
    setV4OptsState(next);
    try { window.localStorage.setItem(V4_OPTS_KEY, JSON.stringify(next)); } catch { /* riêng tư */ }
    if (next[k] && !layerState?.elliottV4) ctlNow()?.layers.enable("elliottV4");
  };
  const applyPreset = (id: string) => {
    const c = ctlNow();
    if (!c) return;
    if (id === "mine") { if (ws.mine) c.layers.setMany(fullLayers(ws.mine, c.getLayerState())); return; }
    const p = presetsFor(elliottOfficial).find((x) => x.id === id);
    if (!p) return;
    c.layers.setMany(presetLayers(p, c.getLayerState()));
    setWs({ dockTab: p.dockTab, ...(p.inspectorTab ? { inspectorTab: p.inspectorTab, inspectorOpen: true } : {}) });
    toasts.push(`Preset “${p.label}” — chỉ đổi lớp hiển thị, hình vẽ và kết quả phân tích giữ nguyên.`);
  };
  const saveMine = () => { if (layerState) { setWs({ mine: layersToSave(layerState), preset: "mine" }); toasts.push("Đã lưu “Bố cục của tôi” theo tài khoản."); } };
  const resetLayout = () => {
    ctlNow()?.layers.setMany(fullLayers({}, ctlNow()!.getLayerState()));
    setWs({ layout: "workspace", inspectorOpen: true, inspectorTab: "overview", dockOpen: true, dockTab: "methods", dockHeight: 420, paneStretch: {}, magnet: false });
    tvManagerRef.current?.applyPaneStretch({});
    toasts.push("Đã khôi phục bố cục mặc định (không đụng tới hình vẽ).");
  };
  const openDock = (tab: DockTab) => {
    const t = resolveDockTab(tab, timeEnabled, baseMapEnabled);
    setWs({ dockTab: t, dockOpen: true });
    setMobileDockOpen(true);
    if (t === "structure" && !layerState?.structure) openStructure();
    if (t === "basemap") ctlNow()?.layers.enable("baseMap");
    setTimeout(() => dockRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" }), 60);
  };
  const pickTool = (t: DrawingToolType) => {
    if (taDrawV2 && isDrawTool(t)) { pickV2(t); return; }
    v2.clear();
    setSelectedId(null); setActiveShape(null); controllerRef.current?.drawing.cancelShapeDraft(); setActiveTool((cur) => (cur === t ? null : t)); setSheet(null); };
  /** T-249: công cụ đã chuyển sang bộ thao tác mới; bỏ mọi nét dở của đường cũ trước. */
  const pickV2 = (t: DrawTool) => {
    const d = controllerRef.current?.drawing;
    d?.cancelDraw(); d?.cancelShapeDraft(); setActiveTool(null); setActiveShape(null); setAnchorPick(false); setSheet(null);
    v2.pick(t);
  };
  const toolOn = (k: string) => activeTool === k || activeShape === k || v2.tool === k;
  const shapeKinds = SHAPE_KINDS.filter((k) => taDrawV2 || !V2_ONLY_KINDS.has(k));
  const onMagnet = () => {
    if (!taDrawV2) { setWs({ magnet: !ws.magnet }); return; }
    toasts.push(`Bám giá mở / cao / thấp / đóng: ${SNAP_LABEL[v2.cycleSnap()]}. Giữ Ctrl để đảo tạm khi vẽ.`);
  };
  const magnetOn = taDrawV2 ? v2.snap !== "off" : ws.magnet, magnetTitle = taDrawV2 ? `Bám giá nến khi vẽ: ${SNAP_LABEL[v2.snap]} (bấm để đổi: tắt, nhẹ, mạnh)` : "Crosshair bám giá nến (Magnet)";
  // TA-T6a: chọn công cụ hình chung (bấm lại = bỏ chọn).
  const pickShape = (k: ShapeKind) => {
    if (taDrawV2 && isDrawTool(k)) { pickV2(k); return; }
    v2.clear();
    setSelectedId(null); setActiveTool(null); controllerRef.current?.drawing.cancelDraw(); setActiveShape((cur) => (cur === k ? null : k)); setSheet(null); };
  const allHidden = primitives.length > 0 && primitives.every((p) => p.hidden);
  const allLocked = primitives.length > 0 && primitives.every((p) => p.locked);
  const SHAPE_ICON: Record<ShapeKind, typeof Minus> = { hline: Minus, vline: SeparatorVertical, hray: ArrowRight, ray: ArrowUpRight, extended: MoveDiagonal, channel: Rows3,
    priceRange: Ruler, dateRange: Calendar, measure: MoveHorizontal, long: CandlestickChart, short: CandlestickChart, text: TypeIcon, arrow: ArrowUpRight,
    xabcd: Waypoints, cypher: Waypoints, headShoulders: ChartNetwork, abcd: Activity, trianglePattern: Triangle, threeDrives: Activity,
    impulse: Activity, correction: Activity, triangleE: Triangle, wxy: Activity, wxyxz: Activity,
    cyclicLines: GitCommitHorizontal, timeCycles: Repeat, sineLine: Waves, brush: Brush, highlighter: Highlighter,
    arrowMarker: MoveUpRight, arrowUp: ArrowBigUp, arrowDown: ArrowBigDown,
    rotatedRect: RectangleHorizontal, path: Route, circle: Circle, ellipse: CircleDashed, polyline: Hexagon, triangleShape: Triangle, arc: Spline, curve: Spline, doubleCurve: Spline };
  const shapeButton = (k: ShapeKind, inSheet = false, after?: () => void) => {
    const Icon = SHAPE_ICON[k];
    return <button key={k} type="button" className={`ws-btn ${inSheet ? "" : "ws-draw-item"}`} aria-pressed={toolOn(k)} data-shape={k} onClick={() => { pickShape(k); after?.(); }}
      title={`${SHAPE_SPEC[k].name} — ${SHAPE_SPEC[k].hint}`} aria-label={SHAPE_SPEC[k].name}>
      <Icon className="w-3.5 h-3.5" style={k === "short" ? { transform: "scaleY(-1)" } : undefined} /><span>{SHAPE_SPEC[k].name}</span></button>;
  };
  /** T-250: Bút nắn nét — vẽ tay, nhả ra hình chuẩn bám đỉnh / đáy. */
  const smartButton = (inSheet: boolean) => (
    <button type="button" className={`ws-btn ${inSheet ? "" : "ws-draw-item"}`} aria-pressed={v2.tool === "smart"} data-tool="smart" onClick={() => pickV2("smart")} title="Bút nắn nét: vẽ tay, nhả ra đường thẳng, hộp hoặc đường gấp khúc bám đỉnh đáy" aria-label="Bút nắn nét">
      <Wand2 className="w-3.5 h-3.5" />{inSheet && <span>Bút nắn nét</span>}
    </button>
  );
  const deleteSelected = () => { if (selectedId) { ctlNow()?.drawing.deletePrimitive(selectedId); setSelectedId(null); toasts.push("Đã xoá hình — Ctrl+Z để hoàn tác.", { label: "Hoàn tác", run: () => ctlNow()?.drawing.undo() }); } };
  const clearAllDrawings = () => { const n = primitives.length; ctlNow()?.drawing.clearAll(); setSelectedId(null); toasts.push(`Đã xoá ${n} hình vẽ.`, { label: "Hoàn tác", run: () => ctlNow()?.drawing.undo() }); };
  const exportPng = () => {
    const c = tvManagerRef.current?.screenshot();
    if (!c) return;
    c.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `${ticker}_${timeframe}_${String(currentBars[currentBars.length - 1]?.date ?? "").slice(0, 10)}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toasts.push("Đã xuất ảnh biểu đồ (PNG, gồm các lớp đang bật).");
    }, "image/png");
  };
  const toggleFullscreen = () => {
    const el = wsRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void el.requestFullscreen?.().catch(() => toasts.push("Trình duyệt không cho bật toàn màn hình."));
  };
  const setRange = (id: RangeId) => { setRangeId(id); tvManagerRef.current?.showLast(rangeBars(timeframe, id, currentBars)); };
  const startCountEditFromToolbar = () => { openDock("elliott"); setElliottTabReq({ tab: "mine", n: Date.now() }); if (!countEditing) startCountEdit(); setSheet(null); };
  const savePaneStretch = () => {
    const tv = tvManagerRef.current;
    // TA-T7 (D5): tỷ lệ của chế độ gọn trên điện thoại không ghi đè tỷ lệ pane đã lưu của máy tính.
    if (!tv || tv.paneCount() < 2) return;
    tv.fitLanes?.(); // T-308: vừa kéo vạch ngăn -> pane làn không cao hơn nội dung
    if (tv.compactPanes()) return;
    setTimeout(() => { const st = tv.paneStretch(); tv.rememberStretch?.(st); if (JSON.stringify(st) !== JSON.stringify(ws.paneStretch)) setWs({ paneStretch: { ...ws.paneStretch, ...st } }); }, 60);
  };

  // Phím tắt toàn workspace (không chặn khi đang gõ; bảng lệnh mở ở mọi nơi trong tab).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const root = wsRef.current;
      if (!root?.isConnected || (!root.offsetParent && document.fullscreenElement !== root)) return;
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") { e.preventDefault(); setPaletteOpen(true); return; }
      if (typing || document.querySelector("dialog[open]")) return;
      const c = controllerRef.current;
      // Đang giữ chuột kéo hình: hoàn tác, xoá lúc này làm lệch lịch sử -> bỏ qua, thả chuột rồi mới nhận (Esc vẫn huỷ thao tác kéo).
      if (taDrawV2 && v2.engine.dragging && ((mod && /^[zy]$/i.test(e.key)) || e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); return; }
      if (taDrawV2 && (e.defaultPrevented || ((e.key === "Escape" || t === document.body) && v2.key(e)))) { e.preventDefault(); return; }
      if (e.key === "Enter" && activeShape && SHAPE_SPEC[activeShape].mode === "multi" && c?.drawing.isDrawingShape()) { e.preventDefault(); finishShape(); return; }
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) c?.drawing.redo(); else c?.drawing.undo(); return; }
      if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); c?.drawing.redo(); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) { e.preventDefault(); deleteSelected(); return; }
      if (e.key === "?") { e.preventDefault(); setShortcutsOpen(true); return; }
      if (e.altKey && !mod) {
        const tool = ({ KeyT: "trendline", KeyR: "rectangle", KeyF: "fibonacci", KeyZ: "fibTimeZone" } as Record<string, DrawingToolType>)[e.code];
        if (tool) { e.preventDefault(); pickTool(tool); }
      }
      if (e.key === "Escape" && selectedId) setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // Bảng lệnh: mọi thao tác của phần chart.
  const commands = useMemo((): Command[] => {
    const list: Command[] = [];
    for (const g of layerGroupsFor(baseMapEnabled, taDrawV2, taSeason === true, taTimeEvents === true)) for (const k of g.keys) list.push({ id: `layer-${k}`, group: g.label, label: `${layerState?.[k] ? "Tắt" : "Bật"} ${LAYER_LABEL[k]}`, active: !!layerState?.[k], run: () => toggleLayer(k) });
    for (const p of PRESETS) list.push({ id: `preset-${p.id}`, group: "Preset", label: p.label, hint: p.hint, run: () => applyPreset(p.id) });
    if (ws.mine) list.push({ id: "preset-mine", group: "Preset", label: "Bố cục của tôi", run: () => applyPreset("mine") });
    list.push({ id: "open-indicators", group: "Chỉ báo", label: "Mở hộp Chỉ báo (tìm, bật / tắt, tham số)", run: () => { setPickerFocus(null); setPickerOpen(true); } });
    for (const t of TOOLS) list.push({ id: `tool-${t.id}`, group: "Vẽ", label: t.label, keys: t.key, run: () => pickTool(t.id) });
    list.push({ id: "fib-ext", group: "Vẽ", label: `Fibonacci mở rộng: ${fibExtensionMode ? "tắt" : "bật"}`, run: handleToggleFibExtension });
    list.push({ id: "count-edit", group: "Vẽ", label: "Chỉnh tay cách đếm Elliott", run: startCountEditFromToolbar });
    for (const tf of ["1m", "5m", "15m", "1H", ...(ta4h === true ? ["4H"] : []), "D", "W", "M"] as Timeframe[]) list.push({ id: `tf-${tf}`, group: "Khung thời gian", label: `Khung ${tf}`, active: timeframe === tf, run: () => handleTimeframeChange(tf) });
    if (taMultiTf === true) list.push({ id: "multi-tf", group: "Khung thời gian", label: `${multiTf.on ? "Tắt" : "Bật"} xem đa khung`, active: multiTf.on, run: multiTf.toggle });
    for (const r of rangesFor(timeframe)) list.push({ id: `range-${r.id}`, group: "Khoảng nhìn", label: r.label, run: () => setRange(r.id) });
    for (const d of dockTabs) list.push({ id: `dock-${d.id}`, group: "Phân tích", label: `Mở ${d.label}`, run: () => openDock(d.id) });
    list.push(
      { id: "undo", group: "Hình vẽ", label: "Hoàn tác", keys: "Ctrl+Z", run: () => ctlNow()?.drawing.undo() },
      { id: "redo", group: "Hình vẽ", label: "Làm lại", keys: "Ctrl+Shift+Z", run: () => ctlNow()?.drawing.redo() },
      { id: "objects", group: "Hình vẽ", label: "Danh sách đối tượng", run: () => { setWs({ inspectorTab: "objects", inspectorOpen: true }); setDrawerOpen(true); } },
      { id: "fit", group: "Biểu đồ", label: "Vừa khung toàn bộ dữ liệu", run: () => tvManagerRef.current?.fit() },
      { id: "latest", group: "Biểu đồ", label: "Về nến mới nhất", keys: "End", run: () => tvManagerRef.current?.goToEnd() },
      { id: "magnet", group: "Biểu đồ", label: taDrawV2 ? `Bám giá nến khi vẽ: đang ${SNAP_LABEL[v2.snap]}` : `Crosshair bám nến: ${ws.magnet ? "tắt" : "bật"}`, run: onMagnet },
      { id: "png", group: "Biểu đồ", label: "Xuất ảnh PNG", run: exportPng },
      { id: "fullscreen", group: "Biểu đồ", label: fullscreen ? "Thoát toàn màn hình" : "Toàn màn hình", run: toggleFullscreen },
      { id: "structure", group: "Phân tích", label: "Phân tích cấu trúc (bật lớp + bảng)", run: openStructure },
      { id: "confluence", group: "Phân tích", label: `Confluence Engine: ${layerState?.aiDetectionMaster ? "tắt" : "bật"}`, run: () => ctlNow()?.layers.setMaster(!layerState?.aiDetectionMaster) },
      { id: "classic", group: "Bố cục", label: ws.layout === "classic" ? "Dùng bố cục workspace mới" : "Bố cục cổ điển (xếp dọc như cũ)", run: () => setWs({ layout: ws.layout === "classic" ? "workspace" : "classic" }) },
      { id: "reset", group: "Bố cục", label: "Khôi phục bố cục mặc định", run: resetLayout },
      { id: "shortcuts", group: "Trợ giúp", label: "Danh sách phím tắt", keys: "?", run: () => setShortcutsOpen(true) },
    );
    return list;
  }, [layerState, ws.mine, ws.magnet, ws.layout, fibExtensionMode, timeframe, fullscreen, dockTabs, baseMapEnabled, ta4h, taSeason, taMultiTf, multiTf.on, taDrawV2, v2.snap, v2.tool]); // eslint-disable-line react-hooks/exhaustive-deps

  // TA-T7 (D5): điện thoại (< 760px) — tối đa 2 pane chỉ báo mở, pane khác gập thành dải mỏng; thanh chip chọn pane mở.
  const compactMode = wsWidth > 0 && wsWidth < 760;
  const paneSig = `${layerState?.volume}${layerState?.rsi}${layerState?.macd}${layerState?.adx}${layerState?.orderflow}${layerState?.foreign}${layerState?.elliottOsc}${layerState?.stoch}${layerState?.stochRsi}${layerState?.atr}${layerState?.obv}${layerState?.mfi}${layerState?.cci}${layerState?.willr}${chartPrefs.volOverlay}${layerState?.volSmart}`;
  useEffect(() => {
    const tv = tvManagerRef.current;
    if (!tv) return;
    tv.setCompactPanes(compactMode ? { max: 2, open: mobilePaneOpen } : null);
    // Pane mới được thêm sau hiệu ứng lớp -> đọc lại sau một nhịp.
    const t = setTimeout(() => { tv.setCompactPanes(compactMode ? { max: 2, open: mobilePaneOpen } : null); setMobilePanes(tv.compactPanes()); }, 0);
    return () => clearTimeout(t);
  }, [compactMode, mobilePaneOpen, paneSig, ticker, timeframe]);


  const classic = ws.layout === "classic";
  const measured = wsWidth > 0;
  const isMobile = measured && wsWidth < 760;
  // Chỉ áp dụng khi đã đo được bố cục thật (môi trường kiểm thử không đo -> giữ như cũ).
  const isWide = !measured || (wsWidth >= 1100 && viewportW >= 1700);
  // T-149 (Chart Pro C5b, cờ taChartExtras): đóng bảng chi tiết trên màn rộng -> còn dải 36px (3 nút tab) như thanh widget TradingView. Cờ tắt: như main.
  const { taChartExtras } = useMarketFeatures();
  const inspectorMode = classic || isMobile ? "off" : isWide ? (ws.inspectorOpen ? "docked" : taChartExtras ? "rail" : "off") : drawerOpen ? "drawer" : "off";
  // 05/12/2026: ô giá thanh đầu là nơi DUY NHẤT hiện giá đóng cửa / giá hiện tại — dùng displayBars (đã ghép nến trực tiếp)
  // để khớp nến cuối trên chart trong phiên; dải KPI bỏ ô "Đóng cửa" trùng lặp.
  const last = displayBars[displayBars.length - 1], prev = displayBars[displayBars.length - 2];
  const chg = last && prev ? last.close - prev.close : null;
  const chgPct = chg != null && prev.close ? (chg / prev.close) * 100 : null;
  const presetLabel = ws.preset === "custom" ? "Tuỳ chỉnh" : ws.preset === "mine" ? "Bố cục của tôi" : PRESETS.find((p) => p.id === ws.preset)?.label ?? "Giá sạch";
  const selected = primitives.find((p) => p.id === selectedId) ?? null;
  const toggleInspector = () => (isWide ? setWs({ inspectorOpen: !ws.inspectorOpen }) : setDrawerOpen((v) => !v));
  const dockShown = isMobile ? mobileDockOpen : ws.dockOpen;
  const fcActive = taFlowCenter && paneVisible && (classic || (dockShown && dockTab === "flow"));
  useEffect(() => { setFcVisible(fcActive); }, [fcActive]);
  // T-235: return sớm đặt SAU mọi hook (trước đây useMarketFeatures + useEffect nằm sau nó → số hook đổi khi số nến 0 ↔ > 0).
  if (bars.length === 0) return <div className="text-xs text-slate-500 italic py-8 text-center">Chưa có dữ liệu nến cho {ticker}.</div>;
  const timeActive = timeEnabled && paneVisible && (classic || (dockShown && dockTab === "time"));

  const toolButton = (t: (typeof TOOLS)[number], inSheet: boolean, after?: () => void) => {
    const Icon = t.icon;
    return (
      <button key={t.id} type="button" onClick={() => { pickTool(t.id); after?.(); }} aria-pressed={toolOn(t.id)} data-tool={t.id} aria-label={t.label} title={`${t.label} (${t.key})`} className="ws-btn ws-btn-amber">
        <Icon className="w-3.5 h-3.5" /><span className={inSheet ? "" : "ws-btn-text-opt"}>{t.short}</span>
      </button>
    );
  };
  const fibExtButton = (inSheet: boolean) => (
    <button type="button" onClick={handleToggleFibExtension} aria-pressed={fibExtensionMode} data-testid="fib-ext" className="ws-btn" title={fibExtensionMode ? "Fib mở rộng: BẬT (127,2 / 161,8 / 261,8%)" : "Fib mở rộng: TẮT"} aria-label="Fibonacci mở rộng">
      <span className="text-[10px] font-black">Ext</span><span className={inSheet ? "" : "ws-btn-text-opt"}>Fib mở rộng</span>
    </button>
  );
  // Yêu cầu 25/10: gộp các công cụ Fibonacci (thoái lui · mở rộng · thời gian) vào MỘT nhóm trên thanh công cụ.
  const FIB_IDS = new Set<DrawingToolType>(["fibonacci", "fibTimeZone"]);
  const fibActive = activeTool != null && FIB_IDS.has(activeTool);
  const fibGroup = (inSheet: boolean) => inSheet ? (
    <div className="flex flex-wrap gap-1 w-full" role="group" aria-label="Fibonacci" data-testid="fib-group">
      {TOOLS.filter((t) => FIB_IDS.has(t.id)).map((t) => toolButton(t, true))}{fibExtButton(true)}
    </div>
  ) : (
    <Popover label={fibActive ? TOOLS.find((t) => t.id === activeTool)?.short ?? "Fib" : "Fibonacci"} icon={<Activity className="w-3.5 h-3.5" />} testid="fib-group-btn" panelTestid="fib-group" side="right"
      title="Fibonacci: thoái lui · mở rộng · thời gian" active={fibActive || fibExtensionMode} optionalLabel width={240}>
      <div className="space-y-1.5">
        <p className="text-[11px] text-slate-400">Bấm công cụ rồi kéo / bấm trên biểu đồ. "Fib mở rộng" thêm mức 127,2 / 161,8 / 261,8% cho hình Fib vẽ sau.</p>
        <div className="flex flex-col gap-1">
          {TOOLS.filter((t) => FIB_IDS.has(t.id)).map((t) => toolButton(t, true, closeOpenPopovers))}
          {fibExtButton(true)}
        </div>
      </div>
    </Popover>
  );
  const toolButtons = (inSheet = false) => (
    <>
      {TOOLS.filter((t) => !FIB_IDS.has(t.id)).map((t) => toolButton(t, inSheet))}
      {fibGroup(inSheet)}
      <button type="button" onClick={startCountEditFromToolbar} aria-pressed={countEditing} className="ws-btn" data-testid="toolbar-count-edit" title="Chỉnh tay cách đếm Elliott (đặt điểm lên biểu đồ)">
        <PencilLine className="w-3.5 h-3.5" /><span className={inSheet ? "" : "ws-btn-text-opt"}>Đếm sóng</span>
      </button>
    </>
  );
  const editButtons = (
    <>
      <button type="button" className="ws-btn" onClick={() => ctlNow()?.drawing.undo()} disabled={!history.canUndo} aria-label="Hoàn tác (Ctrl+Z)" title="Hoàn tác (Ctrl+Z)" data-testid="toolbar-undo"><Undo2 className="w-3.5 h-3.5" /></button>
      <button type="button" className="ws-btn" onClick={() => ctlNow()?.drawing.redo()} disabled={!history.canRedo} aria-label="Làm lại (Ctrl+Shift+Z)" title="Làm lại (Ctrl+Shift+Z)" data-testid="toolbar-redo"><Redo2 className="w-3.5 h-3.5" /></button>
      <button type="button" className="ws-btn" onClick={deleteSelected} disabled={!selectedId} aria-label="Xoá hình đang chọn (Delete)" title="Xoá hình đang chọn (Delete)" data-testid="toolbar-delete"><Trash2 className="w-3.5 h-3.5" /></button>
    </>
  );
  // TA-T5: hộp "Chỉ báo" như TradingView (tìm, nhóm, yêu thích, tham số) — cùng LayerManager với menu "Lớp & pane".
  const indicatorsButton = (
    <button type="button" className="ws-btn" onClick={() => { setPickerFocus(null); setPickerOpen(true); }} data-testid="indicators-btn" title="Chỉ báo (tìm, bật / tắt, tham số)" aria-label="Chỉ báo">
      <Activity className="w-3.5 h-3.5" /><span className="ws-btn-text-opt">Chỉ báo</span>
    </button>
  );
  const structureBtn = (
    <button type="button" onClick={openStructure} data-testid="structure-open" className="ws-btn" aria-label="Cấu trúc MTF" aria-pressed={!!layerState?.structure} title="Phân tích cấu trúc đa khung (bật lớp + mở bảng)">
      <LayoutGrid className="w-3.5 h-3.5" /><span className="ws-btn-text-opt">Cấu trúc MTF</span>
    </button>
  );
  const baseMapSettingsBtn = bm.on ? <button type="button" className="ws-btn mt-2" data-testid="basemap-settings" onClick={() => { setSheet(null); openDock("basemap"); }}>Cài đặt lớp Nền giá</button> : null;
  const layerPopover = layerState && (
    <Popover testid="layers-menu-btn" panelTestid="layers-menu" label="Lớp & pane" title="Lớp & pane" icon={<Layers3 className="w-3.5 h-3.5" />} width={420} align="end"
      active={Object.entries(layerState).some(([k, v]) => v && k !== "aiDetectionMaster" && (k !== "baseMap" || baseMapEnabled) && (k !== "season" || taSeason === true) && (k !== "timeEvents" || taTimeEvents === true))}>
      {taToolbarV2 && <div className="mb-2">{structureBtn}</div>}
      <LayerMenu volSmart={taVolumeSmart === true} state={layerState} onToggle={toggleLayer} baseMap={baseMapEnabled} drawV2={taDrawV2} season={taSeason === true} timeEvents={taTimeEvents === true} settings={settingsProps} />
      {baseMapSettingsBtn}
    </Popover>
  );
  const objectsButton = (
    <button type="button" className={`ws-btn ${inspectorMode !== "off" && ws.inspectorTab === "objects" ? "ws-btn-on" : ""}`} data-testid="objects-btn" data-count={primitives.length} aria-label={`Đối tượng (${primitives.length})`}
      onClick={() => { if (isMobile) { setSheet("objects"); return; } setWs({ inspectorTab: "objects", inspectorOpen: true }); setDrawerOpen(true); }} title="Danh sách đối tượng (hình vẽ)">
      <Shapes className="w-3.5 h-3.5" /><span className="ws-btn-text-opt">Đối tượng</span><span className="font-mono">({primitives.length})</span>
    </button>
  );
  const confluenceBtn = (
    <button type="button" onClick={() => ctlNow()?.layers.setMaster(!layerState?.aiDetectionMaster)} aria-pressed={!!layerState?.aiDetectionMaster} data-testid="confluence-engine" className="ws-btn" aria-label="Confluence"
      title="Đối chiếu hình vẽ tay / mẫu hình với SMC · VSA · Wyckoff (điểm theo luật, không phải mô hình AI)">
      <Waves className="w-3.5 h-3.5" /><span className="ws-btn-text-opt">Confluence</span>
    </button>
  );

  const dataChip = (
    <>
      {dataContext && (
          <Popover testid="data-context-btn" panelTestid="data-context" width={340} title="Nguồn dữ liệu"
            label={<span className="inline-flex items-center gap-1"><ProvenanceBadge kind={dataContext.priceBasis === "INDEX_POINTS" ? "HARD" : "DERIVED"} className="" />
              <span className={`ws-btn-text-opt truncate max-w-[110px] ${dataContext.priceBasis === "ADJUSTED_CUMULATIVE" || dataContext.priceBasis === "INDEX_POINTS" ? "" : "text-amber-300"}`}>{dataContext.priceBasis === "ADJUSTED_CUMULATIVE" ? "Giá điều chỉnh" : dataContext.priceBasis === "INDEX_POINTS" ? "Điểm chỉ số" : dataContext.label}</span>
              {dataContext.warnings.length > 0 && <span className="text-amber-300">⚠{dataContext.warnings.length}</span>}
              <span className={`ws-fresh ws-fresh-${freshness.state}`} data-testid="data-freshness" data-state={freshness.state} title={freshness.detail}>●<span className="ws-btn-text-opt"> {freshness.label}</span></span></span>}>
            <div className="text-[10.5px] text-slate-300 space-y-1">
              <p><b>{dataContext.label}</b> · {bars.length} phiên D · {bars[0]?.date ?? "—"} → {bars[bars.length - 1]?.date ?? "—"}</p>
              <p className={freshness.state === "stale" || freshness.state === "unknown" ? "text-amber-300" : freshness.state === "live" ? "text-emerald-300" : "text-slate-300"} data-testid="data-freshness-detail">● {freshness.detail}</p>
              {dataContext.quality?.nominalCoverage != null && dataContext.quality.nominalCoverage < 1 && <p className="text-amber-300">⚠ Độ phủ giá danh nghĩa {Math.round(dataContext.quality.nominalCoverage * 100)}% — một phần chuỗi chưa đối chiếu được để điều chỉnh.</p>}
              {(dataContext.quality?.eventsSkipped ?? 0) > 0 && <p className="text-amber-300" data-testid="events-skipped">⚠ Bỏ qua {dataContext.quality?.eventsSkipped} sự kiện quyền (thiếu dữ liệu) — giá trước các ngày đó có thể CHƯA được điều chỉnh đủ.</p>}
              {dataContext.quality?.eventsSource && <p className="text-slate-500">Nguồn sự kiện quyền: {dataContext.quality.eventsSource}</p>}
              {iq && isIntradayTf(timeframe) && <p className={iq.coarse ? "text-amber-300" : "text-slate-400"} data-testid="intraday-quality">Nến phút: {iq.barsPerSession} nến/phiên · khoảng cách trung vị {iq.medianGapMin ?? "—"} phút · {iq.flatPct}% nến phẳng{iq.coarse ? ` — chỉ có độ phân giải ~${iq.effectiveResolution}` : ""}</p>}
              <p className="text-slate-400" data-testid="tf-note">{timeframe === "4H" || pendingTf === "4H" ? (hours.isLoading ? "Đang tải nến giờ…" : hours.error ? `⚠ ${hours.error}` : `Khung 4 giờ: mỗi phiên hai nến (sáng từ 9:00, chiều từ 13:00) · ${hours.sessions} phiên · giờ VN${hours.note ? ` · ${hours.note}` : ""}`) : intraday.isLoading ? "Đang tải nến phút SSI…" : intraday.error ? `⚠ ${intraday.error}` : isIntradayTf(timeframe) ? `Khung ${timeframe}: nến phút SSI · ${intraday.sessions.length} phiên gần nhất · giờ VN` : `Khung ${timeframe}: ${timeframe === "D" ? "nến ngày" : "gộp từ nến D"} điều chỉnh`}</p>
              {dataContext.priceBasis === "ADJUSTED_CUMULATIVE" && <p>{corporateActions.length} sự kiện quyền đã điều chỉnh — bật lớp “Sự kiện quyền” để thấy ■ trên biểu đồ.</p>}
              {corporateActions.slice(-8).map((c) => <p key={c.date} className="font-mono text-[10px] text-slate-400">{c.date} {c.label} (hệ số {c.factor})</p>)}
              {dataContext.warnings.map((w) => <p key={w} className="text-amber-300">⚠ {w}</p>)}
            </div>
          </Popover>
        )}
    </>
  );
  const rightTools = (
        <span className="ml-auto inline-flex items-center gap-1" data-testid="ws-right-tools">
          <Popover testid="preset-menu-btn" panelTestid="preset-menu" width={280} align="end" title="Preset bố cục" optionalLabel
            label={<span className="inline-flex items-center gap-1">{presetLabel}<ChevronDown className="w-3 h-3" /></span>} icon={<LayoutGrid className="w-3.5 h-3.5" />}>
            <div className="space-y-1">
              {PRESETS.map((p) => (
                <button key={p.id} type="button" className={`ws-toggle w-full ${ws.preset === p.id ? "ws-toggle-on" : ""}`} data-preset={p.id} onClick={() => applyPreset(p.id)}>
                  <span className="font-bold">{p.label}</span><span className="text-[10px] text-slate-500 truncate">{p.hint}</span>
                </button>
              ))}
              {ws.mine && <button type="button" className={`ws-toggle w-full ${ws.preset === "mine" ? "ws-toggle-on" : ""}`} data-preset="mine" onClick={() => applyPreset("mine")}><span className="font-bold">Bố cục của tôi</span></button>}
              <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-800">
                <button type="button" className="ws-btn" onClick={saveMine} data-testid="preset-save-mine">Lưu làm bố cục của tôi</button>
                <button type="button" className="ws-btn" onClick={resetLayout} data-testid="layout-reset">Khôi phục mặc định</button>
                <button type="button" className="ws-btn" aria-pressed={classic} onClick={() => setWs({ layout: classic ? "workspace" : "classic" })} data-testid="layout-classic">Bố cục cổ điển</button>
              </div>
            </div>
          </Popover>
          <span className={`inline-flex w-4 justify-center ${cloudState === "saving" ? "text-slate-300 animate-pulse" : cloudState === "saved" ? "text-emerald-300/80" : "text-slate-600"}`} data-testid="ws-cloud" data-state={cloudState}
            role="status" aria-label={cloudState === "saving" ? "Đang lưu bố cục" : cloudState === "saved" ? "Bố cục đã lưu theo tài khoản" : cloudState === "local" ? "Bố cục lưu trên máy này" : "Bố cục"}
            title={cloudState === "saving" ? "Đang lưu bố cục…" : cloudState === "saved" ? "Bố cục đã lưu theo tài khoản (tách khỏi hình vẽ)" : cloudState === "local" ? "Bố cục lưu trên máy này (chưa đăng nhập)" : "Bố cục lưu theo tài khoản"}>
            {cloudState === "local" ? <HardDrive className="w-3 h-3" /> : <Cloud className="w-3 h-3" />}
          </span>
          <button type="button" className="ws-btn" onClick={() => setPaletteOpen(true)} data-testid="palette-btn" title="Bảng lệnh (Ctrl/⌘ + K)" aria-label="Bảng lệnh"><CommandIcon className="w-3.5 h-3.5" /><span className="ws-btn-text-opt">⌘K</span></button>
          {isWide && <button type="button" className="ws-btn" onClick={() => setShortcutsOpen(true)} title="Phím tắt (?)" aria-label="Phím tắt"><Keyboard className="w-3.5 h-3.5" /></button>}
          <button type="button" className="ws-btn" onClick={toggleFullscreen} aria-pressed={fullscreen} data-testid="fullscreen-btn" title="Toàn màn hình" aria-label="Toàn màn hình">
            {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}</button>
        </span>
  );
  const inspector = (mode: "docked" | "drawer") => (
    <aside className="ws-inspector" data-mode={mode} data-testid="ws-inspector" aria-label="Bảng chi tiết">
      <div className="ws-insp-resize" role="separator" aria-orientation="vertical" aria-label="Kéo để co giãn bảng chi tiết" aria-valuenow={inspW} aria-valuemin={INSP_W_MIN} aria-valuemax={INSP_W_MAX}
        tabIndex={0} title="Kéo để co giãn bảng · bấm đúp để về mặc định" data-testid="inspector-resize"
        onPointerDown={(e) => { e.preventDefault(); inspDrag.current = { x: e.clientX, w: inspW, id: e.pointerId }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ } }}
        onPointerMove={(e) => { const d = inspDrag.current; if (d && d.id === e.pointerId) setInspWidth(d.w + (d.x - e.clientX)); }}
        onPointerUp={(e) => { if (inspDrag.current?.id === e.pointerId) inspDrag.current = null; }}
        onPointerCancel={() => { inspDrag.current = null; }}
        onDoubleClick={() => setInspWidth(INSP_W_DEFAULT)}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") { e.preventDefault(); setInspWidth(inspW + 16); } if (e.key === "ArrowRight") { e.preventDefault(); setInspWidth(inspW - 16); } }} />
      <div className="ws-tabs" role="tablist" aria-label="Bảng chi tiết">
        {([["overview", "Tổng quan"], ["objects", `Đối tượng (${primitives.length})`], ["notes", "Smart Note"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={ws.inspectorTab === id} data-inspector-tab={id} className="ws-tab" onClick={() => setWs({ inspectorTab: id })}>{label}</button>
        ))}
        <button type="button" className="ws-icon-btn ml-auto" onClick={() => (mode === "drawer" ? setDrawerOpen(false) : setWs({ inspectorOpen: false }))} aria-label="Đóng bảng chi tiết"><XCircle className="w-3.5 h-3.5" /></button>
      </div>
      <div className="ws-inspector-body" ref={inspectorBodyRef}>
        {ws.inspectorTab === "overview" && (
          <PanelBoundary label="Tổng quan" resetKey={`${ticker}|${timeframe}`}><InspectorBrief {...briefProps} onOpen={openDock} /></PanelBoundary>
        )}
        {ws.inspectorTab === "objects" && objectList}
        {/* T-233: Smart Note chỉ còn mô hình, không chờ Wyckoff; tóm tắt số liệu + AI + Order Block gần giá đã sang Tổng quan. */}
        {ws.inspectorTab === "notes" && <SmartNotePanel inline ticker={ticker}>{patternNotes}{pringInsight}{smartNoteWyPro}</SmartNotePanel>}
      </div>
    </aside>
  );
  const onDrawNote = (m: NoteModel | null) => {
    if (pringInsightV2 === true && m?.source === "patterns") setInsightView({ mode: "off" });
    setNoteDrawn(m);
    if (!m) return;
    // SN4: mô hình khung tuần / ngày vẽ trên đúng khung của nó (trước đây mô hình tuần chồng lên chart ngày -> lệch).
    if ((m.timeframe === "D" || m.timeframe === "W") && m.timeframe !== timeframe) { handleTimeframeChange(m.timeframe); toasts.push(`Chuyển sang khung ${m.timeframe === "W" ? "tuần" : "ngày"} để vẽ ${m.title} đúng khung của mô hình.`); return; }
    const i = currentBars.findIndex((b) => b.date >= m.window.from);
    const j = currentBars.findIndex((b) => b.date >= m.window.to);
    // CH3: mô hình đã kết thúc > 30 nến trước -> thu khung về mô hình (+~25% sau mốc cuối) để không bị diễn biến sau đó ép thang giá.
    if (i >= 0 && j >= 0 && currentBars.length - 1 - j > 30) tvManagerRef.current?.showRange(i - 10, j + Math.max(20, Math.round((j - i) * 0.25)));
    else if (i >= 0) tvManagerRef.current?.showLast(Math.max(60, currentBars.length - i + 20));
    toasts.push(`Đang vẽ ${m.title} (${m.sourceLabel}) — bấm "Tắt trên chart" hoặc chip trên chart để tắt.`);
  };
  const onPinNote = (m: NoteModel | null) => {
    const prev = notePins.pinFor(ticker);
    if (!m) { notePins.unpin(ticker); toasts.push(`Đã bỏ ghim ${prev?.title ?? "mô hình"} khỏi chart ${ticker}.`); return; }
    notePins.pin(ticker, m);
    pinHandled.current = `${ticker}|${m.id}|${m.timeframe}`;
    if (noteDrawn?.id !== m.id) onDrawNote(m);
    toasts.push(`📌 Đã ghim ${m.title} (${m.timeframe === "W" ? "tuần" : "ngày"}) — lần mở ${ticker} sau chart tự vẽ mô hình này${prev && prev.id !== m.id ? `, thay cho ${prev.title}` : ""}. Lưu theo tài khoản.`);
  };
  const onSaveNote = (m: NoteModel) => {
    const made = controllerRef.current?.drawing.addPrimitives(notePrimitives(m, currentBars[currentBars.length - 1]?.date ?? m.window.to)) ?? [];
    toasts.push(made.length ? `Đã lưu ${m.title} thành ${made.length} hình vẽ — Ctrl+Z để hoàn tác.` : "Không lưu được mô hình này.", made.length ? { label: "Hoàn tác", run: () => controllerRef.current?.drawing.undo() } : undefined);
  };
  // Smart Note Blueprint v2: cảnh báo mốc mô hình — Bước 3 lưu trên máy này (cảnh báo giá, kiểm bằng giá trực tiếp).
  const addPatternAlert = (ins: PatternInsight, m: Milestone, confirm: boolean) => {
    const meta = { patternKey: patternKeyOf(ins), role: m.role, stars: ins.rating.stars };
    if (alertApi.data) {
      const condition: CenterAlertDraft["condition"] = m.trendline
        ? { type: "line", a: { date: m.trendline.d0, price: m.trendline.p0 }, b: { date: m.trendline.d1, price: m.trendline.p1 }, side: m.kind, ...(confirm ? { confirm: true } : {}) }
        : { type: "level", price: m.price, side: m.kind, ...(confirm ? { confirm: true } : {}) };
      void alertApi.add(ticker, { kind: "pattern", timeframe: ins.pattern.timeframe === "W" ? "W" : "D", label: `${m.label} · ${ins.pattern.label}`, condition, meta })
        .then((r) => toasts.push(r === "server" ? `🔔 Đã gắn cảnh báo ${m.label} ${ticker}${m.trendline ? " (đường động)" : ""}${confirm ? " · kèm nến + KL cuối phiên" : ""} — theo tài khoản, máy chủ kiểm mỗi phút.` : ADD_MESSAGE[r]));
      return;
    }
    const made = alertActions.add(ticker, m.kind, m.price, `${m.label} · ${ins.pattern.label}`, { source: "smart-note",
      patternMeta: { patternKey: patternKeyOf(ins), role: m.role, ...(m.trendline ? { trendline: m.trendline } : {}), ...(confirm ? { requireCandleConfirm: true } : {}), stars: ins.rating.stars } });
    toasts.push(made ? `🔔 Đã gắn cảnh báo ${m.label} ${ticker} (${m.kind === "above" ? "≥" : "≤"} ${Math.round(m.price).toLocaleString("vi-VN")}${m.trendline ? ", đường động" : ""}) — lưu trên máy này.` : "Cảnh báo này đã có.");
  };
  // CH3: cảnh báo mốc cốc tay cầm CAN SLIM (khoá D|CAMSLIM_CUP|<ngày môi trái>) — cùng đường đi với cảnh báo mô hình.
  const addCupAlert = (m: NoteModel, ms: Milestone, confirm: boolean) => {
    const key = cupKeyOf(m), label = `${ms.label} · Cốc tay cầm`;
    if (alertApi.data) {
      void alertApi.add(ticker, { kind: "pattern", timeframe: "D", label, condition: { type: "level", price: ms.price, side: ms.kind, ...(confirm ? { confirm: true } : {}) }, meta: { patternKey: key, role: ms.role } })
        .then((r) => toasts.push(r === "server" ? `🔔 Đã gắn cảnh báo ${ms.label} ${ticker}${confirm ? " · kèm nến + KL cuối phiên" : ""} — theo tài khoản, máy chủ kiểm mỗi phút.` : ADD_MESSAGE[r]));
      return;
    }
    const made = alertActions.add(ticker, ms.kind, ms.price, label, { source: "smart-note", patternMeta: { patternKey: key, role: ms.role, ...(confirm ? { requireCandleConfirm: true } : {}) } });
    toasts.push(made ? `🔔 Đã gắn cảnh báo ${ms.label} ${ticker} (${ms.kind === "above" ? "≥" : "≤"} ${Math.round(ms.price).toLocaleString("vi-VN")}) — lưu trên máy này.` : "Cảnh báo này đã có.");
  };
  const addIhsAlert = (m: NoteModel, ms: Milestone, confirm: boolean) => {
    const key = ihsKeyOf(m), label = `${ms.label} · Vai đầu vai ngược`;
    if (alertApi.data) {
      void alertApi.add(ticker, { kind: "pattern", timeframe: "D", label, condition: { type: "level", price: ms.price, side: ms.kind, ...(confirm ? { confirm: true } : {}) }, meta: { patternKey: key, role: ms.role } })
        .then((r) => toasts.push(r === "server" ? `🔔 Đã gắn cảnh báo ${ms.label} ${ticker}${confirm ? " · kèm nến + KL cuối phiên" : ""} — theo tài khoản, máy chủ kiểm mỗi phút.` : ADD_MESSAGE[r]));
      return;
    }
    const made = alertActions.add(ticker, ms.kind, ms.price, label, { source: "smart-note", patternMeta: { patternKey: key, role: ms.role, ...(confirm ? { requireCandleConfirm: true } : {}) } });
    toasts.push(made ? `🔔 Đã gắn cảnh báo ${ms.label} ${ticker} (${ms.kind === "above" ? "≥" : "≤"} ${Math.round(ms.price).toLocaleString("vi-VN")}) — lưu trên máy này.` : "Cảnh báo này đã có.");
  };
  const pinnedRolesOf = (modelId: string) => new Set<string>([
    ...localAlerts.filter((a) => !a.triggeredAt && a.ticker === ticker.toUpperCase() && a.patternMeta && noteIdFromKey(a.patternMeta.patternKey) === modelId).map((a) => a.patternMeta!.role),
    ...serverPatternAlerts.filter((a) => a.enabled && a.symbol === ticker.toUpperCase() && a.meta && noteIdFromKey(a.meta.patternKey) === modelId).map((a) => a.meta!.role),
  ]);
  // Bước 4: báo khi mô hình đổi trạng thái (Gateway, báo lặp).
  const watchState = (ins: PatternInsight) => void alertApi.add(ticker, { kind: "pattern", timeframe: ins.pattern.timeframe === "W" ? "W" : "D", repeat: true,
    label: ins.pattern.label, condition: { type: "pattern_state", key: patternKeyOf(ins), lastState: ins.pattern.state }, meta: { patternKey: patternKeyOf(ins), role: "state", stars: ins.rating.stars } })
    .then((r) => toasts.push(r === "server" ? `🔔 Sẽ báo khi ${ins.pattern.label} ${ticker} đổi trạng thái (hiện: ${ins.pattern.stateLabel}).` : ADD_MESSAGE[r]));
  const openCard = (modelId: string) => {
    setBellMenu(null);
    setWs({ inspectorTab: "notes", inspectorOpen: true });
    setDrawerOpen(true);
    setCardFocus({ source: modelId.startsWith("camslim:") ? "camslim" : modelId.startsWith("ihs:") ? "ihs" : "patterns", n: Date.now(), modelId });
  };
  const notesFocus = cardFocus && (!noteFocus || cardFocus.n > noteFocus.n) ? cardFocus : noteFocus;
  // PA4: cảnh báo từ thẻ setup Price Action — kho theo tài khoản (Gateway kiểm theo giá đóng cửa); chưa đăng nhập thì không gắn
  // (cảnh báo trên máy chỉ kiểm giá chạm trong phiên, sai nghĩa "đóng cửa").
  const paAlerts: PaAlerts = {
    note: alertApi.data ? null : "Cần đăng nhập: cảnh báo theo giá đóng cửa do máy chủ kiểm theo tài khoản.",
    armed: (s, role) => {
      const d = paAlertDraft(s, role);
      return Boolean(d && alertApi.data?.alerts.some((a) => a.enabled && a.symbol === ticker && JSON.stringify(a.condition) === JSON.stringify(d.condition)));
    },
    add: (s, role) => {
      const d = paAlertDraft(s, role);
      if (!d || !alertApi.data) return;
      void alertApi.add(ticker, d).then((r) => toasts.push(r === "server" ? `🔔 Đã gắn cảnh báo ${ticker}: ${d.label.split(" · ").slice(-1)[0]} — theo tài khoản, máy chủ kiểm sau phiên theo giá đóng cửa.` : ADD_MESSAGE[r]));
    },
  };
  // SM4a: OB gần giá trong Smart Note — "Vẽ lên chart" bật lớp Order Block (nếu đang tắt) rồi cuộn tới nến gốc.
  const onDrawOb = (ob: { date: string }) => {
    const ctl = ctlNow();
    if (ctl && !layerState?.smcOb) ctl.layers.toggle("smcOb");
    const i = currentBars.findIndex((b) => b.date >= ob.date);
    if (i >= 0) tvManagerRef.current?.showLast(Math.max(60, currentBars.length - i + 20));
  };
  // T-233 R1: Wyckoff Pro không phải nội dung mô hình — thu gọn ở cuối Smart Note (đóng sẵn), như "Thống kê tham khảo".
  const smartNoteWyPro = timeframe === "D" && wyckoffPanelV2 !== true
    ? <details className="rounded-md" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }} data-testid="smart-note-wypro">
        <summary className="cursor-pointer px-1.5 py-1 text-[11px] text-slate-200">Wyckoff Pro · tham khảo</summary>
        <div className="px-1.5 pb-1.5"><WyProDeepBlock s={wyScreen} where="smartnote" /></div>
      </details>
    : null;
  const obNote = <SmcObNote smc={smc} bars={displayBars} timeframe={timeframe} onDraw={onDrawOb} />;
  const briefProps = {
    ticker, timeframe, dailyBars: bars, dailyForming, dailyProvisional: dailyBar.provisional, wyScreen, notes: notesDoc && notesDoc.symbol === ticker.toUpperCase() ? notesDoc : null,
    pinnedId: snPin === true ? notePin?.id ?? null : null, snV3: snV3 === true, snV4: snV4 === true, smc,
    indicators: ind, elliottPro: elliottProText, elliottParts: elliottOfficial ? officialParts : elliottParts, // T-236 PR F (L2): động lượng / VSA tính trong Bản tin trên nến D đã đóng
    indexPoints: dataContext?.priceBasis === "INDEX_POINTS",
    priceAdjusted: !dataContext || dataContext.priceBasis === "ADJUSTED_CUMULATIVE" || dataContext.priceBasis === "INDEX_POINTS",
    eventsSkipped: dataContext?.quality?.eventsSkipped ?? 0,
    onOpenCard: openCard, onDrawNote: (m: NoteModel) => onDrawNote(m), onDrawOb,
    autoload: taBriefAutoload === true, structureDoc: structureOn ? structure.data ?? null : null,
  };
  const pringInsight = <PringInsightBlock ticker={ticker}
    shown={pringShown}
    onShownChange={setPringShown} onMarkers={pringInsightV2 === true ? setInsightDoc : setPringMarkDoc}
    onJump={timeframe === "D" ? (d) => jumpToDate(d) : pringInsightV2 && timeframe === "W" ? (d) => jumpToDate(mondayOf(d)) : undefined}
    timeframe={timeframe} view={insightView} onViewChange={setInsightView} cluster={snV3 === true}
    sceneInfo={pringInsightScene ? { drawn: pringInsightScene.drawn, dropped: pringInsightScene.dropped, clipped: pringInsightScene.clipped } : null} />;
  const patternNotes = <PatternNotesBlock ticker={ticker} focus={notesFocus} drawnId={hideScanner ? null : noteDrawn?.id ?? null} onDraw={onDrawNote} onSave={onSaveNote} cluster={snV3 === true} shape={snV3 === true}
    {...(snPin === true ? { pinnedId: notePin?.id ?? null, onPin: onPinNote } : {})}
    headerFor={(m) => { if (m.cup) return <CupNoteHeader m={m} />; if (m.ihs) return <IhsNoteHeader m={m} />; const ins = m.source === "patterns" ? insights.get(m.id) : undefined; return ins ? <InsightHeader ins={ins} evidence={m.evidence} v4={snV4 === true} /> : null; }}
    extraFor={(m) => {
      if (m.ihs) return <IhsAlertBar m={m} pinnedRoles={pinnedRolesOf(m.id)} canConfirm={!!alertApi.data} onAdd={(ms, c) => addIhsAlert(m, ms, c)} />;
      if (m.cup) return <CupAlertBar m={m} pinnedRoles={pinnedRolesOf(m.id)} canConfirm={!!alertApi.data} onAdd={(ms, c) => addCupAlert(m, ms, c)} confluence={notesDaily ? cupConfluence(m.cup, notesDaily) : []} />;
      const ins = m.source === "patterns" ? insights.get(m.id) : undefined;
      return ins ? <InsightAlertBar ins={ins} pinnedRoles={pinnedRolesOf(m.id)} canConfirm={!!alertApi.data} onAdd={(ms, c) => addPatternAlert(ins, ms, c)} onWatchState={alertApi.data ? () => watchState(ins) : undefined} ew={psv2Ew === true} /> : null;
    }}
    rankOf={(m) => (insights.get(m.id)?.fit?.isTopFit ? 0 : 1)}
    onHover={(m) => setNoteHover(m?.id ?? null)} />;
  const objectList = (
    <ObjectList primitives={primitives} selectedId={selectedId} onSelect={setSelectedId} ticker={ticker} saveState={saveState}
      onRename={(id, name) => ctlNow()?.drawing.updatePrimitive(id, { name })}
      onToggleHidden={(id) => { const x = primitives.find((p) => p.id === id); ctlNow()?.drawing.updatePrimitive(id, { hidden: !x?.hidden }); }}
      onToggleLocked={(id) => { const x = primitives.find((p) => p.id === id); ctlNow()?.drawing.updatePrimitive(id, { locked: !x?.locked }); }}
      onDelete={(id) => { ctlNow()?.drawing.deletePrimitive(id); if (selectedId === id) setSelectedId(null); }}
      canUndo={history.canUndo} canRedo={history.canRedo} onUndo={() => ctlNow()?.drawing.undo()} onRedo={() => ctlNow()?.drawing.redo()} onClearAll={clearAllDrawings} />
  );

  // PA2: bấm mẫu nến / vùng / đỉnh đáy trong tab Price Action -> thu khung chart quanh nến đó (ngày của nến tuần là thứ Hai, như chart).
  const jumpToDate = (date: string) => {
    const i = currentBars.findIndex((b) => b.date === date);
    if (i >= 0) tvManagerRef.current?.showRange(i - 40, i + 20);
  };
  // T-077. Nhận ngày sự kiện gốc từ lịch.
  // D dùng ngày phiên, W dùng thứ Hai, M dùng phiên đầu có dữ liệu.
  // Không thay đổi khung biểu đồ khi bấm sự kiện.

  const chartBarDate = (date: string): string | null => {
    if (isIntradayTf(timeframe)) return null;

    if (!bars.some(bar => bar.date === date)) return null;

    if (timeframe === "W") {
      const monday = mondayOf(date);

      return currentBars.some(bar => bar.date === monday)
        ? monday
        : null;
    }

    if (timeframe === "M") {
      const month = date.slice(0, 7);

      return currentBars.find(bar => bar.date.slice(0, 7) === month)
        ?.date ?? null;
    }

    return currentBars.some(bar => bar.date === date) ? date : null;
  };

  const timeEventBarDate = (date: string): string | null =>
    timeCenterV2 === true ? chartBarDate(date) : null;

  const jumpToStructureDate = (date: string) => {
    const target = chartBarDate(date);
    if (target !== null) jumpToDate(target);
  };

  const canJumpToTimeEvent = (date: string) =>
    timeEventBarDate(date) !== null;

  const jumpToTimeEvent = (date: string) => {
    const target = timeEventBarDate(date);

    if (target !== null) jumpToDate(target);
  };

  // T-095: cờ elliottPanelV2 bật -> bảng Elliott Pro hai chế độ (v3 beta / v4); tắt -> bảng cũ y như main.
  const ElliottPanel = elliottPanelV2 === true ? ElliottProPanelV2 : ElliottProPanel;

  const structureReplay: ReplayControl = {
    index: replayIdx, min: REPLAY_MIN_BARS - 1, max: bars.length - 1, date: replayIdx != null ? bars[replayIdx]?.date ?? null : null,
    available: (timeframe === "D" || timeframe === "W") && bars.length > REPLAY_MIN_BARS + 5, onChange: setReplayIdx,
  };
  const dockPanels: Record<DockTab, ReactNode> = {
    structure: structureOn ? (
      <div ref={structurePanelRef}>
        <Mtf3Panel doc={structureDoc ?? undefined} isLoading={structure.isLoading} error={structure.error}
          mode={structureMode} onModeChange={setStructureMode}
          dailyBars={bars}
          benchmarkBars={benchmarkBars}
          exchange={paLayer.venue ?? null} exchangeHistory={exchangePeriods(paLayer.moved)}
          dailyPriceBasis={dataContext?.priceBasis ?? null}
          dailyLastPartial={Boolean(provenance?.partialToday) || Boolean(liveBar && liveBar.date === bars[bars.length - 1]?.date)}
          replayDate={replayOn && replayIdxDeferred != null ? bars[replayIdxDeferred]?.date ?? "" : null}
          onJumpDate={isIntradayTf(timeframe) ? undefined : jumpToStructureDate}
          momentum={structureSummary.data?.momentum && !("error" in structureSummary.data.momentum) ? structureSummary.data.momentum : null}
          replay={structureReplay} />
      </div>
    ) : (
      <div className="text-center py-8 space-y-2">
        <p className="text-[11px] text-slate-400">Cấu trúc thị trường Ngày · Tuần · Tháng (EMA21/50/100 · MA200 · Dow · Minervini · Elliott) chưa bật.</p>
        <button type="button" onClick={openStructure} className="ws-btn ws-btn-on mx-auto">Bật Cấu trúc MTF</button>
      </div>
    ),
    basemap: !baseMapEnabled ? null : bm.on ? <><ReplayBar r={structureReplay} />{bm.panel}</> : (
      <div className="text-center py-8 space-y-2">
        <p className="text-[11px] text-slate-400">Nền giá: mọi nền đã qua, pivot, phá vỡ, mức cắt lỗ tham chiếu{mtfBaseSteps ? ", thang 4 bước và phần Của bạn" : ""} (mô tả, chưa kiểm định) chưa bật.</p>
        <button type="button" onClick={() => openDock("basemap")} className="ws-btn ws-btn-on mx-auto">Bật Nền giá</button>
      </div>
    ),
    elliott: (
      <ElliottPanel ticker={ticker} timeframe={timeframe} tree={waveTree} scenarios={v3Scenarios} dailyBars={bars} tabRequest={elliottTabReq}
        layerOn={!!layerState?.elliottPro} onToggleLayer={() => toggleLayer("elliottPro")} mode={proMode} onMode={setProMode}
        v4LayerOn={!!layerState?.elliottV4} onToggleV4Layer={() => toggleLayer("elliottV4")} v4Opts={v4Opts} onToggleV4Opt={toggleV4Opt} minePoints={userCounts.active?.points ?? null} mineDegree={elliottMine2 ? mineActive?.degree ?? null : null} mapOn={mapLayerOn} onMapOverlay={setMapOverlay}
        mine={<>
          <div className="flex flex-wrap gap-1">
            <button type="button" onClick={startCountEdit} aria-pressed={countEditing} data-testid="elliott-edit"
              className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md border ${countEditing ? "border-cyan-500/50 text-cyan-300 bg-cyan-500/10" : "border-slate-700 text-slate-300"}`}>
              <PencilLine className="w-3 h-3" />Chỉnh tay cách đếm
            </button>
            {userCounts.active && (
              <button type="button" onClick={() => toggleLayer("elliottMine")} aria-pressed={!!layerState?.elliottMine} data-testid="elliott-toggle-mine"
                className={`text-[10px] px-1.5 py-0.5 rounded-md border ${layerState?.elliottMine ? "border-cyan-500/50 text-cyan-300 bg-cyan-500/10" : "border-slate-700 text-slate-400"}`}>
                {layerState?.elliottMine ? "Ẩn" : "Hiện"} cách đếm của tôi
              </button>
            )}
            {elliottNest && (countEditing || (userCounts.active && layerState?.elliottMine)) && <MineViewToggles view={mineView} onChange={setMineView} />}
          </div>
          {countEditing && elliottNest && (
            <ElliottTreeEditor tree={treeNow} sel={treeSel} onSelect={setTreeSel} onChange={treeDraft.set} bars={currentBars} placing={countPlacing} onPlace={setCountPlacing} machine={treeMachine}
              canUndo={treeDraft.canUndo} canRedo={treeDraft.canRedo} onUndo={treeDraft.undo} onRedo={treeDraft.redo}
              onSave={saveTree} onCancel={() => { setCountEditing(false); setCountPlacing(null); }} syncing={userCounts.syncing} cloudOk={userCounts.cloudOk} />
          )}
          {countEditing && elliottMine2 && !elliottNest && (
            <ElliottMineEditor draft={mineNow} onChange={mineDraft.set} bars={currentBars} placing={countPlacing} onPlace={setCountPlacing} machine={mineMachine}
              canUndo={mineDraft.canUndo} canRedo={mineDraft.canRedo} onUndo={mineDraft.undo} onRedo={mineDraft.redo}
              onSave={saveMine2} onCancel={() => { setCountEditing(false); setCountPlacing(null); }} syncing={userCounts.syncing} cloudOk={userCounts.cloudOk} />
          )}
          {countEditing && !elliottMine2 && (
            <ElliottCountEditor points={countDraft.value} onChange={countDraft.set} placing={countPlacing} onPlace={setCountPlacing} violations={countViolations}
              canUndo={countDraft.canUndo} canRedo={countDraft.canRedo} onUndo={countDraft.undo} onRedo={countDraft.redo}
              onSave={saveCountVersion} onCancel={() => { setCountEditing(false); setCountPlacing(null); }} syncing={userCounts.syncing} cloudOk={userCounts.cloudOk} />
          )}
          <ElliottCountHistory doc={userCounts.doc} rejected={userCounts.rejected} statusOf={countStatusOf}
            textOf={elliottMine2 ? (v) => ({ label: mineText(draftOf(v)) + (elliottNest && v.subs?.length ? ` +${v.subs.length} nhóm con` : ""), hint: mineStateOf(v).text }) : undefined}
            onRestore={(id) => { void userCounts.save({ ...userCounts.doc, activeId: id }); controllerRef.current?.layers.enable("elliottMine"); }}
            onDelete={(id) => void userCounts.save({ ...userCounts.doc, activeId: userCounts.doc.activeId === id ? null : userCounts.doc.activeId, versions: userCounts.doc.versions.filter((v) => v.id !== id) })}
            onAuto={() => void userCounts.save({ ...userCounts.doc, activeId: null })} />
          <ElliottAlertsPanel ticker={ticker} timeframe={timeframe} state={drawnState}
            mine={userCounts.active && layerState?.elliottMine ? userCounts.active.points : null} dailyBars={bars}
            mineLevels={treeActive && layerState?.elliottMine ? treeLevels(treeActive) : mineActive && layerState?.elliottMine ? mineLevels(draftOf(mineActive)) : null} />
        </>}
        book={<>
          <ElliottWavePanel mtf={mtf} timeframe={timeframe} intraday={intradayElliott} tree={waveTree} scenarios={v3Scenarios}
            autoOn={!!layerState?.elliottAuto} oscOn={!!layerState?.elliottOsc}
            onToggleAuto={() => toggleLayer("elliottAuto")} onToggleOsc={() => toggleLayer("elliottOsc")}
            fibOn={!!layerState?.elliottFib} projOn={!!layerState?.elliottProj}
            onToggleFib={() => toggleLayer("elliottFib")} onToggleProj={() => toggleLayer("elliottProj")}
            guideOn={!!layerState?.elliottGuide} onToggleGuide={() => toggleLayer("elliottGuide")}
            subOn={!!layerState?.elliottSub} onToggleSub={() => toggleLayer("elliottSub")}
            pick={elliottPick} onPick={setElliottPick} lastClose={currentBars[currentBars.length - 1]?.close ?? null}
            detailOpen={elliottDetail} onToggleDetail={() => setElliottDetail((v) => !v)} />
          {elliottDetail && mtf && <ElliottDeepPanel mtf={mtf} daily={bars} weekly={weeklyBars} ticker={ticker} onClose={() => setElliottDetail(false)} />}
        </>} />
    ),
    methods: wyckoffPanelV2 === true ? (
      <WyckoffPanelV2 ticker={ticker} timeframe={timeframe} dailyBars={bars} result={wyckoffResult} compare={controllerRef.current?.getAnalysis()?.wyckoffAlt ?? null}
        layers={{ wyckoff: !!layerState?.wyckoff, wyckoffPro: !!layerState?.wyckoffPro, wyckoffProFailed: !!layerState?.wyckoffProFailed }}
        onToggleLayer={(k) => toggleLayer(k)} />
    ) : (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <SMCPanel obs={smc.obs} fvgs={smc.fvgs} bos={smc.bos} choch={smc.choch} totals={smc.totals} barCount={currentBars.length} />
        <VSAPanel signals={vsa} />
        {wyckoffResult && <WyckoffPanel result={wyckoffResult} barCount={currentBars.length} timeframe={timeframe} compare={controllerRef.current?.getAnalysis()?.wyckoffAlt ?? null} symbol={ticker} />}
      </div>
    ),
    flow: taFlowCenter ? (
      flowCenterV3 === true ? <FlowCenterV3 active={fcActive} ticker={ticker} isIndex={TA_INDICES.some((x) => x.symbol === ticker)} timeframe={timeframe} bars={currentBars} dailyBars={bars}
        obs={fcZones.obs} fvgs={fcZones.fvgs} pressure={flowPressure}
        book={flowPressure ? { quote: liveQuote, receivedAt: liveAt, session: liveSession ?? liveQuote?.session ?? null } : null} bookHistory={bookRecorder} band={flowBand}
        flow={{ data: flow.data, isLoading: flow.isLoading, error: flow.error }} tapeLoaded={flowEnabled || fcTape} onLoadTape={() => setFcTapeFor(ticker)}
        orderFlow={orderFlow} foreignNote={foreignNote} v2={taFlowState} />
      : <FlowCenter active={fcActive} ticker={ticker} isIndex={TA_INDICES.some((x) => x.symbol === ticker)} timeframe={timeframe} bars={currentBars}
        obs={fcZones.obs} fvgs={fcZones.fvgs} pressure={flowPressure}
        book={flowPressure ? { quote: liveQuote, receivedAt: liveAt, session: liveSession ?? liveQuote?.session ?? null } : null} bookHistory={bookRecorder} band={flowBand}
        flow={{ data: flow.data, isLoading: flow.isLoading, error: flow.error }} tapeLoaded={flowEnabled || fcTape} onLoadTape={() => setFcTapeFor(ticker)}
        orderFlow={orderFlow} foreignNote={foreignNote} v2={taFlowState} />
    ) : (
      <OrderFlowPanel enabled={flowEnabled} loading={flow.isLoading} error={flow.error} orderFlow={orderFlow}
        largePrintThreshold={flow.data?.largePrintThreshold ?? null} foreign={flow.data?.foreign ?? []} coverage={flow.data?.coverage ?? null} foreignNote={foreignNote} />
    ),
    // PA5: tab "Chỉ báo" cũ (thẻ RSI / MACD / ADX + MS-GARCH) đã gỡ; giá trị đã lưu "indicators" mở Price Action (resolveDockTab).
    indicators: null,
    priceaction: <PriceActionPanel ticker={ticker} dailyBars={bars} timeframe={timeframe} priceBasis={dataContext?.priceBasis ?? null} onJump={jumpToDate} alerts={paAlerts}
      active={paneVisible && (classic || (dockShown && dockTab === "priceaction"))}
      focusBar={paFocus?.key === ticker + "|" + timeframe ? paFocus : undefined} />,
    // T-075: cờ timeCenter bật -> không dựng bảng Backtest (R6 + event study CHoCH); cờ tắt: nguyên vẹn như main.
    backtest: timeEnabled ? null : (<>
      <ChartSignalsValidation />
      {chochBacktest && !isIntradayTf(timeframe) && <BacktestPanel data={chochBacktest} />}
      {isIntradayTf(timeframe) && (
        <p className="text-[10px] text-slate-500 rounded-xl p-3" style={{ background: "rgba(2,6,15,0.4)", border: "1px solid rgba(148,163,184,0.08)" }} data-testid="backtest-intraday-note">
          Event study chỉ chạy trên khung D/W/M: cổ phiếu mua trong phiên chưa bán được trong ngày (T+2.5), đo lợi suất theo nến phút sẽ sai bản chất.
        </p>
      )}
    </>),
    time: timeActive ? (
      <Suspense fallback={<p role="status" className="text-[11px]">Đang tải Trung tâm Thời gian…</p>}>
        <TimeCenterPanel active={timeActive} ticker={ticker} seriesTicker={ticker} dailyBars={bars} priceBasis={dataContext?.priceBasis ?? null}
          provenance={dataContext?.provenance ?? null} warnings={dataContext?.warnings} history={wyProHist.data} exchange={paLayer.venue ?? null}
          isIndex={TA_INDICES.some((x) => x.symbol === ticker)} now={nowTick}
          replayDate={replayOn && replayIdxDeferred != null ? bars[replayIdxDeferred]?.date ?? "" : null} flowPressure={flowPressure === true}
          v2={timeEnabled && timeCenterV2 === true} seasonCheck={timeSeasonCheck === true} coreFix={timeCoreFix === true} benchmarkBars={benchmarkBars} benchmarkProvenance={benchmarkProvenance}
          onJump={timeCenterV2 === true ? jumpToTimeEvent : undefined} canJump={timeCenterV2 === true ? canJumpToTimeEvent : undefined} />
      </Suspense>
    ) : null,
    log: taSetupLibrary === true ? (<>
      <SetupLibraryLog ticker={ticker} bars={bars} priceBasis={dataContext?.priceBasis ?? null} onJump={jumpToDate} />
      <AISignalLogPanel log={log} engineOn={!!layerState?.aiDetectionMaster} />
    </>) : <AISignalLogPanel log={log} engineOn={!!layerState?.aiDetectionMaster} />,
  };
  const CLASSIC_ORDER: DockTab[] = ["structure", ...(baseMapEnabled ? ["basemap" as const] : []), "methods", "elliott", timeEnabled ? "time" : "backtest", "flow", "priceaction", "log"];

  const legendKey = `${layerState?.volume}${layerState?.rsi}${layerState?.macd}${layerState?.adx}${layerState?.orderflow}${layerState?.foreign}${layerState?.elliottOsc}${layerState?.stoch}${layerState?.stochRsi}${layerState?.atr}${layerState?.obv}${layerState?.mfi}${layerState?.cci}${layerState?.willr}${layerState?.volSmart}${wsWidth}${fullscreen}${chartPrefs.volOverlay}${paneToolsKey}${studiesKey}`; // đổi khi số pane hoặc kích thước đổi
  return (
    <section ref={wsRef} className="ws" data-testid="ta-workspace" data-layout={classic ? "classic" : "workspace"} data-drawings={primitives.length} data-selected={selectedId ?? ""} data-mode={isMobile ? "mobile" : inspectorMode} aria-label={`Không gian phân tích biểu đồ ${ticker}`}>
      {/* 1. Thanh đầu: mã · giá · khung · khoảng nhìn · nguồn dữ liệu · preset · lưu */}
      <header className="ws-bar ws-head" data-testid="ws-header">
        {tickerSlot}
        {last && (
          <span className="font-mono text-[12px] font-bold text-slate-100 whitespace-nowrap" data-testid="ws-quote" data-live={liveFresh ? "1" : "0"}
            title={`${liveFresh ? "Giá trực tiếp trong phiên" : "Giá đóng cửa"} · ${timeframe === "D" ? "phiên" : "nến"} ${last.date.slice(0, 16)}${chg != null ? ` · ${chg >= 0 ? "+" : ""}${fmtPrice(chg)} so với ${timeframe === "D" ? "phiên" : "nến"} trước` : ""}`}>
            {fmtPrice(last.close)} {chgPct != null && <span className={chgPct >= 0 ? "text-emerald-300" : "text-rose-300"}>{fmtPct(chgPct, true)}</span>}
          </span>
        )}
        <TimeframeSelector compact current={pendingTf ?? timeframe} onChange={handleTimeframeChange} minIntraday={minIntraday}
          loadingIntraday={intraday.isLoading || hours.isLoading} intradayError={intraday.error ?? hours.error} intradaySessions={intraday.sessions.length} fourHour={ta4h === true} />
        {/* TA-T3: kiểu biểu đồ cạnh khung thời gian (như TradingView); khoảng nhìn chuyển xuống dưới trục thời gian. */}
        <ChartTypeMenu type={chartPrefs.type} volOverlay={chartPrefs.volOverlay} onType={(type) => setChartPrefs({ type })} onVolOverlay={(volOverlay) => setChartPrefs({ volOverlay })} />
        {taMultiTf === true && <button type="button" className="ws-btn" aria-pressed={multiTf.on} onClick={multiTf.toggle} data-testid="multi-tf-btn" title="Đa khung: xem cùng mã ở nhiều khung thời gian" aria-label="Xem đa khung thời gian"><PanelsTopLeft className="w-3.5 h-3.5" /><span className="ws-btn-text-opt">Đa khung</span></button>}
        {/* TA-T7 (D3): một thanh trên như TradingView — thanh công cụ cũ gộp vào đây (nút, testid, thứ tự trong nhóm giữ nguyên). */}
        {!isMobile && <div className="ws-group" role="group" aria-label="Phân tích">{indicatorsButton}{layerPopover}{confluenceBtn}{!taToolbarV2 && structureBtn}{taToolbarV2 && !classic && <SessionKpiButton bars={displayBars} timeframe={timeframe} />}</div>}
        {!isMobile && <div className="ws-group" role="group" aria-label="Sửa hình vẽ">{editButtons}{objectsButton}</div>}
        {dataChip}
        {!isMobile && rightTools}
        {/* C11: một nơi quản lý mọi cảnh báo (giá chạm, giá cắt hình vẽ, giá cắt EMA / SMA, mốc Elliott). */}
        <AlertsCenter ticker={ticker} last={last?.close ?? null} api={alertApi} onAdded={(m) => toasts.push(m)} onOpenEvent={openAlertEvent} />
        {!isMobile && (
          <div className="ws-group" role="group" aria-label="Khác" data-testid="ws-toolbar">
            <button type="button" className="ws-btn" onClick={exportPng} data-testid="png-btn" aria-label="Xuất ảnh PNG" title="Xuất ảnh PNG"><Camera className="w-3.5 h-3.5" /></button>
            {!classic && <button type="button" className="ws-btn" aria-pressed={inspectorMode !== "off"} onClick={toggleInspector} data-testid="inspector-btn" aria-label="Bảng chi tiết" title="Bảng chi tiết"><PanelRight className="w-3.5 h-3.5" /></button>}
          </div>
        )}
        <span className="sr-only" data-testid="price-basis">{dataContext?.label} · {bars.length} phiên</span>
      </header>
      {/* T-011 P4: dải 3 chỉ số (05/12: bỏ ô "Đóng cửa" — giá đã ở thanh đầu) của nến gần nhất (số liệu thật từ chính các nến đang vẽ).
          05/12: căn đúng cột chart — trừ thanh vẽ dọc (40px + khe 6px) và bảng chi tiết khi gắn (rộng inspW + khe 6px). */}
      {!classic && !(taToolbarV2 && !isMobile) && <SessionKpiStrip bars={displayBars} timeframe={timeframe}
        style={{ marginLeft: isMobile ? 0 : 46, marginRight: inspectorMode === "docked" ? inspW + 6 : inspectorMode === "rail" ? 42 : 0 }} />}

      {highlightRange && fanEnd && (
        <span className="max-w-full px-2 py-0.5 rounded-lg bg-slate-950/90 border border-violet-400/40 text-[11px] text-violet-200 inline-flex flex-wrap items-center gap-2 self-start" data-testid="highlight-chip">
          Mẫu {finderDay(highlightRange.start)} → {finderDay(highlightRange.end)}
          <span className="flex flex-wrap items-center gap-2" data-testid="pf-fan">
            <span title="Khoảng một nửa kết quả sau 20 phiên của các mẫu tương tự nằm trong dải này. Dải đã co về mặt bằng chung và tính theo độ biến động của mã. Không phải dự báo.">Mô phỏng sau 20 phiên từ {highlight?.fan?.analogFan.count} mẫu đã qua{highlight?.fan?.analogFan.periods ? ` (${highlight.fan.analogFan.periods} đợt)` : ""}</span>
            <span>Thấp {viPrice(fanEnd.lo, priceDigits)}</span>
            <span>Giữa {viPrice(fanEnd.mid, priceDigits)}</span>
            <span>Cao {viPrice(fanEnd.hi, priceDigits)}</span>
            {highlight?.fan?.analogFan.base && last && <span className="text-slate-400" title="Dải của mọi mã trong một năm, cùng độ biến động. Gần trùng với dải mẫu nghĩa là hình dạng không cho thêm thông tin.">Mặt bằng {viPrice(last.close * (1 + highlight.fan.analogFan.base.p25), priceDigits)} – {viPrice(last.close * (1 + highlight.fan.analogFan.base.p75), priceDigits)}</span>}
            <button type="button" className="ws-btn" onClick={() => tvManagerRef.current?.showNear(isMobile ? 55 : 90, 26)}>Phóng dải</button>
            <button type="button" className="ws-btn" onClick={() => {
              const index = currentBars.findIndex(b => b.date >= highlightRange.start);
              if (index >= 0) tvManagerRef.current?.showNear(Math.max(90, currentBars.length - index + 10), 26);
            }}>Xem cả mẫu</button>
          </span>
          <button type="button" className="ws-btn" aria-label="Bỏ khoanh vùng" onClick={() => setHighlightRange(null)}><XCircle className="w-3.5 h-3.5" /></button>
        </span>
      )}
      {/* 3. Thân: chart (+ bảng chi tiết) */}
      <div className="ws-body" data-inspector={inspectorMode} style={{ "--ws-insp-w": `${inspW}px` } as React.CSSProperties}>
        {/* TA-T6a: thanh vẽ DỌC bên trái như TradingView — công cụ cũ (cùng data-tool) + nhóm hình mới + khoá / ẩn tất cả. */}
        {!isMobile && (
          <nav className="ws-drawbar" aria-label="Công cụ vẽ" data-testid="ws-drawbar">
            <button type="button" className="ws-btn ws-draw-item" aria-pressed={!activeTool && !activeShape && !v2.tool} onClick={() => { v2.clear(); setActiveTool(null); setActiveShape(null); controllerRef.current?.drawing.cancelDraw(); }} title="Con trỏ (Esc)" aria-label="Con trỏ"><span aria-hidden>↖</span></button>
            {toolButtons()}
            {SHAPE_GROUPS.map((g) => {
              const kinds = shapeKinds.filter((k) => SHAPE_SPEC[k].group === g.id);
              const cur = kinds.find((k) => toolOn(k)), on = cur !== undefined;
              const Icon = SHAPE_ICON[cur ?? kinds[0]];
              return (
                <Popover key={g.id} side="right" label={g.label} icon={<Icon className="w-3.5 h-3.5" />} testid={`shape-group-${g.id}`} panelTestid={`shape-group-panel-${g.id}`} title={g.label} active={on} optionalLabel width={240}>
                  <div className="flex flex-col gap-1">{kinds.map((k) => shapeButton(k, true, closeOpenPopovers))}</div>
                </Popover>
              );
            })}
            <span className="ws-draw-sep" aria-hidden />
            {taDrawV2 && smartButton(false)}
            <button type="button" className="ws-btn ws-draw-item" aria-pressed={magnetOn} onClick={onMagnet} data-testid="magnet-btn" title={magnetTitle} aria-label="Crosshair bám nến"><Magnet className="w-3.5 h-3.5" /></button>
            <button type="button" className="ws-btn ws-draw-item" aria-pressed={allLocked} disabled={!primitives.length} onClick={() => ctlNow()?.drawing.setAll({ locked: !allLocked })} data-testid="draw-lock-all"
              title={allLocked ? "Mở khoá tất cả hình vẽ" : "Khoá tất cả hình vẽ"} aria-label={allLocked ? "Mở khoá tất cả hình vẽ" : "Khoá tất cả hình vẽ"}>{allLocked ? <Lock className="w-3.5 h-3.5" /> : <LockOpen className="w-3.5 h-3.5" />}</button>
            <button type="button" className="ws-btn ws-draw-item" aria-pressed={allHidden} disabled={!primitives.length} onClick={() => ctlNow()?.drawing.setAll({ hidden: !allHidden })} data-testid="draw-hide-all"
              title={allHidden ? "Hiện tất cả hình vẽ" : "Ẩn tất cả hình vẽ"} aria-label={allHidden ? "Hiện tất cả hình vẽ" : "Ẩn tất cả hình vẽ"}>{allHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</button>
          </nav>
        )}
        {bellMenu && (() => {
          const isFit = bellMenu.id.startsWith("fit:"), modelId = isFit ? bellMenu.id.slice(4) : null;
          const al = isFit ? null : localAlerts.find((a) => a.id === bellMenu.id) ?? null;
          const sv = isFit || al ? null : serverPatternAlerts.find((a) => a.id === bellMenu.id) ?? null;
          const cardId = modelId ?? (al?.patternMeta ? noteIdFromKey(al.patternMeta.patternKey) : sv?.meta ? noteIdFromKey(sv.meta.patternKey) : null);
          const ins = modelId ? insights.get(modelId) : undefined;
          const cupModel = modelId && noteDrawn?.id === modelId && noteDrawn.cup ? noteDrawn : null;
          const ihsModel = modelId && noteDrawn?.id === modelId && noteDrawn.ihs ? noteDrawn : null;
          return (
            <div className="ws-ctx" role="menu" aria-label="Cảnh báo trên chart" data-testid="bell-menu" style={{ left: bellMenu.x, top: bellMenu.y }} onPointerDown={(e) => e.stopPropagation()}>
              {bellMenu.ids && (<>
                <p className="px-2.5 py-1 text-[11px] text-slate-400">{bellMenu.ids.length} cảnh báo cùng mức — chọn một:</p>
                {bellMenu.ids.map((id) => { const a = localAlerts.find((x) => x.id === id), b = serverPatternAlerts.find((x) => x.id === id); return (
                  <button key={id} type="button" role="menuitem" data-testid="bell-menu-pick" onClick={() => setBellMenu({ id, x: bellMenu.x, y: bellMenu.y })}>{a?.label ?? b?.label ?? "Cảnh báo"}</button>); })}
                <button type="button" role="menuitem" onClick={() => setBellMenu(null)}>Đóng</button>
              </>)}
              {!bellMenu.ids && <>
              <p className="px-2.5 py-1 text-[11px] text-slate-400">{al ? `${al.label ?? "Cảnh báo"}${al.triggeredAt ? " · đã báo" : " · đang chờ"} · trên máy này` : sv ? `${sv.label || "Cảnh báo"} · ${sv.enabled ? "đang bật" : "đang tắt"} · theo tài khoản` : "Điểm dự kiến kích hoạt (Top-Fit)"}</p>
              {sv && <button type="button" role="menuitem" data-testid="bell-menu-toggle" onClick={() => { alertApi.toggle(sv.id); setBellMenu(null); }}>{sv.enabled ? "Tắt cảnh báo" : "Bật lại cảnh báo"}</button>}
              {sv && <button type="button" role="menuitem" onClick={() => { alertApi.remove(sv.id); setBellMenu(null); toasts.push("Đã xoá cảnh báo."); }}>Xoá cảnh báo</button>}
              {isFit && ins && <button type="button" role="menuitem" data-testid="bell-menu-arm" onClick={() => { addPatternAlert(ins, milestonesOf(ins)[0], false); setBellMenu(null); }}>Gắn cảnh báo phá vỡ biên</button>}
              {isFit && !ins && cupModel && <button type="button" role="menuitem" data-testid="bell-menu-arm" onClick={() => { addCupAlert(cupModel, cupMilestones(cupModel)[0], false); setBellMenu(null); }}>Gắn cảnh báo phá vỡ pivot</button>}
              {isFit && !ins && ihsModel && <button type="button" role="menuitem" data-testid="bell-menu-arm" onClick={() => { addIhsAlert(ihsModel, ihsMilestones(ihsModel)[0], false); setBellMenu(null); }}>Gắn cảnh báo phá vỡ cổ +3%</button>}
              {al && <button type="button" role="menuitem" data-testid="bell-menu-remove" onClick={() => { alertActions.remove(al.id); setBellMenu(null); toasts.push("Đã xoá cảnh báo."); }}>Xoá cảnh báo</button>}
              {cardId && <button type="button" role="menuitem" data-testid="bell-menu-card" onClick={() => openCard(cardId)}>Xem thẻ trong Smart Note</button>}
              <button type="button" role="menuitem" onClick={() => setBellMenu(null)}>Đóng</button>
              </>}
            </div>
          );
        })()}
        {ctxMenu && (
          <div className="ws-ctx" role="menu" aria-label="Menu biểu đồ" data-testid="chart-context-menu" style={{ left: ctxMenu.x, top: ctxMenu.y }}
            onPointerDown={(e) => e.stopPropagation()}>
            {ctxMenu.point && <button type="button" role="menuitem" onClick={() => { ctlNow()?.drawing.createShape("hline", [ctxMenu.point!]); setCtxMenu(null); }}>Đường ngang tại {viPrice(ctxMenu.point.price, priceDigits)}</button>}
            <button type="button" role="menuitem" onClick={() => { setRangeId("all"); tvManagerRef.current?.fit(); setCtxMenu(null); }}>Vừa khung toàn bộ dữ liệu</button>
            <button type="button" role="menuitem" onClick={() => { tvManagerRef.current?.goToEnd(); setCtxMenu(null); }}>Về nến mới nhất</button>
            {/* C11: thêm cảnh báo ngay trên chart như TradingView. */}
            {ctxMenu.point && <button type="button" role="menuitem" data-testid="ctx-alert-price" onClick={() => addAlert(priceAlert(ctxMenu.point!.price, currentBars[currentBars.length - 1]?.close ?? null))}>Cảnh báo khi giá chạm {viPrice(ctxMenu.point.price, priceDigits)}</button>}
            {selected && <button type="button" role="menuitem" data-testid="ctx-alert-drawing" onClick={() => addAlert(drawingAlert(selected, currentBars[currentBars.length - 1]?.close ?? null, timeframe, barDates, currentBars.length - 1))}>Cảnh báo khi giá cắt hình này</button>}
            {selected && selected.toolType === "shape" && TEXT_KINDS.has(selected.kind) && !selected.locked && (
              <button type="button" role="menuitem" data-testid="ctx-edit-text" onClick={() => editShapeText(selected.id)}>Sửa chữ…</button>
            )}
            {selectedId && <button type="button" role="menuitem" onClick={() => { deleteSelected(); setCtxMenu(null); }}>Xoá hình đang chọn</button>}
            {primitives.length > 0 && <button type="button" role="menuitem" onClick={() => { ctlNow()?.drawing.setAll({ hidden: !allHidden }); setCtxMenu(null); }}>{allHidden ? "Hiện" : "Ẩn"} tất cả hình vẽ</button>}
            {primitives.length > 0 && <button type="button" role="menuitem" onClick={() => { ctlNow()?.drawing.setAll({ locked: !allLocked }); setCtxMenu(null); }}>{allLocked ? "Mở khoá" : "Khoá"} tất cả hình vẽ</button>}
            <button type="button" role="menuitem" onClick={() => { setCtxMenu(null); setPickerFocus(null); setPickerOpen(true); }}>Mở hộp Chỉ báo…</button>
          </div>
        )}
        {/* TA-T8: ô gõ chữ ngay trên chart, đặt tại điểm neo (cố định theo màn hình; cuộn / đổi khung thì tự lưu). */}
        {textEdit && (
          <input
            type="text" autoFocus maxLength={200} className="ws-text-edit" data-testid="chart-text-input"
            aria-label={textEdit.id ? "Sửa chữ trên biểu đồ" : "Chữ trên biểu đồ"} placeholder="Gõ chữ — Enter để xong, Esc để huỷ"
            style={{ left: textEdit.left - 4, top: textEdit.top - 19, width: Math.min(560, Math.max(180, textEdit.value.length * 7.6 + 28)) }}
            value={textEdit.value}
            onChange={(e) => setTextEdit({ ...textEdit, value: e.target.value })}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); commitText(); } if (e.key === "Escape") { e.preventDefault(); commitText(true); } }}
            onBlur={() => commitText()}
            onPointerDown={(e) => e.stopPropagation()}
          />
        )}
        <div className="ws-stage" ref={setStageEl} data-testid="ta-chart" onPointerUpCapture={savePaneStretch}>
          {bm.card}
          <SmcObOverlay layers={layerState} smc={smc} timeframe={timeframe} onToggle={toggleLayer} />
          <ChartLegend tv={tvApi} bars={displayBars} ticker={ticker} timeframe={timeframe} paneNotes={vsResult ? { ...paneNotes, volume: VOL_SMART_NOTE } : paneNotes} paneValue={paneValueAll} paneStatus={vsStatus} priceExtras={priceExtrasAll} paneTitle={paneTitleAll} layoutKey={legendKey}
            onClosePane={closeLegend} onSettings={legendSettings} hasSettings={(k) => isStudyId(k) || CATALOG.some((c) => c.key === k && c.settings) || Boolean(legendLive && PLOT_SPEC[k as LayerKey])} live={legendLive} paneTools={paneToolsUi} />
          {taChartExtras && !classic && <BarCountdown tv={tvApi} timeframe={timeframe} active={forming} />}
          <div className="ws-chips">
            {noteDrawn && !hideScanner && (
              <span className="px-2 py-0.5 rounded-lg text-[11px] inline-flex items-center gap-1" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)", color: "var(--q-text)" }} data-testid="note-drawn-chip">
                {snPin === true && notePin?.id === noteDrawn.id && <Pin className="w-3 h-3" aria-label="Đã ghim" data-testid="note-drawn-pinned" />}
                Mô hình: {noteDrawn.sourceLabel} · {noteDrawn.title}
                {psv2Ew === true && noteDrawn.source === "patterns" && (
                  <button type="button" className="underline" data-testid="pattern-waves-toggle" aria-pressed={waveLabels} disabled={ewLayerOn}
                    title={ewLayerOn ? "Đang bật lớp đếm sóng Elliott — nhãn mô hình dùng Đỉnh/Đáy để chart chỉ có một cách đếm" : "Đổi nhãn điểm mô hình: đếm sóng Elliott (mô tả, chưa kiểm định) hoặc Đỉnh/Đáy"}
                    onClick={() => setWaveLabels(!waveLabels)}>{waveLabels && !ewLayerOn ? "Nhãn: Sóng" : "Nhãn: Đỉnh/Đáy"}</button>
                )}
                <button type="button" className="underline" onClick={() => setNoteDrawn(null)} aria-label="Tắt mô hình trên chart">tắt</button>
              </span>
            )}
            {snPin === true && pinDecision?.kind === "missing" && (
              <span className="text-[11px] text-slate-300" data-testid="note-pin-missing">
                <Pin className="w-3 h-3 inline" aria-hidden /> Đã ghim: {notePin?.title} · tạm không thấy trong lần quét ({pinDecision.sessions}/{PIN_GRACE_SESSIONS} phiên)
              </span>
            )}
            {snPin === true && pinDecision?.kind === "other-tf" && !(noteDrawn && noteDrawn.id === pinDecision.model.id) && (
              <span className="px-2 py-0.5 rounded-lg text-[11px] inline-flex items-center gap-1" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)", color: "var(--q-text)" }} data-testid="note-pin-chip">
                <Pin className="w-3 h-3" aria-hidden />Đã ghim: {pinDecision.model.title} · khung {pinDecision.model.timeframe === "W" ? "tuần" : "ngày"}
                <button type="button" className="underline" onClick={() => onDrawNote(pinDecision.model)} data-testid="note-pin-open">xem</button>
              </span>
            )}
            {pringLabelChip && (
              <span className="px-2 py-0.5 rounded-lg text-[11px] inline-flex items-center gap-1" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)", color: "var(--q-text)" }} data-testid="pring-waves-chip">
                Mô hình giá (Pring)
                <button type="button" className="underline" data-testid="pring-waves-toggle" aria-pressed={waveLabels} disabled={ewLayerOn}
                  title={ewLayerOn ? "Đang bật lớp đếm sóng Elliott — nhãn mô hình dùng Đỉnh/Đáy để chart chỉ có một cách đếm" : "Đổi nhãn điểm mô hình: đếm sóng Elliott (mô tả, chưa kiểm định) hoặc Đỉnh/Đáy"}
                  onClick={() => setWaveLabels(!waveLabels)}>{waveLabels && !ewLayerOn ? "Nhãn: Sóng" : "Nhãn: Đỉnh/Đáy"}</button>
              </span>
            )}
            {/* TA-T7 (D5): điện thoại tối đa 2 pane chỉ báo mở — chạm chip để mở pane đang gập (pane mở lâu nhất gập lại). */}
            {mobilePanes && (
              <span className="ws-pane-pick" role="group" aria-label="Pane chỉ báo đang mở" data-testid="mobile-pane-pick">
                {mobilePanes.map((p) => (
                  <button key={p.kind} type="button" aria-pressed={p.open} data-pane={p.kind}
                    onClick={() => setMobilePaneOpen((cur) => [...cur.filter((k) => k !== p.kind), p.kind].slice(-2))}
                    title={p.open ? "Pane đang mở" : "Chạm để mở pane này"}>{PANE_LABEL[p.kind] ?? p.kind}</button>
                ))}
              </span>
            )}
            {/* T-148 (22/12/2026): bỏ chip "Nến cuối đang hình thành…" trên chart (gây rối) — nến cuối vẫn vẽ rỗng; mô tả cho trình đọc màn hình giữ nguyên. */}
            {analysisError && (
              <span role="alert" className="px-2 py-0.5 rounded-lg bg-red-950/80 border border-red-500/40 text-[10px] text-red-200 inline-flex items-center gap-1 pointer-events-auto" data-testid="analysis-error">
                Phân tích {ticker} lỗi — chưa có SMC / VSA / Wyckoff cho dữ liệu này ({analysisError.slice(0, 80)})
                <button type="button" className="underline" onClick={() => controllerRef.current?.retryAnalysis()}>Thử lại</button>
              </span>
            )}
            {layerState?.foreign && foreignNote && !flow.isLoading && (
              <span className="px-2 py-0.5 rounded-lg bg-slate-950/85 border border-slate-600/50 text-[10px] text-slate-300" data-testid="foreign-note">Khối ngoại: {foreignNote}</span>
            )}
            {elliottStyle && elliottV4Model && <ElliottCountPicker ticker={ticker} lines={elliottLineBtn ? { on: !v4Opts.noLine, toggle: () => toggleV4Opt("noLine") } : undefined} />}
            {layerState?.elliottPro && elliottProText && (
              <div className="px-2 py-1 rounded-lg bg-slate-950/85 border border-slate-600/50 text-[10px] leading-snug text-slate-100 flex flex-wrap items-center gap-1 max-w-full"
                data-testid="elliott-pro-chip" title="Elliott Pro (engine v3) — diễn giải EXPERIMENTAL, không phải khuyến nghị">
                <span className="truncate max-w-full">{elliottProText}</span>
                <span className="flex gap-0.5" role="radiogroup" aria-label="Chế độ Elliott Pro">
                  {ELLIOTT_PRO_MODES.map((m) => (
                    <button key={m.id} type="button" role="radio" aria-checked={proMode === m.id} onClick={() => setProMode(m.id)} data-testid={`elliott-pro-mode-${m.id}`}
                      className={`px-1 rounded border text-[10px] ${proMode === m.id ? "border-q-accent/60 bg-q-accent/15 text-q-accent-strong" : "border-slate-700 text-slate-400"}`}>{m.label}</button>
                  ))}
                </span>
              </div>
            )}
            {structureOn && structure.data && (
              <div className={`px-2 py-1 rounded-lg bg-slate-950/85 border text-[10px] leading-snug ml-auto ${VERDICT_CHIP[structure.data.decision?.state === "setup" ? "bull" : structure.data.decision?.state === "blocked" ? "warn" : "neutral"]}`}
                data-testid="structure-chip" title={structureHeadline}>
                <b>{structureTfa ? `${structureTfa.tf === "W" ? "Tuần" : structureTfa.tf === "M" ? "Tháng" : "Ngày"}: ${STAGE_STYLE[structureTfa.stage].short} (${structureTfa.stageAge} nến)` : "MTF v3"}</b>
                <span className="text-slate-300"> · {structureTfa?.dowLabel.split(" (")[0] ?? ""}</span>
                <span className="hidden sm:inline text-slate-400"> · {structure.data.decision?.state === "setup" ? "có thiết lập (mô tả)" : structure.data.decision?.state === "blocked" ? "thiết lập bị chặn" : "chờ"}</span>
              </div>
            )}
            {highlightRange && !fanEnd && (
              <span className="px-2 py-0.5 rounded-lg bg-violet-500/15 border border-violet-400/40 text-[10px] text-violet-200 inline-flex items-center gap-1" data-testid="highlight-chip">
                Mẫu hình {highlightRange.start} → {highlightRange.end}
                {highlight?.fan?.ticker===ticker && <span> · Chưa vẽ dải 20 phiên: {fanBlocked ?? (timeframe!=="D"||replayed?"Cần khung ngày hiện tại":"Phiên chưa khớp dữ liệu quét")}</span>}
                <button type="button" aria-label="Bỏ khoanh vùng" onClick={() => setHighlightRange(null)}><XCircle className="w-3 h-3" /></button>
              </span>
            )}
          </div>
          {classic && wyckoffResult && <SmartNotePanel ticker={ticker} summary={{ ticker, wyckoff: wyckoffResult, smc, vsa, rsi: rsiResult, macd: macdResult, adx: adxResult }}>{patternNotes}{pringInsight}{obNote}{smartNoteWyPro}</SmartNotePanel>}
          {classic && !wyckoffResult && pringInsightV2 && pringInsight /* T-060 PI-3c: Insight không chờ Wyckoff */}
          {anchorPick && (
            <div className="ws-hint" data-testid="anchor-hint" role="status">
              Bấm vào nến để neo AVWAP cho {ticker}
              <button type="button" className="underline" onClick={() => setAnchorPick(false)}>Huỷ (Esc)</button>
            </div>
          )}
          {v2.tool && !anchorPick && (
            <div className="ws-hint" data-testid="drawing-hint" role="status">
              Đang vẽ {v2.hint}{isMobile && !isStroke(v2.tool) ? " · kéo để ngắm, chạm để đặt" : ""}{" "}
              <button type="button" className="underline" onClick={v2.clear}>Huỷ (Esc)</button>
            </div>
          )}
          {!anchorPick && !v2.tool && (activeShape || activeTool || (countEditing && countPlacing != null) || selected) && (
            <div className="ws-hint" data-testid="drawing-hint" role="status">
              {activeShape ? <>Đang vẽ {SHAPE_SPEC[activeShape].name} — {SHAPE_SPEC[activeShape].hint}{" "}
                {SHAPE_SPEC[activeShape].mode === "multi" && shapeDraft && shapeDraft.points.length >= SHAPE_SPEC[activeShape].clicks
                  && <button type="button" className="underline" data-testid="shape-finish" onClick={finishShape}>Xong (Enter)</button>}{" "}<button type="button" className="underline" onClick={() => { controllerRef.current?.drawing.cancelShapeDraft(); setActiveShape(null); }}>Huỷ (Esc)</button></>
                : activeTool ? <>Đang vẽ {TOOLS.find((t) => t.id === activeTool)?.label} — {activeTool === "fibTimeZone" ? "bấm một điểm" : "kéo trên biểu đồ (chạm giữ rồi kéo trên điện thoại)"}</>
                : countEditing && countPlacing != null ? <>Bấm lên biểu đồ để đặt điểm sóng</>
                : selected ? <>{selected.locked ? "Đã khoá — mở khoá ở Đối tượng để sửa" : `Kéo điểm neo để sửa · kéo thân để dời${isMobile ? "" : `${taDrawV2 ? " · phím mũi tên để nhích" : ""} · Delete để xoá`}${selected.toolType === "shape" && TEXT_KINDS.has(selected.kind) ? " · bấm đúp để sửa chữ" : ""}`}</> : null}
              {activeTool && <button type="button" className="underline" onClick={() => { controllerRef.current?.drawing.cancelDraw(); setActiveTool(null); }}>Huỷ (Esc)</button>}
              {selected && !activeTool && !activeShape && <button type="button" className="underline" onClick={() => setSelectedId(null)}>Bỏ chọn</button>}
            </div>
          )}
          <div
            ref={chartContainerRef}
            tabIndex={0}
            role="application"
            aria-label={`Biểu đồ ${ticker} — bàn phím: ← → dịch nến (Shift ×4), + − zoom, Home/End về đầu/cuối; Ctrl+K bảng lệnh`}
            title="Bấm vào biểu đồ rồi dùng ← → (Shift: nhanh), + −, Home, End"
            onKeyDown={onKeyDown}
            onPointerDownCapture={onSelectPointerDown}
            onPointerDown={(e) => { paDownRef.current = { x: e.clientX, y: e.clientY }; onPointerDown(e); }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onPointerLeave={v2.leave}
            onClick={(e) => {
              if (activeTool || activeShape || v2.tool || v2TookRef.current || !(classic || (dockShown && dockTab === "priceaction"))) return;
              const down = paDownRef.current;
              if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return; // vừa kéo biểu đồ: không coi là chọn nến
              const point = toDomain(e as unknown as React.PointerEvent);
              if (point) setPaFocus({date:point.date, key:ticker + "|" + timeframe});
            }}
            onDoubleClick={(e) => {
              if (activeShape && SHAPE_SPEC[activeShape].mode === "multi") { finishShape(); return; }
              // TA-T8: bấm đúp vào chữ / dấu mũi tên -> sửa chữ ngay tại chỗ.
              if (activeShape || activeTool) return;
              const tv = tvManagerRef.current, el = chartContainerRef.current;
              if (!tv || !el) return;
              const r = el.getBoundingClientRect();
              const hit = hitTest(primitives, { x: e.clientX - r.left, y: e.clientY - r.top }, (q) => tv.domainToPixel(q.date, q.price, q.f), { tol: 7, height: tv.pricePaneSize().height });
              if (hit && editShapeText(hit.id)) e.preventDefault();
            }}
            onContextMenu={(e) => { e.preventDefault(); if (taDrawV2 && v2.engine.busy) return; if (v2.tool) { v2.clear(); return; } setCtxMenu({ x: e.clientX, y: e.clientY, point: toDomain(e as unknown as React.PointerEvent) }); }}
            style={{
              height: "100%",
              cursor: taDrawV2 ? v2.cursor : activeTool || activeShape ? "crosshair" : "default", touchAction: activeTool || dragShape || dragRef.current || (elliottMine2 && countEditing) || v2.tool || (taDrawV2 && selectedId) ? "none" : "auto",
            }}
            className="ws-canvas rounded-xl overflow-hidden relative w-full focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
          />
          {inspectorMode === "drawer" && inspector("drawer")}
        </div>
        {multiTf.on && (
          <Suspense fallback={null}>
            <MultiTfGrid mtf={multiTf} place={wsWidth - (inspectorMode === "docked" ? inspW : 0) >= 1000 ? "side" : "below"} ticker={ticker} main={{ tv: tvApi, tf: timeframe, bars: displayBars }}
              daily={bars} minutes={intraday} hours={hours} liveBar={liveBar} formingOf={formingOf} fourHour={ta4h === true} minIntraday={minIntraday}
              layers={layerState} prefs={chartPrefs} primitives={companionPrims} maLines={companionMa} plotStyles={plotStyles} magnet={ws.magnet} onMainTf={handleTimeframeChange} />
          </Suspense>
        )}
        {inspectorMode === "docked" && inspector("docked")}
        {inspectorMode === "rail" && (
          <nav className="ws-insp-rail" aria-label="Bảng chi tiết (thu gọn)" data-testid="inspector-rail">
            <button type="button" className="ws-btn" onClick={() => setWs({ inspectorOpen: true })} title="Mở bảng chi tiết" aria-label="Mở bảng chi tiết" data-testid="rail-open"><PanelRightOpen className="w-3.5 h-3.5" /></button>
            {([["overview", "Tổng quan", LayoutDashboard], ["objects", `Đối tượng (${primitives.length})`, Shapes], ["notes", "Smart Note", NotebookPen]] as const).map(([id, label, Icon]) => (
              <button key={id} type="button" className="ws-btn" onClick={() => setWs({ inspectorTab: id, inspectorOpen: true })} title={label} aria-label={label} data-rail-tab={id}><Icon className="w-3.5 h-3.5" /></button>
            ))}
          </nav>
        )}
      </div>
      {/* TA-T3: thanh dưới chart như TradingView — khoảng nhìn (trái) · thang giá % / log / 100 / Đảo (phải) · ghi công TradingView (TA-T1). */}
      {season.on && <Suspense fallback={null}><SeasonPanel s={season} ticker={ticker} tv={tvApi} compact={isMobile} onClose={() => toggleLayer("season")} /></Suspense>}
      {taTimeEvents === true && layerState?.timeEvents && <Suspense fallback={null}><TimeEventsPanel ticker={ticker} exchange={paLayer.venue ?? null} isIndex={TA_INDICES.some((x) => x.symbol === ticker)} daily={bars} chartBars={currentBars}
        timeframe={timeframe} now={nowTick} tv={tvApi} compact={isMobile} onRoom={setTimeRoom} onClose={() => toggleLayer("timeEvents")}
        context={taTimeContext === true} zone={taTimeZone === true} season={taTimeSeason === true} shares={dilutionV2 === true} plan={taTimePlan === true} onChart={taTimeOnchart === true} stage={stageEl} layoutKey={legendKey} drawing={activeTool !== null || activeShape !== null || v2.tool !== null} bench={benchmarkBars} adjusted={dataContext?.priceBasis === "ADJUSTED_CUMULATIVE"}
        refine={taTimeRefine === true} sources={taTimeSources === true} basis={dataContext?.priceBasis ?? null} refPrice={liveQuote?.symbol === ticker ? liveQuote.refPrice ?? (liveQuote.ceiling && liveQuote.floor ? (liveQuote.ceiling + liveQuote.floor) / 2 : null) : null} /></Suspense>}
      <div className="ws-footbar" data-testid="ws-footbar">
        {!isMobile && <div className="ws-group" role="group" aria-label="Khoảng nhìn">
          {rangesFor(timeframe).map((r) => (
            <button key={r.id} type="button" className="ws-btn ws-btn-sm" aria-pressed={rangeId === r.id} data-range={r.id} onClick={() => setRange(r.id)} title={`Xem ${RANGE_TITLE[r.id]}`}>{r.label}</button>
          ))}
        </div>}
        {!isMobile && <div className="ws-group" role="group" aria-label="Điều hướng">
            <button type="button" className="ws-btn" onClick={() => tvManagerRef.current?.zoom(1.25)} aria-label="Thu nhỏ (−)" title="Thu nhỏ (−)"><ZoomOut className="w-3.5 h-3.5" /></button>
            <button type="button" className="ws-btn" onClick={() => tvManagerRef.current?.zoom(0.8)} aria-label="Phóng to (+)" title="Phóng to (+)"><ZoomIn className="w-3.5 h-3.5" /></button>
            <button type="button" className="ws-btn" onClick={() => { setRangeId("all"); tvManagerRef.current?.fit(); }} data-testid="fit-btn" aria-label="Vừa khung" title="Vừa khung toàn bộ dữ liệu"><Expand className="w-3.5 h-3.5" /></button>
            <button type="button" className="ws-btn" onClick={() => tvManagerRef.current?.goToEnd()} aria-label="Về nến mới nhất (End)" title="Về nến mới nhất (End)" data-testid="latest-btn"><ChevronsRight className="w-3.5 h-3.5" /></button>
        </div>}
        <span className="ml-auto" />
        <div className="ws-group" role="group" aria-label="Thang giá">
          <button type="button" className="ws-btn ws-btn-sm" aria-pressed={chartPrefs.scale === "percent"} data-testid="scale-percent" onClick={() => toggleScale("percent")} title="Thang phần trăm (so với nến đầu khung nhìn)">%</button>
          <button type="button" className="ws-btn ws-btn-sm" aria-pressed={chartPrefs.scale === "log"} data-testid="scale-log" onClick={() => toggleScale("log")} title="Thang logarit — nên dùng khi xem nhiều năm">log</button>
          <button type="button" className="ws-btn ws-btn-sm" aria-pressed={chartPrefs.scale === "indexed"} data-testid="scale-indexed" onClick={() => toggleScale("indexed")} title="Chỉ số hoá về 100 tại nến đầu khung nhìn">100</button>
          <button type="button" className="ws-btn ws-btn-sm" aria-pressed={chartPrefs.inverted} data-testid="scale-invert" onClick={() => setChartPrefs({ inverted: !chartPrefs.inverted })} title="Đảo ngược thang giá">Đảo</button>
        </div>
        {/* T-257: ghi chú khung 4 giờ nằm thành một dòng dưới chart, không đè chú giải OHLC trên điện thoại. */}
        <div className="ws-under-note">
          {/* T-256: xin khung 4 giờ mà tải lỗi thì chart còn ở khung cũ -> phải nói bằng chữ (điện thoại không rê được vào dấu ⚠). */}
          {pendingTf === "4H" && hours.error && (
            <span className="px-2 py-0.5 rounded-lg text-[11px] text-amber-300" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }} role="alert" data-testid="hours-error">Chưa tải được khung 4 giờ, đang giữ khung cũ</span>
          )}
          {timeframe === "4H" && hours.note && (
            <span className="px-2 py-0.5 rounded-lg text-[11px]" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)", color: "var(--q-text-2)" }} role="status" data-testid="hours-note">4 giờ: {hours.note}</span>
          )}
        </div>
        <p className="ws-attribution" data-testid="tv-attribution">
          Biểu đồ: <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView Lightweight Charts™</a>
        </p>
      </div>

      {/* 4. Di động: thanh hành động dưới chart -> bảng trượt */}
      {isMobile && (
        <nav className="ws-mobile-bar" aria-label="Thao tác biểu đồ" data-testid="ws-mobile-bar">
          <button type="button" className="ws-btn" onClick={() => setSheet("draw")} data-testid="mobile-draw"><PencilLine className="w-4 h-4" />Vẽ</button>
          <button type="button" className="ws-btn" onClick={() => setSheet("layers")} data-testid="mobile-layers"><Layers3 className="w-4 h-4" />Lớp</button>
          <button type="button" className="ws-btn" onClick={() => dockRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" })} data-testid="mobile-analysis"><LayoutGrid className="w-4 h-4" />Phân tích</button>
          <button type="button" className="ws-btn" onClick={() => setSheet("objects")} data-testid="mobile-objects"><Shapes className="w-4 h-4" />Đối tượng</button>
          <button type="button" className="ws-btn" onClick={() => setSheet("more")} data-testid="mobile-more"><MoreHorizontal className="w-4 h-4" />Thêm</button>
        </nav>
      )}

      {/* 5. Dock: bảng phân tích sâu (tab) — "Bố cục cổ điển": xếp dọc như cũ */}
      <section ref={dockRef} className="ws-dock" data-testid="ws-dock" aria-label="Bảng phân tích">
        {!classic && (
          <>
            {!isMobile && ws.dockOpen && (
              <div className="ws-dock-resize" role="separator" aria-orientation="horizontal" aria-label="Kéo để đổi chiều cao bảng phân tích" tabIndex={0} aria-valuenow={ws.dockHeight} aria-valuemin={160} aria-valuemax={1200}
                onKeyDown={(e) => { if (e.key === "ArrowUp") setWs({ dockHeight: ws.dockHeight + 40 }); if (e.key === "ArrowDown") setWs({ dockHeight: ws.dockHeight - 40 }); }}
                onPointerDown={(e) => {
                  const y0 = e.clientY, h0 = ws.dockHeight, el = e.currentTarget;
                  try { el.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
                  const move = (ev: PointerEvent) => setWs({ dockHeight: h0 + (y0 - ev.clientY) });
                  const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); };
                  el.addEventListener("pointermove", move); el.addEventListener("pointerup", up);
                }} />
            )}
            <div className="ws-tabs" role="tablist" aria-label="Bảng phân tích">
              {dockTabs.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={dockShown && dockTab === t.id} aria-controls={`dock-${t.id}`} data-dock-tab={t.id} className="ws-tab"
                  onClick={() => {
                    if (isMobile) { const same = mobileDockOpen && dockTab === t.id; setMobileDockOpen(!same); setWs({ dockTab: t.id }); return; }
                    setWs(ws.dockOpen && dockTab === t.id ? { dockOpen: false } : { dockTab: t.id, dockOpen: true });
                  }}>
                  {t.label}{t.id === "structure" && structureOn ? " ●" : t.id === "basemap" && bm.on ? " ●" : t.id === "elliott" && layerState?.elliottPro ? " ●" : ""}
                </button>
              ))}
              {!isMobile && <button type="button" className="ws-icon-btn ml-auto" aria-label={ws.dockOpen ? "Thu gọn bảng phân tích" : "Mở bảng phân tích"} onClick={() => setWs({ dockOpen: !ws.dockOpen })} data-testid="dock-collapse">
                <ChevronDown className={`w-3.5 h-3.5 transition ${ws.dockOpen ? "" : "rotate-180"}`} /></button>}
            </div>
          </>
        )}
        <div className="ws-dock-body" style={classic ? undefined : isMobile ? (mobileDockOpen ? { maxHeight: "78dvh" } : { padding: 0 }) : { height: ws.dockOpen ? ws.dockHeight : 0, padding: ws.dockOpen ? undefined : 0 }}>
          {(classic ? CLASSIC_ORDER : dockTabs.map((t) => t.id)).map((id) => (
            <div key={id} id={`dock-${id}`} role={classic ? undefined : "tabpanel"} data-dock-panel={id} hidden={!classic && (!dockShown || dockTab !== id)} className={classic ? "mb-3" : ""}>
              <PanelBoundary label={dockTabs.find((t) => t.id === id)?.label ?? id} resetKey={`${ticker}|${timeframe}`} testid={`panel-error-${id}`}>{dockPanels[id]}</PanelBoundary>
            </div>
          ))}
        </div>
      </section>

      {/* Hộp thoại: bảng lệnh · phím tắt · bảng trượt di động */}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <Modal open={sheet === "draw"} onClose={() => setSheet(null)} title="Vẽ" sheet testid="sheet-draw">
        <div className="grid grid-cols-2 gap-1">{toolButtons(true)}{taDrawV2 && smartButton(true)}</div>
        <div className="grid grid-cols-2 gap-1 mt-2" role="group" aria-label="Hình vẽ khác">{shapeKinds.map((k) => shapeButton(k, true))}</div>
        <div className="flex gap-1 mt-2">{editButtons}{taDrawV2 && <button type="button" className="ws-btn" aria-pressed={magnetOn} onClick={onMagnet} data-testid="sheet-snap"><Magnet className="w-3.5 h-3.5" />Bám giá: {SNAP_LABEL[v2.snap]}</button>}</div>
      </Modal>
      {layerState && <IndicatorPicker volSmart={taVolumeSmart === true} baseMap={baseMapEnabled} drawV2={taDrawV2} season={taSeason === true} timeEvents={taTimeEvents === true} open={pickerOpen} onClose={() => { setPickerOpen(false); setPickerStudy(null); }} state={layerState} onToggle={toggleLayer} settings={settingsProps} focus={pickerFocus}
        plotStyle={taIndicatorStyle ? { styles: ws.plotStyles, onChange: (next) => setWs({ plotStyles: next }), labels: { maSet: maLabel } } : undefined}
        studies={taMultiStudy ? { list: ws.studies, onChange: setStudies } : undefined}
        studiesV2={taMultiStudy && taStudiesV2 ? { focus: pickerStudy } : undefined} />}
      <Modal open={sheet === "layers"} onClose={() => setSheet(null)} title="Lớp & pane" sheet testid="sheet-layers">
        {/* TA-T5: lối vào hộp Chỉ báo trên điện thoại */}
        <button type="button" className="ws-btn mb-2" onClick={() => { setSheet(null); setPickerFocus(null); setPickerOpen(true); }} data-testid="indicators-btn"><Activity className="w-3.5 h-3.5" />Hộp Chỉ báo (tìm, tham số)</button>
        {layerState && <LayerMenu volSmart={taVolumeSmart === true} state={layerState} onToggle={toggleLayer} baseMap={baseMapEnabled} drawV2={taDrawV2} season={taSeason === true} timeEvents={taTimeEvents === true} dense settings={settingsProps} />}
        {baseMapSettingsBtn}
        <div className="flex flex-wrap gap-1 mt-2">{confluenceBtn}{structureBtn}</div>
      </Modal>
      <Modal open={sheet === "objects"} onClose={() => setSheet(null)} title="Đối tượng" sheet testid="sheet-objects">{objectList}</Modal>
      <Modal open={sheet === "more"} onClose={() => setSheet(null)} title="Thêm" sheet testid="sheet-more">
        <div className="space-y-2">
          {/* T-236 PR F (N2): Bản tin lên ĐẦU tờ "Thêm" (trước đây nằm dưới ~15 nút công cụ, y≈308). */}
          <InspectorBrief {...briefProps} mobile onOpen={(t) => { setSheet(null); openDock(t); }} onOpenCard={(id) => { setSheet(null); openCard(id); }} />
          <div className="flex flex-wrap gap-1">
            <button type="button" className="ws-btn" aria-pressed={magnetOn} onClick={onMagnet}><Magnet className="w-3.5 h-3.5" />Bám nến</button>
            <button type="button" className="ws-btn" onClick={() => { tvManagerRef.current?.fit(); setSheet(null); }}><Expand className="w-3.5 h-3.5" />Vừa khung</button>
            <button type="button" className="ws-btn" onClick={() => { tvManagerRef.current?.goToEnd(); setSheet(null); }}><ChevronsRight className="w-3.5 h-3.5" />Mới nhất</button>
            <button type="button" className="ws-btn" onClick={exportPng} data-testid="png-btn"><Camera className="w-3.5 h-3.5" />Ảnh PNG</button>
            <button type="button" className="ws-btn" onClick={() => { setSheet(null); setPaletteOpen(true); }}><CommandIcon className="w-3.5 h-3.5" />Bảng lệnh</button>
          </div>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Khoảng nhìn">{rangesFor(timeframe).map((r) => <button key={r.id} type="button" className="ws-btn" aria-pressed={rangeId === r.id} data-range={r.id} title={`Xem ${RANGE_TITLE[r.id]}`} onClick={() => { setRange(r.id); setSheet(null); }}>{r.label}</button>)}</div>
          <div className="flex flex-wrap gap-1">{PRESETS.map((p) => <button key={p.id} type="button" className="ws-btn" aria-pressed={ws.preset === p.id} data-preset={p.id} onClick={() => { applyPreset(p.id); setSheet(null); }}>{p.label}</button>)}</div>
          <div className="flex flex-wrap gap-1">
            <button type="button" className="ws-btn" onClick={() => { saveMine(); }}>Lưu làm bố cục của tôi</button>
            <button type="button" className="ws-btn" onClick={() => { resetLayout(); setSheet(null); }}>Khôi phục mặc định</button>
            <button type="button" className="ws-btn" aria-pressed={classic} onClick={() => setWs({ layout: classic ? "workspace" : "classic" })} data-testid="layout-classic">Bố cục cổ điển</button>
            <button type="button" className="ws-btn" onClick={() => { setSheet(null); toggleFullscreen(); }}><Maximize2 className="w-3.5 h-3.5" />Toàn màn hình</button>
          </div>
          <SmartNotePanel inline ticker={ticker}>{patternNotes}{sheet === "more" && pringInsight}{smartNoteWyPro}</SmartNotePanel>
        </div>
      </Modal>
      {/* A6: trình đọc màn hình — bối cảnh chart, trạng thái dữ liệu, công cụ đang chọn, bảng đang mở (đọc khi thay đổi). */}
      <p className="sr-only" aria-live="polite" data-testid="sr-status">{srStatus}</p>
      {toasts.node}
    </section>
  );
}

const fmtNum = (v: number, d = 2) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/^-/, "−");
const fmtBig = (v: number) => { const a = Math.abs(v); const s = a >= 1e9 ? `${fmtNum(a / 1e9, 2)} tỷ` : a >= 1e6 ? `${fmtNum(a / 1e6, 2)} tr` : a >= 1e3 ? `${fmtNum(a / 1e3, 1)} k` : fmtNum(a, 0); return `${v < 0 ? "−" : v > 0 ? "+" : ""}${s}`; };

/** Đóng mọi Popover API đang mở (menu Lớp, preset…) — trình duyệt chưa hỗ trợ thì bỏ qua. */
function closeOpenPopovers() {
  try { document.querySelectorAll<HTMLElement>("[popover]").forEach((el) => { if (el.matches(":popover-open")) el.hidePopover(); }); } catch { /* không hỗ trợ :popover-open */ }
}

/** T-143: hằng rỗng ổn định (cờ tắt) — không tạo đối tượng mới mỗi lần render. */
const NO_STYLES: PlotStyles = Object.freeze({}) as PlotStyles;
const NO_STUDIES: Study[] = Object.freeze([]) as unknown as Study[];

/** TA-T2 (Q2): màu Ichimoku mặc định TradingView (Conversion / Base / Lagging). */
export const ICHI_COLORS = { tenkan: TV_STYLE.ichimoku.tenkan, kijun: TV_STYLE.ichimoku.kijun, chikou: TV_STYLE.ichimoku.chikou } as const;

/** Giá trị EMA / MA / Ichimoku tại nến thứ i (chú giải theo crosshair). Mây tại nến i = Senkou tính tại i − 26. */
export function priceExtrasReader(ma: Record<(typeof MA_SET)[number]["id"], (number | null)[]> | null, ichi: ReturnType<typeof ichimoku> | null, bb: BollingerResult | null = null, st: SuperTrendResult | null = null, digits: 0 | 2 = 2, psar: { sar: (number | null)[]; up: boolean[] } | null = null, maLabel: Record<string, string> = {}, styles: PlotStyles | null = null) {
  // T-143: màu chú giải = màu đường thực tế (ghi đè kiểu dáng của người dùng, nếu có).
  const col = (key: string, def: string) => plotColor(styles, key, def);
  // TA-T1: cùng kiểu số với trục giá (2 chữ số thập phân, kiểu Việt); `group` = lớp của dòng chú giải (mỗi chỉ báo một dòng, có nút ✕).
  const f = (v: number | null | undefined) => (v == null ? "—" : viPrice(v, digits));
  return (i: number): { label: string; color: string; value: string; group: LayerKey }[] => {
    const out: { label: string; color: string; value: string; group: LayerKey }[] = [];
    if (ma) for (const m of MA_SET) out.push({ label: maLabel[m.id] ?? m.label, color: col(`maSet.${m.id}`, TV_STYLE.ma[m.id] ?? m.color), value: f(ma[m.id][i]), group: "maSet" });
    if (ichi) {
      const j = i - ichi.shift;
      out.push({ label: "Tenkan", color: col("ichimoku.tenkan", ICHI_COLORS.tenkan), value: f(ichi.tenkan[i]), group: "ichimoku" }, { label: "Kijun", color: col("ichimoku.kijun", ICHI_COLORS.kijun), value: f(ichi.kijun[i]), group: "ichimoku" },
        { label: "Mây A/B", color: "#94a3b8", value: j >= 0 ? `${f(ichi.spanA[j])} / ${f(ichi.spanB[j])}` : "—", group: "ichimoku" });
    }
    if (bb) out.push({ label: "BB", color: col("bollinger.mid", TV_STYLE.bb.mid), value: `${f(bb.upper[i])} / ${f(bb.mid[i])} / ${f(bb.lower[i])}`, group: "bollinger" });
    if (psar) out.push({ label: psar.up[i] ? "SAR ▲" : "SAR ▼", color: col("psar.dots", TV_STYLE.psar), value: f(psar.sar[i]), group: "psar" });
    if (st) out.push({ label: st.dir[i] === -1 ? "SuperTrend ▼" : "SuperTrend ▲", color: st.dir[i] === -1 ? TV_STYLE.st.down : TV_STYLE.st.up, value: f(st.line[i]), group: "supertrend" });
    return out;
  };
}

/** R5: AVWAP neo tại ngày người dùng chọn (nến đầu tiên có ngày ≥ ngày neo); ngoài dữ liệu -> null (dùng tự động). */
export function manualAvwap(bars: OhlcvBar[], anchor: string | null) {
  if (!anchor) return null;
  const i = anchorIndexOf(bars, anchor);
  return i < 0 ? null : { anchorDate: bars[i].date, points: anchoredVwap(bars, i), manual: true };
}

/** Bộ 4 đường trung bình theo chu kỳ / kiểu đã chọn, trên một chuỗi nến bất kỳ. */
type MaValues = Record<(typeof MA_SET)[number]["id"], (number | null)[]>;
function maSetValues(bars: OhlcvBar[], ma: IndicatorSettings["ma"]): MaValues {
  const c = bars.map((b) => b.close);
  return Object.fromEntries(MA_SET.map((m, j) => { const k = (j + 1) as 1 | 2 | 3 | 4; const t = ma[`t${k}`]; return [m.id, (t === "ema" ? ema : t === "wma" ? wma : sma)(c, ma[`p${k}`])]; })) as MaValues;
}
const maSetLines = (v: MaValues) => MA_SET.map((m) => ({ id: m.id, color: TV_STYLE.ma[m.id] ?? m.color, width: m.id === "ma200" ? 2 as const : 1 as const, values: v[m.id] }));

/** R4: đọc giá trị từng pane tại nến thứ `i` (crosshair) — cùng chuỗi đã vẽ, không tính lại. */
export function paneValueReader(src: {
  bars: OhlcvBar[]; rsi: { series: (number | null)[] }; macd: { macdLine: (number | null)[]; signalLine: (number | null)[]; histogram: (number | null)[] };
  adx: { series: (number | null)[]; plusDI: (number | null)[]; minusDI: (number | null)[] };
  flow: { date: string; delta: number; cvd: number; source: string }[] | null; foreign: { date: string; net: number; cum: number }[] | null;
  /** TA-T4: giá trị các pane chỉ báo mới (null = lớp tắt). */
  extra?: { stoch: { k: (number | null)[]; d: (number | null)[] } | null; stochRsi: { k: (number | null)[]; d: (number | null)[] } | null; atr: (number | null)[] | null; obv: number[] | null; mfi: (number | null)[] | null;
    /** Pha B (tuỳ chọn — nơi gọi cũ không truyền vẫn đúng). */
    cci?: (number | null)[] | null; willr?: (number | null)[] | null };
}): (kind: string, i: number) => string | null {
  const flowAt = new Map((src.flow ?? []).map((f) => [f.date, f]));
  const forAt = new Map((src.foreign ?? []).map((f) => [f.date, f]));
  const n = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : fmtNum(v, d));
  return (kind, i) => {
    const b = src.bars[i];
    if (!b) return null;
    switch (kind) {
      case "volume": return fmtBig(b.volume).replace(/^\+/, "");
      case "rsi": return n(src.rsi.series[i], 1);
      case "macd": return src.macd.macdLine[i] == null ? "chưa đủ dữ liệu" : `MACD ${n(src.macd.macdLine[i])} · Signal ${n(src.macd.signalLine[i])} · Hist ${n(src.macd.histogram[i])}`;
      case "adx": return src.adx.series[i] == null ? "chưa đủ dữ liệu" : `ADX ${n(src.adx.series[i], 1)} · +DI ${n(src.adx.plusDI[i], 1)} · −DI ${n(src.adx.minusDI[i], 1)}`;
      case "flow": { const f = flowAt.get(b.date); return f ? `Δ ${fmtBig(f.delta)} · CVD ${fmtBig(f.cvd)} · ${f.source === "TICK" ? "tick" : "BVC"}` : null; }
      case "foreign": { const f = forAt.get(b.date); return f ? `ròng ${fmtBig(f.net)} · luỹ kế ${fmtBig(f.cum)}` : "không có dữ liệu ngày này"; }
      case "stoch": case "stochRsi": { const x = src.extra?.[kind]; return !x || x.k[i] == null ? "chưa đủ dữ liệu" : `%K ${n(x.k[i], 1)} · %D ${n(x.d[i], 1)}`; }
      case "atr": { const v = src.extra?.atr?.[i]; return v == null ? "chưa đủ dữ liệu" : n(v); }
      case "obv": { const v = src.extra?.obv?.[i]; return v == null ? null : fmtBig(v); }
      case "mfi": { const v = src.extra?.mfi?.[i]; return v == null ? "chưa đủ dữ liệu" : n(v, 1); }
      case "cci": case "willr": { const v = src.extra?.[kind]?.[i]; return v == null ? "chưa đủ dữ liệu" : n(v, 1); }
      default: return null;
    }
  };
}

/** R3: ghi chú nguồn cho từng pane — Order Flow luôn ghi rõ là ƯỚC LƯỢNG và tỷ lệ nến tick thật / BVC. */
// T-330: chú thích ⓘ của pane KL khi bật khối lượng thông minh.
const VOL_SMART_NOTE = "Khối lượng thông minh · mô tả, chưa kiểm định. Cột xanh / đỏ: nến tăng / giảm · đường xanh nhạt: mức thường (trung vị 60 nến) · phần đậm: vượt mức thường (đậm cả cột: cực lớn) · khung rỗng trên cột: thoả thuận · chấm trắng: phiên khoá trần / sàn · vạch mảnh: mức kỳ vọng theo cả thị trường · khung liền: khối lượng lớn mà giá đứng · khung đứt: giá đi mà khối lượng nhẹ · khung chấm: mức tương đương lần đầu tại đỉnh / đáy cũ.";

export function paneNotesFor(
  orderFlow: { coverage: { tickBars: number; bvcBars: number; tickPct: number } } | null,
  coverage: { requestedSessions: number; tickSessions: number } | null, nBars: number, basis: string | null,
): Partial<Record<"rsi" | "flow" | "foreign" | "volume", string>> {
  const out: Partial<Record<"rsi" | "flow" | "foreign" | "volume", string>> = {};
  if (orderFlow) {
    const c = orderFlow.coverage;
    out.flow = `ƯỚC LƯỢNG · tick thật ${c.tickBars}/${c.tickBars + c.bvcBars} nến (cột đậm) · BVC ${c.bvcBars} nến (cột nhạt)${coverage ? ` · ${coverage.tickSessions}/${coverage.requestedSessions} phiên có tick` : ""}`;
  }
  out.rsi = `${nBars} nến${basis ? ` · ${basis}` : ""}`;
  out.foreign = "dữ liệu sàn theo ngày";
  return out;
}

/**
 * R2 point-in-time: CVD divergence chỉ được BIẾT khi đỉnh/đáy thứ hai được xác nhận (sau R nến) -> marker chính "Div" tại nến
 * xác nhận; nến đỉnh/đáy gốc chỉ có chấm mờ không chữ.
 */
export function divergenceMarkers(divs: { date: string; dir: "bullish" | "bearish"; confirmedIndex: number }[], bars: OhlcvBar[]): ChartMarkerInput[] {
  const out: ChartMarkerInput[] = [];
  for (const d of divs) {
    const pos = d.dir === "bullish" ? "belowBar" as const : "aboveBar" as const;
    const at = bars[d.confirmedIndex]?.date ?? d.date;
    if (at !== d.date) out.push({ time: d.date, position: pos, color: "rgba(251,191,36,0.35)", shape: "circle", text: "" });
    out.push({ time: at, position: pos, color: GQ_COLORS.amber, shape: d.dir === "bullish" ? "arrowUp" : "arrowDown", text: at !== d.date ? `Div · sau ${barsGap(bars, d.date, at)} nến` : "Div" });
  }
  return out;
}
const barsGap = (bars: OhlcvBar[], a: string, b: string) => Math.max(0, bars.findIndex((x) => x.date === b) - bars.findIndex((x) => x.date === a));

/** Lý do không vẽ được Khối ngoại; null = có dữ liệu để vẽ (hoặc đang tải). */
export function foreignUnavailable(ticker: string, timeframe: Timeframe, loaded: boolean, days: number): string | null {
  if (TA_INDICES.some((x) => x.symbol === ticker)) return "chỉ số không có giao dịch khối ngoại theo mã — chọn một cổ phiếu";
  if (isIntradayTf(timeframe)) return "dữ liệu sàn theo ngày — chỉ hiển thị ở khung D / W / M";
  if (loaded && days === 0) return `chưa có dữ liệu khối ngoại cho ${ticker}`;
  return null;
}

/** Khối ngoại theo ngày -> theo nến khung hiện tại (D: cùng ngày; W/M: cộng các ngày thuộc kỳ của nến) + luỹ kế. */
export function foreignByBar(bars: OhlcvBar[], days: ForeignDay[]): { date: string; net: number; cum: number }[] {
  const out: { date: string; net: number; cum: number }[] = [];
  let j = 0;
  let cum = 0;
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 0; i < bars.length; i++) {
    const end = i + 1 < bars.length ? bars[i + 1].date : "9999-12-31";
    let net = 0;
    let has = false;
    while (j < sorted.length && sorted[j].date < bars[i].date) j++;
    while (j < sorted.length && sorted[j].date < end) { net += sorted[j].netVal; has = true; j++; }
    if (!has) continue;
    cum += net;
    out.push({ date: bars[i].date, net, cum });
  }
  return out;
}
