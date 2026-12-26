// T-254 (cờ taMultiTf) — một chart phụ: cùng bộ vẽ với chart chính (TVChartManager) nhưng chỉ có nến, khối lượng / đường trung bình nếu chart chính
// đang bật, và hình bạn đã vẽ (chỉ xem). Không chạy phân tích nào.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, X } from "lucide-react";
import { TVChartManager, type CrosshairBar } from "../../../../lib/ta-command-center/TVChartManager";
import { buildScene } from "../../../../lib/ta-command-center/chart/buildScene";
import { EMPTY_SMC } from "../../../../lib/ta-command-center/AnalysisController";
import type { DrawnPrimitive } from "../../../../lib/ta-command-center/DrawingManager";
import type { LayerState } from "../../../../lib/ta-command-center/LayerManager";
import { isIntradayTf, type Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { priceDigitsFor, viPrice } from "../../../../lib/ta-command-center/chart/viFormat";
import type { PlotStyles } from "../../../../lib/ta-command-center/chart/plotStyles";
import type { ChartPrefs } from "../workspace/chartPrefs";
import { TF_LONG } from "../TimeframeSelector";

export type OverlayLine = { id: string; color: string; width?: 1 | 2; values: (number | null)[] };
export interface MiniTfChartProps {
  ticker: string; tf: Timeframe; bars: OhlcvBar[]; /** Nến cuối đang hình thành. */ forming: boolean; /** Đang tải / lỗi / không có: thay cho chart trống. */ status: string | null;
  options: { tf: Timeframe; locked: boolean }[]; layers: LayerState | null; prefs: ChartPrefs; primitives: DrawnPrimitive[]; maLines: ((bars: OhlcvBar[]) => OverlayLine[]) | null; plotStyles: PlotStyles; /** Crosshair bám giá nến, như nút nam châm của chart chính. */ magnet: boolean;
  onPick: (tf: Timeframe) => void; onPromote: () => void; onClose: () => void; /** Có chart mới / chart gỡ ra (để nối crosshair). */ onReady: (tv: TVChartManager | null) => void;
}
const DRAWING_LAYERS = ["trendline", "demandzone", "elliott"] as const;

export default function MiniTfChart({ ticker, tf, bars, forming, status, options, layers, prefs, primitives, maLines, plotStyles, magnet, onPick, onPromote, onClose, onReady }: MiniTfChartProps) {
  const box = useRef<HTMLDivElement>(null), [tv, setTv] = useState<TVChartManager | null>(null), key = useRef("");
  const has = bars.length > 0 && !status, digits = priceDigitsFor(bars);
  const [hover, setHover] = useState<CrosshairBar | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || !has) return;
    const m = new TVChartManager(el, bars, { theme: "glass", timeVisible: isIntradayTf(tf) });
    m.allowPageScroll();
    key.current = "";
    const off = m.onCrosshair(setHover), ro = new ResizeObserver(() => m.resize(el.clientWidth, el.clientHeight));
    ro.observe(el);
    setTv(m); onReady(m);
    return () => { ro.disconnect(); off(); onReady(null); setTv(null); setHover(null); m.destroy(); };
  }, [has]); // eslint-disable-line react-hooks/exhaustive-deps -- tạo một lần khi có nến; dữ liệu mới đi qua setData bên dưới
  useEffect(() => {
    if (!tv || !bars.length) return;
    const k = `${ticker}|${tf}`, same = key.current === k;
    tv.setTimeVisible(isIntradayTf(tf));
    tv.setData(bars, undefined, { keepView: same });
    // Chart hẹp: khoảng 5 px một nến để còn đọc được, thay cho 250 nến mặc định của chart chính.
    if (!same) { key.current = k; tv.showLast(Math.max(40, Math.min(250, Math.round((box.current?.clientWidth ?? 400) / 5)))); }
  }, [tv, bars, ticker, tf]);
  useEffect(() => { tv?.setFormingLast(forming); }, [tv, forming, bars]);
  useEffect(() => {
    if (!tv) return;
    tv.setVolumeOverlay(true); // khối lượng luôn chồng ở đáy: chart phụ không đủ cao cho pane riêng
    tv.setVolumeVisible(Boolean(layers?.volume));
    tv.setChartType(prefs.type);
    tv.setScaleMode(prefs.scale, prefs.inverted);
  }, [tv, layers?.volume, prefs.type, prefs.scale, prefs.inverted]);
  useEffect(() => { tv?.setOverlayLines("ma", maLines && bars.length ? maLines(bars) : null); }, [tv, maLines, bars]);
  useEffect(() => { tv?.setPlotStyles(plotStyles); }, [tv, plotStyles]);
  useEffect(() => { tv?.setMagnet(magnet); }, [tv, magnet]);
  const scene = useMemo(() => (has ? buildScene({
    bars, smc: EMPTY_SMC, wyckoff: null, primitives, draft: null, elliottDraft: [], fibExtension: false, highlight: null, digits,
    layers: layers ? (Object.fromEntries(Object.keys(layers).map((k) => [k, (DRAWING_LAYERS as readonly string[]).includes(k) && layers[k as keyof LayerState]])) as unknown as LayerState) : null,
  }) : null), [has, bars, primitives, layers, digits]);
  useEffect(() => { if (tv && scene) tv.setScene(scene); }, [tv, scene]);

  const b = hover ?? (has ? { ...bars[bars.length - 1], prevClose: bars[bars.length - 2]?.close ?? null } : null);
  const pct = b?.prevClose ? (b.close / b.prevClose - 1) * 100 : null;
  return (
    <section className="ws-mini" aria-label={`Chart ${ticker} khung ${TF_LONG[tf]}`} data-testid="mini-chart" data-mini-tf={tf}>
      <header className="ws-mini-head">
        <select value={tf} onChange={(e) => onPick(e.target.value as Timeframe)} aria-label="Khung thời gian của chart phụ" data-testid="mini-tf">
          {options.map((o) => <option key={o.tf} value={o.tf} disabled={o.locked}>{TF_LONG[o.tf]}</option>)}
        </select>
        {b && <span className="ws-mini-val" data-testid="mini-value">{hover && <span>{hover.date.slice(8, 10)}/{hover.date.slice(5, 7)}{hover.date.length > 10 ? ` ${hover.date.slice(11, 16)}` : `/${hover.date.slice(2, 4)}`}</span>}<b>{viPrice(b.close, digits)}</b>{pct != null && <em data-tone={pct > 0 ? "up" : pct < 0 ? "down" : "flat"}>{pct > 0 ? "+" : pct < 0 ? "−" : ""}{viPrice(Math.abs(pct), 2)}%</em>}</span>}
        <button type="button" className="ws-btn" onClick={onPromote} title={`Đổi chỗ: đưa khung ${TF_LONG[tf]} lên chart chính`} aria-label={`Đưa khung ${TF_LONG[tf]} lên chart chính`} data-testid="mini-promote"><ArrowLeftRight className="w-3.5 h-3.5" /></button>
        <button type="button" className="ws-btn" onClick={onClose} title="Đóng chart phụ này" aria-label={`Đóng chart phụ khung ${TF_LONG[tf]}`} data-testid="mini-close"><X className="w-3.5 h-3.5" /></button>
      </header>
      {has ? <div ref={box} className="ws-mini-canvas" /> : <p className="ws-mini-empty" role="status">{status ?? "Chưa có nến ở khung này"}</p>}
    </section>
  );
}
