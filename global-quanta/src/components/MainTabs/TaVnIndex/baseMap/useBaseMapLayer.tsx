// Lớp "Nền giá" trên chart (cờ mtfBaseMap, T-238): MỘT hook gom trạng thái (lớp con, tham số, nguồn giai đoạn), phép tính và giao diện, để
// TVChartPanel chỉ thêm vài dòng. Lớp riêng, bật cùng Cấu trúc MTF được; lúc đó nhãn ghi rõ lớp nào (chart/baseMapBeside.ts).
// Lớp tắt hoặc cờ tắt -> không tính, không tải, biểu đồ y như main.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useBaseMap } from "../../../../hooks/useBaseMap";
import { bmConfigFrom } from "../../../../lib/quant-core/base-map/params";
import { BM_PREFS_KEY, limitPctOf, readPrefs, weekEnded, type BmPrefs } from "./baseMapPrefs";
import { useKqkdTicker } from "../../../../hooks/useKqkd";
import { makeVnTradingCalendar } from "../../../../lib/cotuc/vn-trading-calendar";
import { earningsFromKqkd } from "../../../../lib/kqkd-base-map/earningsFromKqkd";
import { analyze3 } from "../../../../lib/quant-core/mtf3/frame";
import type { Stage4 } from "../../../../lib/quant-core/mtf3/structure";
import { BASE_MAP_RIGHT_BARS, BASE_MAP_RIGHT_PX, baseMapOverlayLines, baseMapLevelPrices, baseMapPriceLevels, baseMapSceneItems, type BesideMark } from "../../../../lib/ta-command-center/chart/baseMapScene";
import type { SceneItem } from "../../../../lib/ta-command-center/chart/scene";
import type { PriceLevel } from "../../../../lib/ta-command-center/chart/structure3Scene";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import { isIntradayTf, type Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import PanelBoundary from "../workspace/PanelBoundary";
import "./baseMap.css";

const BaseMapPanel = lazy(() => import("./BaseMapPanel"));
const BaseMapEarnings = lazy(() => import("./BaseMapEarnings"));

/** Lịch theo quy tắc có sẵn, không gọi Gateway: cờ tắt phải là 0 yêu cầu mới. */
const CALENDAR = makeVnTradingCalendar(null);
const NOT_DRAWN: { prices: readonly number[]; stage: boolean } = { prices: [], stage: false }, NO_ITEMS: SceneItem[] = [], NO_LEVELS: (PriceLevel & { lineVisible?: boolean })[] = [];

export interface BmPrefsState { prefs: BmPrefs; save: (patch: Partial<BmPrefs>) => void }
/** Lựa chọn của người dùng, nhớ trên máy. Chỉ ghi khi người dùng đổi lựa chọn: cờ tắt thì không để lại khoá nào. */
export function useBmPrefs(): BmPrefsState {
  const [prefs, setPrefs] = useState<BmPrefs>(readPrefs), latest = useRef(prefs);
  const save = useCallback((patch: Partial<BmPrefs>) => {
    latest.current = { ...latest.current, ...patch };
    try { window.localStorage.setItem(BM_PREFS_KEY, JSON.stringify(latest.current)); } catch { /* bộ nhớ bị chặn: chỉ mất phần nhớ */ }
    setPrefs(latest.current);
  }, []);
  return { prefs, save };
}

export interface BaseMapLayerArgs {
  /** Cờ bật và lớp đang bật. */ on: boolean; state: BmPrefsState;
  tv: TVChartManager | null; ticker: string; isIndex: boolean; exchange: string | null; timeframe: Timeframe;
  dailyBars: OhlcvBar[]; chartBars: OhlcvBar[]; priceBasis: string | null;
  /** Nến ngày cuối còn đang hình thành. */ dailyForming: boolean;
  /** Phát lại (chỉ số nến ngày); null = hiện tại. */ replayIndex: number | null;
  /** Lớp Cấu trúc MTF cũng đang vẽ: null = không; marks = các mức MTF đang hiện (tham chiếu ổn định). */ beside: { marks: readonly BesideMark[] } | null;
  compact: boolean; onJumpDate?: (date: string) => void;
}
export interface BaseMapLayer { on: boolean; items: SceneItem[]; levels: (PriceLevel & { lineVisible?: boolean })[]; /** Chỗ trống bên phải nến cuối (nến) mà lớp này cần. */ rightBars: number; /** Phần đang vẽ mà lớp MTF cần biết để không chồng lên. */ drawn: { prices: readonly number[]; stage: boolean }; panel: ReactNode; card: ReactNode }

export function useBaseMapLayer(a: BaseMapLayerArgs): BaseMapLayer {
  const { on, state: { prefs, save }, tv, ticker, isIndex, exchange, timeframe, dailyBars, chartBars, priceBasis, dailyForming, replayIndex, beside, compact, onJumpDate } = a;
  const { layers, params, stageSource } = prefs, isBeside = beside != null;
  // Mặc định theo MA150 như ảnh mẫu (bộ tính tự làm). Người dùng chọn được giai đoạn của MTF v3 (cùng hàm Gateway dùng). Khung Tuần: MTF v3 cần 200 tuần, chuỗi 750 phiên không đủ -> luôn theo MA 30 tuần.
  const stages = useMemo((): { D: Stage4[] } | undefined => (on && stageSource === "mtf3" && dailyBars.length ? { D: analyze3(dailyBars).D.stage.stage } : undefined), [on, stageSource, dailyBars]);
  const config = useMemo(() => bmConfigFrom(params), [params]);
  const lastDate = dailyBars[dailyBars.length - 1]?.date ?? null;
  const weekClosed = useMemo(() => (on && lastDate && !dailyForming ? weekEnded(lastDate, CALENDAR) ?? undefined : undefined), [on, lastDate, dailyForming]);
  const { docs, error } = useBaseMap({ dailyBars, enabled: on, lastClosed: !dailyForming, weekClosed, priceBasis, dailyLimitPct: limitPctOf(exchange, isIndex), listingDate: null, config, stages, replayIndex });

  const replayAsOf = replayIndex != null ? dailyBars[replayIndex]?.date : undefined;
  // Máy tính: thẻ mức giá nằm bên phải nến cuối như ảnh mẫu, khi chỗ trống đủ rộng cho chữ; thu nhỏ tới mức không đủ thì về bên trái.
  const wide = !compact && !isIntradayTf(timeframe), [roomy, setRoomy] = useState(false), tagSide = wide && roomy ? "right" as const : "left" as const;
  useEffect(() => {
    if (!on || !wide || !tv) { setRoomy(false); return; }
    const check = () => { const r = tv.visibleLogicalRange(), w = tv.pricePaneSize().width; if (r && r.to > r.from) setRoomy((w / (r.to - r.from)) * BASE_MAP_RIGHT_BARS >= BASE_MAP_RIGHT_PX); };
    check();
    return tv.onVisibleRangeChange(check);
  }, [on, wide, tv]);
  const kq = useKqkdTicker(on && layers.earnings && !isIndex ? ticker : null);
  const earnings = useMemo(() => (kq.data ? earningsFromKqkd(kq.data, replayAsOf ? { asOf: replayAsOf } : {}) : null), [kq.data, replayAsOf]);

  const items = useMemo(() => (on && docs ? baseMapSceneItems(chartBars, timeframe, docs, layers, { compact, asOf: replayAsOf, tagSide, beside }) : NO_ITEMS), [on, docs, chartBars, timeframe, layers, compact, replayAsOf, tagSide, beside]);
  const levels = useMemo(() => (on && docs && replayIndex == null ? baseMapPriceLevels(docs, timeframe, layers, { titles: false }).map((l) => ({ ...l, lineVisible: false })) : NO_LEVELS), [on, docs, timeframe, layers, replayIndex]);
  const lines = useMemo(() => (on && docs ? baseMapOverlayLines(chartBars, timeframe, docs, layers) : null), [on, docs, chartBars, timeframe, layers]);
  const drawnOn = useRef<TVChartManager | null>(null); // chưa từng vẽ thì không gọi gì: cờ tắt = y như main
  useEffect(() => {
    if (!tv || (!lines?.length && drawnOn.current !== tv)) return;
    tv.setOverlayLines("bm", lines?.length ? lines : null);
    drawnOn.current = lines?.length ? tv : null;
  }, [tv, lines]);

  const drawn = useMemo(() => (on && isBeside ? { prices: baseMapLevelPrices(chartBars, timeframe, docs, layers, { compact, asOf: replayAsOf }), stage: layers.stage && !isIntradayTf(timeframe) && docs != null } : NOT_DRAWN),
    [on, isBeside, chartBars, timeframe, docs, layers, compact, replayAsOf]);

  const seg = <T extends string>(label: string, value: T, options: [T, string, string][], pick: (v: T) => void) => (
    <div className="bm-switch" role="group" aria-label={label}>
      <span className="bm-dim">{label}:</span>
      {options.map(([v, text, hint]) => <button key={v} type="button" className="ws-btn" aria-pressed={value === v} title={hint} data-bm-option={v} onClick={() => pick(v)}>{text}</button>)}
    </div>
  );
  return {
    on, items, levels, rightBars: on && wide ? BASE_MAP_RIGHT_BARS : 0,
    drawn,
    panel: on ? (
      <Suspense fallback={<p role="status" className="bm-dim">Đang tải bảng Nền giá…</p>}>
        <BaseMapPanel symbol={ticker} timeframe={timeframe} docs={docs} error={error} layers={layers} onToggleLayer={(key, v) => save({ layers: { ...layers, [key]: v } })}
          stageSwitch={timeframe === "W" || timeframe === "M"
            ? <p className="bm-switch bm-dim">Giai đoạn: khung Tuần và Tháng luôn theo MA 30 tuần.</p>
            : seg("Giai đoạn", stageSource, [["ma150", "Theo MA150", "Quy tắc suy ra từ ảnh mẫu"], ["mtf3", "Theo MTF v3", "Cùng giai đoạn với bảng Cấu trúc MTF"]], (v) => save({ stageSource: v }))}
          besideStructure={isBeside} params={params} onParamsChange={(next) => save({ params: next })} earnings={earnings} replaying={replayIndex != null} onJumpDate={onJumpDate} />
      </Suspense>
    ) : null,
    card: on && layers.earnings && !isIndex ? (
      <PanelBoundary label="bảng kết quả kinh doanh" resetKey={ticker}><Suspense fallback={null}><BaseMapEarnings earnings={earnings} doc={docs ? (timeframe === "W" || timeframe === "M" ? docs.W : docs.D) : null} loading={kq.isLoading} error={kq.error} /></Suspense></PanelBoundary>
    ) : null,
  };
}
