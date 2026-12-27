// Lớp "Nền giá" trên chart (cờ mtfBaseMap, T-238): MỘT hook gom trạng thái (lớp con, tham số, nguồn giai đoạn), phép tính và giao diện, để
// TVChartPanel chỉ thêm vài dòng. Lớp riêng, bật cùng Cấu trúc MTF được; lúc đó nhãn ghi rõ lớp nào (chart/baseMapBeside.ts).
// Lớp tắt hoặc cờ tắt -> không tính, không tải, biểu đồ y như main.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useBaseMap } from "../../../../hooks/useBaseMap";
import { weeklyBars } from "../../../../lib/quant-core/base-map/weekly";
import { DEFAULT_BM_PARAMS, bmConfigFrom } from "../../../../lib/quant-core/base-map/params";
import { BM_PREFS_KEY, firstListing, limitBeforeOf, limitPctOf, readPrefs, toSaved, weekEnded, type BmPrefs } from "./baseMapPrefs";
import { useCorpEventsTicker } from "../../../../hooks/useCorpEvents";
import { useKqkdTicker } from "../../../../hooks/useKqkd";
import { makeVnTradingCalendar } from "../../../../lib/cotuc/vn-trading-calendar";
import { earningsFromKqkd } from "../../../../lib/kqkd-base-map/earningsFromKqkd";
import { analyze3 } from "../../../../lib/quant-core/mtf3/frame";
import type { Stage4 } from "../../../../lib/quant-core/mtf3/structure";
import { BASE_MAP_RIGHT_PX, BASE_MAP_RIGHT_PX_COMPACT, DEFAULT_BM_LAYERS, baseMapOverlayLines, baseMapLevelPrices, baseMapPriceLevels, baseMapSceneItems, digitsOf, isRoomy, type BesideMark } from "../../../../lib/ta-command-center/chart/baseMapScene";
import type { SceneItem } from "../../../../lib/ta-command-center/chart/scene";
import type { PriceLevel } from "../../../../lib/ta-command-center/chart/structure3Scene";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import { isIntradayTf, type Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import type { BmAlerts } from "./bmAlerts";
import type { VenueMove } from "../../../../lib/price-action/venueMove";
import PanelBoundary from "../workspace/PanelBoundary";
import { normalizeVenue } from "../../../../lib/price-action/market";
import { useBaseSteps } from "./useBaseSteps";
import BaseMapCover, { type CoverRect } from "./BaseMapCover";
import "./baseMap.css";

/** Hôm nay theo giờ Việt Nam (YYYY-MM-DD). */
const vnToday = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const BaseMapPanel = lazy(() => import("./BaseMapPanel"));
const BaseMapEarnings = lazy(() => import("./BaseMapEarnings"));

/** Lịch theo quy tắc có sẵn, không gọi Gateway: cờ tắt phải là 0 yêu cầu mới. */
const CALENDAR = makeVnTradingCalendar(null);
const NOT_DRAWN: { prices: readonly number[]; stage: boolean } = { prices: [], stage: false }, NO_ITEMS: SceneItem[] = [], NO_DATES: readonly string[] = [], NO_LEVELS: (PriceLevel & { lineVisible?: boolean })[] = [];

export interface BmPrefsState { prefs: BmPrefs; save: (patch: Partial<BmPrefs>) => void }
/** Lựa chọn của người dùng, nhớ trên máy. Chỉ ghi khi người dùng đổi lựa chọn: cờ tắt thì không để lại khoá nào. */
export function useBmPrefs(): BmPrefsState {
  const [prefs, setPrefs] = useState<BmPrefs>(readPrefs), latest = useRef(prefs);
  const save = useCallback((patch: Partial<BmPrefs>) => {
    latest.current = { ...latest.current, ...patch };
    try { window.localStorage.setItem(BM_PREFS_KEY, JSON.stringify(toSaved(latest.current))); } catch { /* bộ nhớ bị chặn: chỉ mất phần nhớ */ }
    setPrefs(latest.current);
  }, []);
  return { prefs, save };
}

export interface BaseMapLayerArgs {
  /** Cờ bật và lớp đang bật. */ on: boolean; state: BmPrefsState;
  tv: TVChartManager | null; ticker: string; isIndex: boolean; exchange: string | null; /** Mã vừa chuyển sàn: phiên cũ theo biên độ sàn cũ. */ moved?: VenueMove | null; timeframe: Timeframe;
  dailyBars: OhlcvBar[]; chartBars: OhlcvBar[]; priceBasis: string | null;
  /** Nến ngày cuối còn đang hình thành. */ dailyForming: boolean;
  /** Phát lại (chỉ số nến ngày); null = hiện tại. */ replayIndex: number | null;
  /** Lớp Cấu trúc MTF cũng đang vẽ: null = không; marks = các mức MTF đang hiện (tham chiếu ổn định). */ beside: { marks: readonly BesideMark[] } | null;
  compact: boolean; onJumpDate?: (date: string) => void;
  /** Cảnh báo theo giá đóng cửa (máy chủ kiểm sau phiên); bỏ trống = không có nút. */ alerts?: BmAlerts;
  /** Thang 4 bước và "Của bạn" (cờ mtfBaseSteps, T-258). Tham chiếu của `actions` phải ổn định. */ steps?: { on: boolean; /** Bố cục mới (cờ mtfBaseBoard, T-262). */ board?: boolean; /** Hạn sống và sổ đời nền (cờ mtfBaseLife, T-269). */ life?: boolean; /** Cuộc đua hai mốc và đồng hồ T+2 (cờ mtfBaseExit, T-270). */ exit?: boolean; actions: readonly string[]; onPickTicker?: (ticker: string) => void };
  /** Trục giá đang là log; `setLog` chuyển sang log. */ logScale?: boolean; setLog?: () => void;
}
export interface BaseMapLayer { on: boolean; items: SceneItem[]; levels: (PriceLevel & { lineVisible?: boolean })[]; /** Chỗ trống bên phải nến cuối (nến) mà lớp này cần; null = không đòi. */ rightBars: number | null; /** Phần đang vẽ mà lớp MTF cần biết để không chồng lên. */ drawn: { prices: readonly number[]; stage: boolean }; panel: ReactNode; card: ReactNode }

export function useBaseMapLayer(a: BaseMapLayerArgs): BaseMapLayer {
  const { on, state: { prefs, save }, tv, ticker, isIndex, exchange, moved = null, timeframe, dailyBars, chartBars, priceBasis, dailyForming, replayIndex, beside, compact, onJumpDate, alerts, logScale, setLog, steps } = a;
  const { layers, params, stageSource } = prefs, isBeside = beside != null;
  // Mặc định theo MA150 như ảnh mẫu (bộ tính tự làm). Người dùng chọn được giai đoạn của MTF v3 (cùng hàm Gateway dùng). Khung Tuần: MTF v3 cần 200 tuần, chuỗi 750 phiên không đủ -> luôn theo MA 30 tuần.
  const stages = useMemo((): { D: Stage4[] } | undefined => (on && stageSource === "mtf3" && dailyBars.length ? { D: analyze3(dailyBars).D.stage.stage } : undefined), [on, stageSource, dailyBars]);
  const config = useMemo(() => bmConfigFrom(params), [params]);
  const lastDate = dailyBars[dailyBars.length - 1]?.date ?? null;
  const weekClosed = useMemo(() => (on && lastDate && !dailyForming ? weekEnded(lastDate, CALENDAR, vnToday()) ?? undefined : undefined), [on, lastDate, dailyForming]);
  // Ngày niêm yết: sự kiện "niêm yết" SỚM NHẤT của mã (chuyển sàn cũng là một sự kiện niêm yết). Không có thì không vẽ nền IPO.
  const corp = useCorpEventsTicker(on && layers.ipo && !isIndex ? ticker : null);
  const listingDate = useMemo(() => firstListing(corp, ticker), [corp, ticker]);
  const dailyLimitBefore = useMemo(() => limitBeforeOf(moved), [moved]);
  const { docs, error } = useBaseMap({ dailyBars, enabled: on, lastClosed: !dailyForming, weekClosed, priceBasis, dailyLimitPct: limitPctOf(exchange, isIndex), dailyLimitBefore, listingDate, config, stages, replayIndex });

  const replayAsOf = replayIndex != null ? dailyBars[replayIndex]?.date : undefined;
  // Thẻ mức giá nằm bên phải nến cuối như ảnh mẫu khi chỗ trống THẬT đủ rộng cho chữ (màn hình hẹp dùng thẻ ngắn); kéo hay thu nhỏ tới mức không đủ thì về bên trái. Phát lại: bên phải phiên đang dừng còn nến thật, thẻ nền đặc sẽ che nên cũng để bên trái.
  const need = compact ? BASE_MAP_RIGHT_PX_COMPACT : BASE_MAP_RIGHT_PX, wide = !isIntradayTf(timeframe), lastLogical = chartBars.length - 1, [roomy, setRoomy] = useState(false), tagSide = wide && roomy && replayIndex == null ? "right" as const : "left" as const;
  const [rightBars, setRightBars] = useState<number | null>(null), hasBars = chartBars.length > 0;
  useEffect(() => {
    if (!on || !wide || !tv || !hasBars) { setRightBars(null); return; }
    tv.setLabelRoom(need);
    // Thư viện chỉ áp khoảng xem mới ở khung hình kế tiếp: đo ngay sau setData sẽ ra khoảng xem của khung thời gian CŨ.
    const id = requestAnimationFrame(() => { const r = tv.visibleLogicalRange(); setRightBars(r ? tv.roomIn(r.to - r.from) : tv.roomFor(250)); });
    return () => { cancelAnimationFrame(id); tv.setLabelRoom(0); };
  }, [on, wide, tv, need, hasBars, timeframe]); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ tính lúc bật / đổi khung, không giật khung nhìn theo từng nến mới
  useEffect(() => {
    if (!on || !wide || !tv) { setRoomy(false); return; }
    const check = () => { const r = tv.visibleLogicalRange(), w = tv.pricePaneSize().width; if (r && r.to > r.from) setRoomy(isRoomy(((r.to - lastLogical) * w) / (r.to - r.from), need, w)); };
    check();
    return tv.onVisibleRangeChange(check);
  }, [on, wide, tv, need, lastLogical]);
  const kq = useKqkdTicker(on && layers.earnings && !isIndex ? ticker : null);
  const earnings = useMemo(() => (kq.data ? earningsFromKqkd(kq.data, replayAsOf ? { asOf: replayAsOf } : {}) : null), [kq.data, replayAsOf]);

  // Phát lại khung Tuần dừng giữa tuần: nến tuần trên biểu đồ đã gồm các phiên sau, nên đặt nhãn theo nến tuần cắt tại phiên đang dừng.
  const sceneBars = useMemo(() => (on && timeframe === "W" && replayIndex != null ? weeklyBars(dailyBars.slice(0, replayIndex + 1)).bars as OhlcvBar[] : chartBars), [on, timeframe, replayIndex, dailyBars, chartBars]);
  const items = useMemo(() => (on && docs ? baseMapSceneItems(sceneBars, timeframe, docs, layers, { compact, asOf: replayAsOf, tagSide, beside }) : NO_ITEMS), [on, docs, sceneBars, timeframe, layers, compact, replayAsOf, tagSide, beside]);
  const levels = useMemo(() => (on && docs && replayIndex == null ? baseMapPriceLevels(docs, timeframe, layers, { titles: false }).map((l) => ({ ...l, lineVisible: false })) : NO_LEVELS), [on, docs, timeframe, layers, replayIndex]);
  const lines = useMemo(() => (on && docs ? baseMapOverlayLines(chartBars, timeframe, docs, layers) : null), [on, docs, chartBars, timeframe, layers]);
  const drawnOn = useRef<TVChartManager | null>(null); // chưa từng vẽ thì không gọi gì: cờ tắt = y như main
  useEffect(() => {
    if (!tv || (!lines?.length && drawnOn.current !== tv)) return;
    tv.setOverlayLines("bm", lines?.length ? lines : null);
    drawnOn.current = lines?.length ? tv : null;
  }, [tv, lines]);
  const ladder = useBaseSteps({ on: on && steps?.on === true, board: steps?.board === true, life: steps?.life === true, exit: steps?.exit === true, ticker, isIndex, venue: normalizeVenue(exchange), moved, timeframe, dailyBars, dailyForming, replayIndex, base: docs?.D ?? null, actions: steps?.actions ?? NO_DATES, compact, today: vnToday(),
    marks: prefs.stepMarks, onMarks: (v) => save({ stepMarks: v }), onPickTicker: steps?.onPickTicker });
  const allItems = useMemo(() => (ladder.items.length ? [...items, ...ladder.items] : items), [items, ladder.items]);
  // Nhãn trên chart né bảng kết quả và chip (đều nằm đè lên canvas).
  const onCover = useCallback((rects: CoverRect[]) => tv?.setLabelBlocks(rects), [tv]);

  const drawn = useMemo(() => (on && isBeside ? { prices: baseMapLevelPrices(chartBars, timeframe, docs, layers, { compact, asOf: replayAsOf }), stage: layers.stage && !isIntradayTf(timeframe) && docs != null } : NOT_DRAWN),
    [on, isBeside, chartBars, timeframe, docs, layers, compact, replayAsOf]);

  const seg = <T extends string>(label: string, value: T, options: [T, string, string][], pick: (v: T) => void) => (
    <div className="bm-switch" role="group" aria-label={label}>
      <span className="bm-dim">{label}:</span>
      {options.map(([v, text, hint]) => <button key={v} type="button" className="ws-btn" aria-pressed={value === v} title={hint} data-bm-option={v} onClick={() => pick(v)}>{text}</button>)}
    </div>
  );
  return {
    on, items: allItems, levels, rightBars: on && wide ? rightBars : null,
    drawn,
    panel: on ? (
      <Suspense fallback={<p role="status" className="bm-dim">Đang tải bảng Nền giá…</p>}>
        <BaseMapPanel lead={ladder.panel} folded={ladder.foot !== undefined} raced={steps?.exit === true && ladder.foot !== undefined && !isIndex} foot={ladder.foot} symbol={ticker} timeframe={timeframe} digits={digitsOf(chartBars)} docs={docs} error={error} layers={layers} onToggleLayer={(key, v) => save({ layers: { ...layers, [key]: v } })}
          stageSwitch={timeframe === "W" || timeframe === "M"
            ? <p className="bm-switch bm-dim">Giai đoạn: khung Tuần và Tháng luôn theo MA 30 tuần.</p>
            : seg("Giai đoạn", stageSource, [["ma150", "Theo MA150", "Quy tắc suy ra từ ảnh mẫu"], ["mtf3", "Theo MTF v3", "Cùng quy tắc giai đoạn với Cấu trúc MTF, tính trên số nến đang tải nên khoảng 219 phiên đầu chưa có giai đoạn"]], (v) => save({ stageSource: v }))}
          besideStructure={isBeside} params={params} onParamsChange={(next) => save({ params: next })} earnings={earnings} replaying={replayIndex != null} onJumpDate={onJumpDate}
          alerts={timeframe === "D" && !isIndex ? alerts : undefined} onSuggestLog={logScale === false && !isIntradayTf(timeframe) ? setLog : undefined}
          onReset={() => save({ stageSource: "ma150", layers: { ...DEFAULT_BM_LAYERS }, params: { ...DEFAULT_BM_PARAMS }, stepMarks: true })} customized={Object.keys(toSaved(prefs)).length > 0} />
      </Suspense>
    ) : null,
    card: on ? (<>
      <BaseMapCover onCover={onCover} />
      {layers.earnings && !isIndex ? <PanelBoundary label="bảng kết quả kinh doanh" resetKey={ticker}><Suspense fallback={null}><BaseMapEarnings earnings={earnings} doc={docs ? (timeframe === "W" || timeframe === "M" ? docs.W : docs.D) : null} loading={kq.isLoading} error={kq.error} /></Suspense></PanelBoundary> : null}
    </>) : null,
  };
}
