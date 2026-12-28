"use client";
// T-306 / T-307 (cờ taTimeOnchart) — chỉ báo "Thời điểm và sự kiện" không còn bảng dưới chart: một câu ngắn ở hàng ngày của pane làn, bấm vào thì mở thẻ (máy tính: dưới chart,
// điện thoại: tấm trượt từ đáy). Thẻ mặc định đóng và không nhớ trạng thái mở. Đặc tả: docs/ta-thoi-diem-su-kien/04_BO_BANG.md.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Ellipsis, X } from "lucide-react";
import { footOf } from "../../../../lib/ta-command-center/timeEvents/lanes";
import { fitSay, type Say } from "../../../../lib/ta-command-center/timeEvents/say";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";

export type Tab = "session" | "events" | "lot" | "context" | "more";
const TABS: readonly [Tab, string][] = [["session", "Phiên"], ["events", "Mốc"], ["lot", "Lô"], ["context", "Bối cảnh"]];
const LEGEND: readonly [string, string][] = [["ok", "Mua phiên này thì hàng về kịp để bán trước ngày quyền"], ["late", "Không kịp bán trước ngày quyền"], ["none", "Không có mốc quyền"], ["held", "Lô đang giữ, phần chưa bán được"], ["share", "Cổ phiếu mới, chưa giao dịch"], ["kq", "Kết quả kinh doanh, ngày ước tính"], ["zone", "Vùng giá thăm dò, đã kiểm và không đạt"]];
export const ColorLegend = () => <ul className="tev2-leg">{LEGEND.map(([k, t]) => <li key={k}><i data-k={k} aria-hidden="true" />{t}</li>)}</ul>;

/** Chỗ đặt câu: hàng ngày của pane làn. Không có làn, pane đang gập hay quá thấp thì đặt ở đáy pane giá. */
function usePlace(tv: TVChartManager | null, stage: HTMLElement | null, rows: number, layoutKey: string) {
  const [place, setPlace] = useState({ inLanes: false, top: 0, bottom: 0, width: 0 });
  useEffect(() => {
    if (!tv || !stage) return;
    const read = () => { const all = tv.paneLayout(), l = rows ? all.find((x) => x.kind === "timeEvents") : undefined, inLanes = Boolean(l && footOf(l.height, rows, true)), p = inLanes ? l! : all[0]; if (!p) return; const n = { inLanes, top: p.top, bottom: p.top + p.height, width: tv.pricePaneSize().width }; setPlace((c) => (JSON.stringify(c) === JSON.stringify(n) ? c : n)); };
    // Thư viện dựng bố cục pane sau vài khung hình: đọc lại vài lần, như ChartLegend.
    const ts = new Set<number>(), again = (...ms: number[]) => ms.forEach((k) => { const id = window.setTimeout(() => { ts.delete(id); read(); }, k); ts.add(id); });
    const up = () => again(0, 350); again(0, 60, 250, 800); window.addEventListener("pointerup", up); const off = tv.onPaneLayout?.(read);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => again(0, 250)); ro?.observe(stage);
    return () => { ts.forEach((id) => window.clearTimeout(id)); window.removeEventListener("pointerup", up); off?.(); ro?.disconnect(); };
  }, [tv, stage, rows, layoutKey]);
  return place;
}
let ruler: CanvasRenderingContext2D | null | undefined;
const textWidth = (t: string) => { if (ruler === undefined) ruler = document.createElement("canvas").getContext("2d"); if (!ruler) return t.length * 6.5; ruler.font = "600 12px Outfit, Inter, sans-serif"; return ruler.measureText(t).width; };

export interface OnChartProps {
  tv: TVChartManager | null; stage: HTMLElement | null; layoutKey: string; compact: boolean; ticker: string; /** Số làn đang vẽ; 0 = không có làn. */ rows: number;
  say: Say; /** Đang rê: không đọc câu cho trình đọc màn hình. */ hovering: boolean; tab: Tab | null; onTab: (t: Tab | null) => void; /** Mục mở khi bấm câu. */ first: Tab; /** Chỉ số: chỉ có mục Cài đặt. */ bare: boolean;
  /** Mép phải của câu (px), để nhãn ngày nhường chỗ. */ onClear: (px: number) => void; openRef: MutableRefObject<boolean>; children: ReactNode;
}
export default function OnChart({ tv, stage, layoutKey, compact, ticker, rows, say, hovering, tab, onTab, first, bare, onClear, openRef, children }: OnChartProps) {
  const place = usePlace(tv, stage, rows, layoutKey), btn = useRef<HTMLButtonElement | null>(null), card = useRef<HTMLDivElement | null>(null), [full, setFull] = useState<Element | null>(null), [kb, setKb] = useState(0);
  const { inLanes } = place, text = useMemo(() => fitSay(say, place.width ? place.width * (compact ? 0.8 : 0.66) - 46 : 1e9, textWidth), [say, place.width, compact]);
  useLayoutEffect(() => { const b = btn.current; onClear(inLanes && b ? b.offsetLeft + b.offsetWidth : 0); }, [text, inLanes, onClear]);
  const open = tab !== null; useEffect(() => { openRef.current = open; return () => { openRef.current = false; }; }, [open, openRef]);
  useEffect(() => { const f = () => setFull(document.fullscreenElement); f(); document.addEventListener("fullscreenchange", f); return () => document.removeEventListener("fullscreenchange", f); }, []);
  const close = useCallback(() => { onTab(null); btn.current?.focus({ preventScroll: true }); }, [onTab]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    // Bấm ra ngoài chart thì đóng thẻ, không bỏ ghim. Bấm trên chart để hỏi phiên khác thì thẻ ở lại.
    const out = (e: PointerEvent) => { const t = e.target as Node; if (!card.current?.contains(t) && !stage?.contains(t)) onTab(null); };
    window.addEventListener("keydown", esc); window.addEventListener("pointerdown", out); return () => { window.removeEventListener("keydown", esc); window.removeEventListener("pointerdown", out); };
  }, [open, close, onTab, stage]);
  // Mở thẻ: máy tính đưa thẻ vào khung nhìn, điện thoại giữ các làn nằm phía trên tấm trượt.
  useEffect(() => { if (!open) return; card.current?.focus({ preventScroll: true }); if (!full) (compact ? btn : card).current?.scrollIntoView?.({ block: compact ? "end" : "nearest" }); }, [open, compact, full]);
  // Bàn phím ảo che đáy màn hình: đẩy tấm trượt lên trên bàn phím.
  useEffect(() => { const v = window.visualViewport; if (!open || !compact || !v) return; const f = () => setKb(Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop))); f(); v.addEventListener("resize", f); v.addEventListener("scroll", f); return () => { v.removeEventListener("resize", f); v.removeEventListener("scroll", f); setKb(0); }; }, [open, compact]);
  if (!stage) return null;
  const say0 = <button ref={btn} type="button" className="tev2-say" data-tone={say.tone} data-place={inLanes ? "lanes" : "price"} style={{ top: Math.max(0, place.bottom - (inLanes ? 22 : 26)) }} aria-expanded={open} aria-live={hovering ? "off" : "polite"} title="Mở chi tiết Thời điểm và sự kiện" onClick={() => onTab(open ? null : first)} data-testid="time-events-say"><i aria-hidden="true" /><span>{text}</span><ChevronDown size={13} aria-hidden="true" /></button>;
  const item = (k: Tab, body: ReactNode, name?: string) => <button key={k} type="button" role="tab" aria-selected={tab === k} aria-label={name} className={name ? "tev2-ic" : undefined} onClick={() => onTab(k)} data-te-tab={k}>{body}</button>;
  const panel = open && <div className="tev2-card" ref={card} tabIndex={-1} role="dialog" aria-label={`Thời điểm và sự kiện ${ticker}`} data-sheet={compact || undefined} data-full={full ? "" : undefined} style={full && !compact ? { bottom: stage.offsetHeight - (inLanes ? place.top : place.bottom - 28) + 6, maxHeight: Math.max(220, (inLanes ? place.top : place.bottom - 28) - 14) } : compact ? { bottom: kb, maxHeight: kb ? `calc(100dvh - ${kb + 60}px)` : undefined } : undefined} data-testid="time-events-card-main">
    <div className="tev2-tabs"><div role="tablist" aria-label="Mục">{!bare && TABS.map(([k, t]) => item(k, t))}{item("more", <Ellipsis size={16} aria-hidden="true" />, "Cài đặt chỉ báo")}</div><button type="button" className="tev2-ic" aria-label="Đóng thẻ" onClick={close} data-testid="time-events-card-close"><X size={16} aria-hidden="true" /></button></div>
    <div className="tev2-body">{children}</div><p className="tev2-foot">Mô tả theo lịch, chưa kiểm định, không phải tín hiệu mua bán.</p>
  </div>;
  return <>{createPortal(say0, stage)}{!compact && panel && createPortal(panel, stage)}{compact && panel && createPortal(<div className="q-ui q-glass ta-glass tev2-wrap">{panel}</div>, full ?? document.body)}</>;
}
