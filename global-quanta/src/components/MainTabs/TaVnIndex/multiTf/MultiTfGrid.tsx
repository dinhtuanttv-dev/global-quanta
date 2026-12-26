// T-254 (cờ taMultiTf) — cột / hàng chart phụ và phần nối crosshair hai chiều. Chỉ mount khi bật Đa khung (tải riêng).
import { useCallback, useEffect, useMemo, useRef } from "react";
import { Plus } from "lucide-react";
import type { ChartPointer, TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import type { DrawnPrimitive } from "../../../../lib/ta-command-center/DrawingManager";
import type { LayerState } from "../../../../lib/ta-command-center/LayerManager";
import { applyLiveToFrame } from "../../../../lib/ta-command-center/liveBar";
import { INTRADAY_TIMEFRAMES, barsForFrame, isIntradayTf, type IntradayBar, type Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import type { PlotStyles } from "../../../../lib/ta-command-center/chart/plotStyles";
import type { ChartPrefs } from "../workspace/chartPrefs";
import MiniTfChart, { type OverlayLine } from "./MiniTfChart";
import type { MultiTf } from "./useMultiTf";
import { availableFrames, linkedIndex, type Frame } from "./multiTfModel";
import "./multiTf.css";

export interface MultiTfGridProps {
  mtf: MultiTf; place: "side" | "below"; ticker: string; main: { tv: TVChartManager | null; tf: Timeframe; bars: OhlcvBar[] };
  daily: OhlcvBar[]; minutes: { bars: IntradayBar[]; isLoading: boolean; error: string | null }; hours: { bars: IntradayBar[]; isLoading: boolean; error: string | null };
  liveBar: OhlcvBar | null; formingOf: (tf: Timeframe) => boolean; fourHour: boolean; /** Độ phân giải thật của nến phút (thô hơn 1 phút). */ minIntraday: Timeframe | null;
  layers: LayerState | null; prefs: ChartPrefs; primitives: DrawnPrimitive[]; maLines: ((bars: OhlcvBar[]) => OverlayLine[]) | null; plotStyles: PlotStyles; magnet: boolean;
  onMainTf: (tf: Timeframe) => void;
}
type Node = Frame & { tv: TVChartManager };

export default function MultiTfGrid(p: MultiTfGridProps) {
  const { mtf, main, daily, minutes, hours, liveBar, minIntraday } = p;
  const finer = (tf: Timeframe) => minIntraday != null && isIntradayTf(tf) && INTRADAY_TIMEFRAMES.indexOf(tf) < INTRADAY_TIMEFRAMES.indexOf(minIntraday);
  const framesKey = mtf.frames.join();
  const bars = useMemo(() => new Map(framesKey.split(",").filter(Boolean).map((f) => {
    const tf = f as Timeframe;
    return [tf, applyLiveToFrame(tf, barsForFrame(tf, { daily, minutes: minutes.bars, hours: hours.bars }), daily, liveBar)] as const;
  })), [framesKey, daily, minutes.bars, hours.bars, liveBar]);
  const statusOf = (tf: Timeframe): string | null => {
    if (!isIntradayTf(tf)) return null;
    if (finer(tf)) return "Nến phút của mã này thô hơn khung đã chọn";
    if (bars.get(tf)?.length) return null;
    const src = tf === "4H" ? hours : minutes;
    return src.isLoading ? "Đang tải nến…" : src.error ?? "Chưa có nến trong phiên cho mã này";
  };

  // Nối crosshair: chart nào có con trỏ thì các chart còn lại hiện nến cùng thời điểm và cùng mức giá. Lệnh đặt crosshair của thư viện
  // không phát lại sự kiện nên không có vòng lặp.
  const nodes = useRef(new Map<string, Node>());
  const send = useCallback((from: string, at: ChartPointer | null) => {
    const src = nodes.current.get(from);
    for (const [k, n] of nodes.current) {
      if (k === from) continue;
      const i = src && at ? linkedIndex(src, at.index, n) : -1;
      n.tv.syncCrosshair(i < 0 ? null : n.dates[i], at?.price ?? null);
    }
  }, []);
  // Bấm / chạm một nến: các chart kia cuộn tới đúng thời điểm đó (trên điện thoại đây là cách nối chính, vì không có con trỏ).
  const pick = useCallback((from: string, at: ChartPointer) => {
    const src = nodes.current.get(from);
    if (src) for (const [k, n] of nodes.current) if (k !== from) { const i = linkedIndex(src, at.index, n); if (i >= 0) n.tv.reveal(n.dates[i]); }
    requestAnimationFrame(() => send(from, at)); // khung nhìn mới áp ở khung hình kế tiếp
  }, [send]);
  const mainDates = useMemo(() => main.bars.map((b) => b.date), [main.bars]);
  useEffect(() => {
    if (!main.tv) return;
    const tv = main.tv, map = nodes.current;
    map.set("main", { tv, tf: main.tf, dates: mainDates });
    const off = tv.onPointer((at) => send("main", at)), offPick = tv.onPick((at) => pick("main", at));
    return () => { off(); offPick(); map.delete("main"); };
  }, [main.tv, main.tf, mainDates, send, pick]);
  const live = useRef(new Map<number, { tv: TVChartManager; off: () => void }>());
  const ready = (k: number) => (tv: TVChartManager | null) => {
    live.current.get(k)?.off();
    if (tv) { const a = tv.onPointer((at) => send(`c${k}`, at)), b = tv.onPick((at) => pick(`c${k}`, at)); live.current.set(k, { tv, off: () => { a(); b(); } }); }
    else { live.current.delete(k); nodes.current.delete(`c${k}`); }
    sync();
  };
  const sync = () => { for (const [k, x] of live.current) { const tf = mtf.frames[k]; if (tf) nodes.current.set(`c${k}`, { tv: x.tv, tf, dates: (bars.get(tf) ?? []).map((b) => b.date) }); } };
  useEffect(sync); // eslint-disable-line react-hooks/exhaustive-deps -- nến / khung đổi thì cập nhật bảng tra, không đăng ký lại

  const options = availableFrames(p.fourHour).filter((tf) => tf !== main.tf).map((tf) => ({ tf, locked: finer(tf) }));
  return (
    <aside className="ws-mtf" data-place={p.place} data-count={mtf.frames.length} aria-label="Chart phụ ở khung khác" data-testid="multi-tf">
      {mtf.frames.map((tf, k) => (
        <MiniTfChart key={k} ticker={p.ticker} tf={tf} bars={bars.get(tf) ?? []} forming={p.formingOf(tf)} status={statusOf(tf)} options={options} layers={p.layers} prefs={p.prefs} primitives={p.primitives} maLines={p.maLines} plotStyles={p.plotStyles} magnet={p.magnet}
          onPick={(next) => mtf.setFrame(k, next)} onPromote={() => p.onMainTf(tf)} onClose={() => mtf.remove(k)} onReady={ready(k)} />
      ))}
      {mtf.add && <button type="button" className="ws-btn ws-mtf-add" onClick={mtf.add} data-testid="mini-add"><Plus className="w-3.5 h-3.5" />Thêm khung</button>}
    </aside>
  );
}
