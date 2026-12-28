"use client";
// T-292 (cờ taTimeEvents) — chỉ báo "Thời điểm và sự kiện": ba làn dưới chart giá + một câu đọc. Mọi yêu cầu mạng nằm trong thành phần này nên lớp tắt thì không
// tải, không tính. Rê chuột (máy tính) hoặc chạm (điện thoại) một phiên trên chart để hỏi "mua phiên này thì sao". Mô tả, không phải tín hiệu.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { X } from "lucide-react";
import { useCorpEventsTickerState } from "../../../../hooks/useCorpEvents";
import { useKqkdCalendar } from "../../../../hooks/useKqkd";
import { fetchGatewayHolidays, makeVnTradingCalendar, ruleHolidaySet, type GatewayHolidays } from "../../../../lib/cotuc/vn-trading-calendar";
import { getMarketGateway } from "../../../../config/marketGateway";
import { vnClock } from "../../../../lib/time-center/timeContext";
import { buildLanes, type LaneTf } from "../../../../lib/ta-command-center/timeEvents/lanes";
import { buildTimeEvents, day, parsePrice, readEntry, readLot, upcoming, type SessionCalendar } from "../../../../lib/ta-command-center/timeEvents/model";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { STORE_KEY, parseStore, type Store } from "./store";
import "./timeEvents.css";

/** Lịch phiên: danh sách của Gateway, thiếu thì quy tắc. `guessed` = khoảng có ngày nghỉ chưa được xác nhận. */
export function sessionCalendar(g: GatewayHolidays | null): SessionCalendar {
  const cal = makeVnTradingCalendar(g);
  return { isTradingDay: (n) => cal.isTradingDay(n), guessed: (a, b) => {
    if (g && a >= g.from && b <= g.to) return [...(g.rules ?? [])].some((d) => d >= a && d <= b);
    return [...ruleHolidaySet(Number(a.slice(0, 4)), Number(b.slice(0, 4))).keys()].some((d) => d >= a && d <= b);
  } };
}
const readStore = (): Store => { try { return parseStore(window.localStorage.getItem(STORE_KEY)); } catch { return parseStore(null); } };

export interface TimeEventsPanelProps { ticker: string; exchange: string | null; isIndex: boolean; /** Nến ngày. */ daily: OhlcvBar[]; /** Nến đang vẽ trên chart. */ chartBars: OhlcvBar[]; timeframe: string; now: number; tv: TVChartManager | null; compact: boolean; onRoom: (bars: number) => void; onClose: () => void }

export default function TimeEventsPanel({ ticker, exchange, isIndex, daily, chartBars, timeframe, now, tv, compact, onRoom, onClose }: TimeEventsPanelProps) {
  const [store, setStore] = useState<Store>(readStore), [hover, setHover] = useState<string | null>(null), [pin, setPin] = useState<string | null>(null), [stopText, setStopText] = useState("");
  const save = useCallback((f: (s: Store) => Store) => setStore((s) => { const n = f(s); try { window.localStorage.setItem(STORE_KEY, JSON.stringify(n)); } catch { /* bộ nhớ bị chặn: chỉ mất phần nhớ */ } return n; }), []);
  const clock = vnClock(now), today = clock.date, minute = clock.minute, year = Number(today.slice(0, 4)), gateway = getMarketGateway();
  const corp = useCorpEventsTickerState(isIndex ? null : ticker), kqkd = useKqkdCalendar(!isIndex);
  const hol = useSWR<GatewayHolidays | null>(isIndex || !gateway.enabled ? null : ["time-events-holidays", gateway.baseUrl, year], () => fetchGatewayHolidays(gateway.baseUrl, `${year - 4}-01-01`, `${year + 1}-12-31`), { revalidateOnFocus: false, dedupingInterval: 6 * 3600_000 });
  const cal = useMemo(() => sessionCalendar(hol.data ?? null), [hol.data]);
  // Trong giờ `now` nhảy liên tục; mô hình chỉ phụ thuộc ngày và việc đã qua giờ khớp hay chưa.
  const late = minute >= 900 ? 900 : minute >= 885 ? 885 : 0;
  const events = corp.data?.ticker === ticker ? corp.data.events : null;
  const m = useMemo(() => buildTimeEvents({ ticker, today, minute: late, exchange, events, corpError: corp.error, kqkd: kqkd.data, kqkdError: kqkd.error, cal }), [ticker, today, late, exchange, events, corp.error, kqkd.data, kqkd.error, cal]);

  const tf: LaneTf | null = isIndex ? null : timeframe === "D" ? "D" : timeframe === "W" ? "W" : null, mode = store.mode, lot = store.lots[ticker] ?? null;
  const sel = tf === "D" && mode === "entry" ? pin ?? hover : null, buy = lot?.buy ?? null;
  const dates = useMemo(() => chartBars.map((b) => b.date), [chartBars]);
  const lanes = useMemo(() => (tf && dates.length ? buildLanes(m, dates, tf, { mode, sel, buy, compact }) : null), [m, dates, tf, mode, sel, buy, compact]);
  useEffect(() => { tv?.setTimeLanes(lanes); }, [tv, lanes]);
  useEffect(() => () => tv?.setTimeLanes(null), [tv]);
  const room = lanes ? Math.min(lanes.room, compact ? 16 : 40) : 0;
  useEffect(() => { onRoom(room); }, [room, onRoom]);
  useEffect(() => () => onRoom(0), [onRoom]);
  // Chart mặc định xem 250 nến: các mốc cách nhau vài phiên dồn thành một vệt. Lần đầu có làn cho mỗi mã và khung thì đưa về khoảng gần; sau đó người dùng tự kéo, phóng.
  const near = useCallback(() => tv?.showNear(compact ? 26 : 58, room), [tv, compact, room]);
  const ready = Boolean(lanes && !m.missing.corp && !m.missing.earnings), viewKey = `${ticker}|${tf}`, seen = useRef("");
  useEffect(() => { if (!ready || !tv || seen.current === viewKey) return; const id = requestAnimationFrame(() => { seen.current = viewKey; near(); }); return () => cancelAnimationFrame(id); }, [ready, tv, viewKey, near]);
  useEffect(() => { setPin(null); setHover(null); setStopText(store.lots[ticker]?.stop?.toLocaleString("vi-VN") ?? ""); }, [ticker]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!tv || tf !== "D" || mode !== "entry") return; return tv.onSession((d, picked) => { if (picked) setPin((p) => (p === d ? null : d)); else if (!compact) setHover(d); }); }, [tv, tf, mode, compact]);

  const last = useMemo(() => { for (let i = daily.length - 1; i >= 0; i--) if (daily[i].date < today || (daily[i].date === today && minute >= 900)) return { date: daily[i].date, close: daily[i].close }; return null; }, [daily, today, minute >= 900]); // eslint-disable-line react-hooks/exhaustive-deps
  const read = mode === "hold" && lot ? readLot(m, lot, last) : mode === "hold" ? null : readEntry(m, sel ?? m.next), list = useMemo(() => upcoming(m), [m]);
  const days = useMemo(() => { const out = daily.slice(-60).map((b) => b.date.slice(0, 10)).reverse(); if (m.next === today && out[0] !== today) out.unshift(today); if (lot && !out.includes(lot.buy)) out.push(lot.buy); return out; }, [daily, m.next, today, lot]);
  const setLot = (p: { buy?: string; stop?: number | null }) => save((s) => { const old = s.lots[ticker], b = p.buy ?? old?.buy; if (!b) return s; return { ...s, lots: { ...s.lots, [ticker]: { buy: b, stop: p.stop !== undefined ? p.stop : old?.stop ?? null, setAt: p.stop !== undefined ? today : old?.setAt ?? today } } }; });
  const who = (k: Store["mode"], t: string) => <button type="button" className="ws-btn" aria-pressed={mode === k} onClick={() => save((s) => ({ ...s, mode: k }))} data-te-mode={k}>{t}</button>;

  return (
    <section className="ws-timeev" aria-label={`Thời điểm và sự kiện ${ticker}`} data-testid="time-events">
      <header className="tev-head">
        <h3>Thời điểm và sự kiện</h3>
        {!isIndex && read?.chips.map((c) => <span key={c.text} className="tev-chip" data-tone={c.tone}>{c.text}</span>)}
        <span className="tev-gap" />
        {!isIndex && <span role="group" aria-label="Bạn đang" className="tev-seg">{who("entry", "Chưa có hàng")}{who("hold", "Đang giữ")}</span>}
        <button type="button" className="ws-btn tev-x" onClick={onClose} aria-label="Đóng Thời điểm và sự kiện" title="Đóng" data-testid="time-events-close"><X className="w-3.5 h-3.5" /></button>
      </header>
      {isIndex ? <p className="tev-say">Chỉ số không có quyền, KQKD và T+2. Mở một cổ phiếu để dùng chỉ báo này.</p> : (<>
        <p className="tev-say" aria-live={sel ? "off" : "polite"} data-testid="time-events-say">
          {read ? <>{read.main} {read.note && <span>{read.note}</span>}</> : "Nhập ngày mua để biết hàng về lúc nào và phiên nào cần quyết."}
          {corp.error && !events && <button type="button" className="ws-btn tev-retry" onClick={corp.retry}>Thử lại</button>}
        </p>
        {mode === "hold" && <div className="tev-lot">
          <label>Ngày mua <select value={lot?.buy ?? ""} onChange={(e) => setLot({ buy: e.target.value })} data-testid="time-events-buy"><option value="" disabled>Chọn phiên</option>{days.map((d) => <option key={d} value={d}>{day(d)}{d.slice(0, 4) !== today.slice(0, 4) ? `/${d.slice(0, 4)}` : ""}</option>)}</select></label>
          <label>Mức sai <input inputMode="decimal" placeholder="chưa đặt" value={stopText} disabled={!lot} onChange={(e) => { setStopText(e.target.value); const v = parsePrice(e.target.value); if (v != null || !e.target.value.trim()) setLot({ stop: v }); }} aria-invalid={stopText.trim() !== "" && parsePrice(stopText) == null} data-testid="time-events-stop" /></label>
          {lot && <button type="button" className="ws-btn" onClick={() => { setStopText(""); save((s) => { const { [ticker]: _gone, ...rest } = s.lots; return { ...s, lots: rest }; }); }}>Xoá lô</button>}
          <span>Chỉ lưu trên trình duyệt này.</span>
        </div>}
        {list.length > 0 && <ul className="tev-next" aria-label="Các mốc sắp tới" data-testid="time-events-next">{list.map((u) => <li key={u.key} data-est={u.est || undefined}><b>{u.title}</b> {u.sub}</li>)}</ul>}
        <p className="tev-foot">
          {tf === null ? "Làn sự kiện chỉ vẽ ở khung Ngày và Tuần. " : tf === "D" && mode === "entry" ? (compact ? "Chạm một phiên trên chart để hỏi mua phiên đó. " : "Rê chuột lên một phiên để hỏi mua phiên đó, bấm để giữ lại. ") : ""}
          {lanes && <button type="button" className="ws-btn tev-retry" onClick={near} data-testid="time-events-near">Xem gần</button>}
          {pin && <button type="button" className="ws-btn tev-retry" onClick={() => setPin(null)}>Về phiên {day(m.next)}</button>}
          Mô tả theo lịch, chưa kiểm định, không phải tín hiệu.
        </p>
      </>)}
    </section>
  );
}
