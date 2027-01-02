"use client";
// Super Chart SC2 — CHÚ GIẢI trên biểu đồ (không che nến: chữ nhỏ, không bắt chuột trừ nút):
//   • OHLC · % thay đổi · KL tại CROSSHAIR (rời biểu đồ -> nến cuối), cập nhật qua requestAnimationFrame (không render thừa).
//   • Tiêu đề từng pane chỉ báo + nút ✕ tắt pane (tắt lớp tương ứng) — pane tự gỡ khỏi biểu đồ.
//   • "+n nhãn ẩn": lớp phủ lược nhãn theo ngân sách để khỏi chồng chữ — báo rõ thay vì im lặng.
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff, Info, Maximize2, Minimize2, Minus, Plus, Settings2, X } from "lucide-react";
import type { CrosshairBar, PaneInfo, PaneKind, TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import type { LayerKey } from "../../../../lib/ta-command-center/LayerManager";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { priceDigitsFor, viPrice, viVolume } from "../../../../lib/ta-command-center/chart/viFormat";
import { LAYER_LABEL } from "./LayerMenu";
import { isStudyId, type StudyId } from "../../../../lib/ta-command-center/chart/studies";

type BasePane = Exclude<PaneKind, "price" | StudyId>;
const PANE_TITLE: Record<BasePane, string> = { volume: "Khối lượng", rsi: "RSI 14 · 70 / 30", macd: "MACD 12/26/9", adx: "ADX 14 · +DI / −DI", flow: "Order Flow · Delta (cột) · CVD (đường, trục trái)", foreign: "Khối ngoại · ròng (cột) · luỹ kế (đường)", eosc: "Elliott Oscillator 5/35", timeEvents: "",
  stoch: "Stoch 14 1 3 · 80 / 20", stochRsi: "Stoch RSI 3 3 14 14 · 80 / 20", atr: "ATR 14", obv: "OBV", mfi: "MFI 14 · 80 / 20", cci: "CCI 20 · +100 / −100", willr: "Williams %R 14 · −20 / −80" };
export const PANE_LAYER: Record<BasePane, LayerKey> = { volume: "volume", rsi: "rsi", macd: "macd", adx: "adx", flow: "orderflow", foreign: "foreign", eosc: "elliottOsc", timeEvents: "timeEvents", stoch: "stoch", stochRsi: "stochRsi", atr: "atr", obv: "obv", mfi: "mfi", cci: "cci", willr: "willr" };

/** T-147 (C4): khoá của một dòng chú giải / pane — lớp, hoặc "bản thêm" (st1…st6). */
export type LegendKey = LayerKey | StudyId;
/** Pane -> khoá chú giải (pane của bản thêm mang chính khoá bản). */
export const paneKey = (k: Exclude<PaneKind, "price">): LegendKey => (isStudyId(k) ? k : PANE_LAYER[k]);
// TA-T1: cùng kiểu số với trục giá (2 chữ số thập phân, kiểu Việt) và trục KL (tỷ / tr / N).
const fmtV = (v: number) => viVolume(v);
/** "2026-07-24" -> "24/07/2026"; có giờ -> "24/07/2026 10:15" (giờ ghi sẵn trong chuỗi). */
const fmtD = (d: string) => { const [y, m, dd] = d.slice(0, 10).split("-"); const t = d.length > 10 ? d.slice(11, 16) : ""; return `${dd}/${m}/${y}${t ? ` ${t}` : ""}`; };
/** Tên dòng chú giải của từng lớp phủ giá (mỗi chỉ báo một dòng như TradingView). */
const EXTRA_TITLE: Partial<Record<LayerKey, string>> = { ichimoku: "Ichimoku 9/26/52" }; // các lớp khác: nhãn giá trị đã là tên (EMA 21, BB, SuperTrend)

export default function ChartLegend({ tv, bars, ticker, timeframe, layoutKey, onClosePane, paneNotes = {}, paneStatus, paneValue, paneTitle = {}, priceExtras, onSettings, hasSettings = () => true, live, paneTools }: {
  tv: TVChartManager | null; bars: OhlcvBar[]; ticker: string; timeframe: string; layoutKey: string; onClosePane: (k: LegendKey) => void;
  /** TA-T5: nút ⚙ mở tham số của chỉ báo (như TradingView) — chỉ hiện khi hasSettings(k). */ onSettings?: (k: LegendKey) => void; hasSettings?: (k: LegendKey) => boolean;
  /** T-330: dòng trạng thái riêng dưới tiêu đề pane (xuống dòng được — tiêu đề pane thì cắt chữ). */ paneStatus?: Partial<Record<PaneKind, (index: number) => string | null>>;
  /** R3: nguồn + giới hạn của từng pane (VD Order Flow: ước lượng, tỷ lệ tick / BVC). */ paneNotes?: Partial<Record<PaneKind, string>>;
  /** 25/10: giá trị EMA / MA / Ichimoku tại nến dưới crosshair (dòng thứ hai của chú giải). */
  priceExtras?: (index: number) => { label: string; color: string; value: string; group?: LegendKey }[];
  /** R5: tiêu đề theo tham số người dùng (VD "RSI 21 · 80 / 20"). */ paneTitle?: Partial<Record<PaneKind, string>>;
  /** R4: giá trị của pane tại nến dưới crosshair (hoặc nến cuối) — đọc lịch sử, không chỉ giá trị cuối. */ paneValue?: (kind: PaneKind, index: number) => string | null;
  /** T-144 (Chart Pro C2, cờ taIndicatorStyle): 👁 ẩn / hiện, nhấp đúp mở cài đặt, rê chuột làm nổi đường. Không có -> chú giải y như trước. */
  live?: { canHide: (k: LegendKey) => boolean; isHidden: (k: LegendKey) => boolean; onToggleVisible: (k: LegendKey) => void; onHover: (k: LegendKey | null) => void };
  /** T-145 (Chart Pro C3, cờ taPaneTools): ↑ ↓ đổi thứ tự, ⤢ phóng to, — thu gọn. Không có -> tiêu đề pane y như trước. */
  paneTools?: { max: PaneKind | null; collapsed: PaneKind[]; onMove: (k: PaneKind, dir: -1 | 1) => void; onToggleMax: (k: PaneKind) => void; onToggleCollapse: (k: PaneKind) => void };
}) {
  const last = bars.length ? { ...bars[bars.length - 1], volume: bars[bars.length - 1].volume ?? 0, prevClose: bars.length > 1 ? bars[bars.length - 2].close : null, index: bars.length - 1 } : null;
  const [bar, setBar] = useState<CrosshairBar | null>(null);
  const [panes, setPanes] = useState<PaneInfo[]>([]);
  const [hidden, setHidden] = useState(0);
  const raf = useRef(0);
  useEffect(() => {
    if (!tv) return;
    const off = tv.onCrosshair((b) => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => setBar(b)); });
    tv.onLabels = (n) => setHidden((h) => (h === n ? h : n));
    return () => { off(); cancelAnimationFrame(raf.current); tv.onLabels = undefined; };
  }, [tv]);
  // Vị trí pane: tính lại khi số pane / kích thước đổi (layoutKey) và khi người dùng kéo vạch ngăn (pointerup).
  useEffect(() => {
    if (!tv) return;
    const read = () => setPanes((cur) => { const n = tv.paneLayout(); return JSON.stringify(n) === JSON.stringify(cur) ? cur : n; });
    // T-151: thư viện có thể dựng xong bố cục pane sau 60 ms (nhiều pane / nhiều chuỗi cùng lúc) -> đọc lại vài lần, chỉ setState khi đổi.
    const ts = [60, 250, 800].map((ms) => setTimeout(read, ms));
    window.addEventListener("pointerup", read); const off = tv.onPaneLayout?.(read);
    return () => { ts.forEach(clearTimeout); off?.(); window.removeEventListener("pointerup", read); };
  }, [tv, layoutKey]);
  // C3: đang phóng to một pane -> Esc khôi phục (như TradingView).
  const maxed = paneTools?.max ?? null;
  useEffect(() => {
    if (!maxed || !paneTools) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") paneTools.onToggleMax(maxed); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [maxed, paneTools]);
  const b = bar ?? last;
  // TA-T1: cùng độ chính xác với trục giá (cổ phiếu 0 chữ số, chỉ số 2 chữ số).
  const digits = priceDigitsFor(bars);
  const fmtP = (v: number) => viPrice(v, digits);
  const chg = b && b.prevClose ? ((b.close - b.prevClose) / b.prevClose) * 100 : null;
  const up = (chg ?? 0) >= 0;
  return (
    <>
      {b && !(maxed && maxed !== "price") && (
        <div className="ws-legend" data-testid="ohlc-legend" aria-live="off">
          <b className="text-slate-100">{ticker}</b><span className="text-slate-500">{timeframe}</span>
          <span className="text-slate-400">{fmtD(String(b.date).replace(" ", "T"))}</span>
          {/* TA-T1: O H L C tô theo chiều nến như TradingView */}
          <span>O <b className={up ? "text-emerald-300" : "text-rose-300"}>{fmtP(b.open)}</b></span><span>H <b className={up ? "text-emerald-300" : "text-rose-300"}>{fmtP(b.high)}</b></span>
          <span>L <b className={up ? "text-emerald-300" : "text-rose-300"}>{fmtP(b.low)}</b></span><span>C <b className={up ? "text-emerald-300" : "text-rose-300"}>{fmtP(b.close)}</b></span>
          {chg != null && <b className={up ? "text-emerald-300" : "text-rose-300"}>{up ? "+" : ""}{chg.toFixed(2).replace(".", ",")}%</b>}
          {b.volume > 0 && <span>KL <b>{fmtV(b.volume)}</b></span>}
          {priceExtras && b && priceExtras(b.index).length > 0 && (
            <span className="ws-legend-extras" data-testid="legend-ma">
              {/* TA-T1: mỗi chỉ báo phủ giá một dòng (tên · giá trị theo màu đường · ✕ tắt lớp), như TradingView */}
              {groupExtras(priceExtras(b.index)).map(([g, xs]) => (
                <span key={g} className={`ws-legend-row${live && g !== "_" ? " ws-legend-row-live" : ""}${live && g !== "_" && live.isHidden(g as LegendKey) ? " is-hidden" : ""}`} data-testid={`legend-row-${g}`}
                  onMouseEnter={live && g !== "_" ? () => live.onHover(g as LegendKey) : undefined} onMouseLeave={live && g !== "_" ? () => live.onHover(null) : undefined}
                  onDoubleClick={live && g !== "_" && onSettings && hasSettings(g as LegendKey) ? () => onSettings(g as LegendKey) : undefined}>
                  {EXTRA_TITLE[g as LayerKey] && <span className="text-slate-400">{EXTRA_TITLE[g as LayerKey]}</span>}
                  {xs.map((x) => <span key={x.label} style={{ color: x.color }}>{x.label} <b>{x.value}</b></span>)}
                  {live && g !== "_" && live.canHide(g as LegendKey) && <EyeButton hidden={live.isHidden(g as LegendKey)} name={LAYER_LABEL[g as LayerKey] ?? g} onClick={() => live.onToggleVisible(g as LegendKey)} testid={`legend-eye-${g}`} />}
                  {g !== "_" && onSettings && hasSettings(g as LegendKey) && <button type="button" aria-label={`Cài đặt ${LAYER_LABEL[g as LayerKey] ?? g}`} title="Tham số" onClick={() => onSettings(g as LegendKey)} data-testid={`legend-settings-${g}`}><Settings2 className="w-3 h-3" /></button>}
                  {g !== "_" && <button type="button" aria-label={`Tắt ${LAYER_LABEL[g as LayerKey] ?? g}`} title="Tắt lớp" onClick={() => onClosePane(g as LegendKey)}><X className="w-3 h-3" /></button>}
                </span>
              ))}
            </span>
          )}
          {hidden > 0 && <span className="ws-chip-warn" title="Lớp phủ giới hạn số nhãn để không chồng chữ — phóng to hoặc tắt bớt lớp để xem thêm" data-testid="labels-hidden">+{hidden} nhãn ẩn</span>}
        </div>
      )}
      {b && paneStatus && panes.filter((p) => p.kind !== "price" && !(maxed && maxed !== p.kind) && p.height >= 60).map((p) => {
        const text = paneStatus[p.kind]?.(b.index);
        return text ? <div key={`st-${p.kind}`} className="ws-pane-status" style={{ top: p.top + 22 }} data-testid={`pane-status-${p.kind}`}>{text}</div> : null;
      })}
      {panes.filter((p) => p.kind !== "price").map((p, i, subs) => (maxed && maxed !== p.kind) ? null : (
        <div key={`${p.kind}-${p.index}`} className={`ws-pane-title${live ? " ws-pane-title-live" : ""}${live?.isHidden(paneKey(p.kind as Exclude<PaneKind, "price">)) ? " is-hidden" : ""}`} style={{ top: p.top + 4, ...(p.fit && p.height >= 45 && (tv?.pricePaneSize().width ?? 0) >= 560 ? { left: 88 } : {}) }} data-testid={`pane-title-${p.kind}`}
          onMouseEnter={live ? () => live.onHover(paneKey(p.kind as Exclude<PaneKind, "price">)) : undefined} onMouseLeave={live ? () => live.onHover(null) : undefined}
          onDoubleClick={live && onSettings && hasSettings(paneKey(p.kind as Exclude<PaneKind, "price">)) ? () => onSettings(paneKey(p.kind as Exclude<PaneKind, "price">)) : undefined}>
          {/* T-308: làn đã có tên vẽ sẵn, nên nút đứng sau tên. Pane thu gọn không vẽ làn thì ghi tên ở đây. */}
          {!(p.fit && p.height >= 45) && <span>{p.fit ? "Thời điểm và sự kiện" : paneTitle[p.kind] ?? PANE_TITLE[p.kind as BasePane] ?? p.kind}</span>}
          {b && paneValue?.(p.kind, b.index) && <b className="text-slate-100" title={paneValue(p.kind, b.index) ?? undefined} data-testid={`pane-value-${p.kind}`}>{paneValue(p.kind, b.index)}</b>}
          {/* TA-T1: ghi chú dữ liệu (nguồn / giới hạn) thu vào ⓘ — chú giải chỉ còn tên, tham số, giá trị */}
          {paneNotes[p.kind] && <span className="ws-pane-note" title={paneNotes[p.kind]} aria-label={paneNotes[p.kind]} data-testid={`pane-note-${p.kind}`}><Info className="w-3 h-3" /></span>}
          {live?.canHide(paneKey(p.kind as Exclude<PaneKind, "price">)) && <EyeButton hidden={live.isHidden(paneKey(p.kind as Exclude<PaneKind, "price">))} name={(paneTitle[p.kind] ?? PANE_TITLE[p.kind as BasePane] ?? p.kind)} onClick={() => live.onToggleVisible(paneKey(p.kind as Exclude<PaneKind, "price">))} testid={`pane-eye-${p.kind}`} />}
          {onSettings && hasSettings(paneKey(p.kind as Exclude<PaneKind, "price">)) && <button type="button" aria-label={`Cài đặt ${(paneTitle[p.kind] ?? PANE_TITLE[p.kind as BasePane] ?? p.kind)}`} title="Tham số" onClick={() => onSettings(paneKey(p.kind as Exclude<PaneKind, "price">))} data-testid={`pane-settings-${p.kind}`}><Settings2 className="w-3 h-3" /></button>}
          {paneTools && <PaneToolButtons kind={p.kind} first={i === 0} last={i === subs.length - 1} fit={p.fit} tools={paneTools} name={(paneTitle[p.kind] ?? PANE_TITLE[p.kind as BasePane] ?? p.kind)} />}
          <button type="button" aria-label={`Đóng pane ${(paneTitle[p.kind] ?? PANE_TITLE[p.kind as BasePane] ?? p.kind)}`} onClick={() => onClosePane(paneKey(p.kind as Exclude<PaneKind, "price">))}><X className="w-3 h-3" /></button>
        </div>
      ))}
    </>
  );
}

/** C3: nút pane như TradingView — lên / xuống, phóng to / khôi phục, thu gọn / mở. */
function PaneToolButtons({ kind, first, last, fit, tools, name }: { kind: PaneKind; first: boolean; last: boolean; /** Pane có chiều cao vừa nội dung: không có nút phóng to. */ fit?: boolean; tools: NonNullable<Parameters<typeof ChartLegend>[0]["paneTools"]>; name: string }) {
  const isMax = tools.max === kind, isCol = tools.collapsed.includes(kind);
  return (
    <>
      <button type="button" disabled={first} aria-label={`Đưa ${name} lên`} title="Lên" onClick={() => tools.onMove(kind, -1)} data-testid={`pane-up-${kind}`}><ChevronUp className="w-3 h-3" /></button>
      <button type="button" disabled={last} aria-label={`Đưa ${name} xuống`} title="Xuống" onClick={() => tools.onMove(kind, 1)} data-testid={`pane-down-${kind}`}><ChevronDown className="w-3 h-3" /></button>
      {!fit && <button type="button" aria-pressed={isMax} aria-label={`${isMax ? "Khôi phục" : "Phóng to"} ${name}`} title={isMax ? "Khôi phục" : "Phóng to"} onClick={() => tools.onToggleMax(kind)} data-testid={`pane-max-${kind}`}>
        {isMax ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}</button>}
      <button type="button" aria-pressed={isCol} aria-label={`${isCol ? "Mở" : "Thu gọn"} ${name}`} title={isCol ? "Mở" : "Thu gọn"} onClick={() => tools.onToggleCollapse(kind)} data-testid={`pane-collapse-${kind}`}>
        {isCol ? <Plus className="w-3 h-3" /> : <Minus className="w-3 h-3" />}</button>
    </>
  );
}

/** C2: nút 👁 như TradingView — ẩn đường nhưng giữ lớp (giá trị chú giải vẫn đọc được, mờ đi). */
function EyeButton({ hidden, name, onClick, testid }: { hidden: boolean; name: string; onClick: () => void; testid: string }) {
  return (
    <button type="button" aria-pressed={hidden} aria-label={`${hidden ? "Hiện" : "Ẩn"} ${name}`} title={hidden ? "Hiện" : "Ẩn"} onClick={onClick} data-testid={testid}>
      {hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
    </button>
  );
}

/** Gom các giá trị phủ giá theo lớp (giữ thứ tự xuất hiện); giá trị không có lớp vào nhóm "_". */
function groupExtras(xs: { label: string; color: string; value: string; group?: LegendKey }[]): [string, typeof xs][] {
  const m = new Map<string, typeof xs>();
  for (const x of xs) { const g = x.group ?? "_"; if (!m.has(g)) m.set(g, []); m.get(g)!.push(x); }
  return [...m.entries()];
}
