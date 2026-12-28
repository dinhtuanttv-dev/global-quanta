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
import { ZONE_PROOF, pastDividends, pctText, readZone, sectorLine, type PriceZone, type SectorContext } from "../../../../lib/ta-command-center/timeEvents/extras";
import { fetchMarketJson } from "../../../../services/marketDataClient";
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

export interface TimeEventsPanelProps { ticker: string; exchange: string | null; isIndex: boolean; /** Nến ngày. */ daily: OhlcvBar[]; /** Nến đang vẽ trên chart. */ chartBars: OhlcvBar[]; timeframe: string; now: number; tv: TVChartManager | null; compact: boolean; onRoom: (bars: number) => void; onClose: () => void;
  /** T-293 (cờ taTimeContext): dải ngành + thẻ lịch sử. */ context?: boolean; /** T-294 (cờ taTimeZone): vùng giá THĂM DÒ. */ zone?: boolean; /** Nến ngày VN-Index, cho thẻ lịch sử. */ bench?: OhlcvBar[] | null; /** Chuỗi giá đã điều chỉnh cộng dồn. */ adjusted?: boolean }

export default function TimeEventsPanel({ ticker, exchange, isIndex, daily, chartBars, timeframe, now, tv, compact, onRoom, onClose, context = false, zone = false, bench = null, adjusted = false }: TimeEventsPanelProps) {
  const [store, setStore] = useState<Store>(readStore), [hover, setHover] = useState<string | null>(null), [pin, setPin] = useState<string | null>(null), [stopText, setStopText] = useState(""), [card, setCard] = useState(false);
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
  const once = { revalidateOnFocus: false, dedupingInterval: 10 * 60_000, shouldRetryOnError: false };
  const sec = useSWR<SectorContext>(context && !isIndex && gateway.enabled ? `ticker-sector:${ticker}` : null, () => fetchMarketJson(`/api/market/ticker-sector/${encodeURIComponent(ticker)}`), once).data ?? null;
  const pz = useSWR<PriceZone>(zone && !isIndex && gateway.enabled ? `price-zone:${ticker}:${today}` : null, () => fetchMarketJson(`/api/elite/price-zone/${encodeURIComponent(ticker)}`), once);
  const lastBar = daily[daily.length - 1], live = lastBar?.date.slice(0, 10) === today ? lastBar.close : null, sector = sec?.ticker === ticker ? sec : null;
  const zr = useMemo(() => (zone && adjusted && mode === "entry" ? readZone(m, pz.data ?? null, live) : null), [zone, adjusted, mode, m, pz.data, live]);
  const bx = zr?.box ?? null, boxKey = bx ? `${bx.lo}|${bx.hi}|${bx.pivot}|${bx.stop}` : "";
  const extra = useMemo(() => ({ sector: sector?.sector && !sector.hidden && sector.dataAsOf && store.sector ? { name: sector.sector.name, asOf: sector.dataAsOf, zones: sector.zones } : null, zone: bx }), [sector, store.sector, boxKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const lanes = useMemo(() => (tf && dates.length ? buildLanes(m, dates, tf, { mode, sel, buy, compact }, extra) : null), [m, dates, tf, mode, sel, buy, compact, extra]);
  useEffect(() => { tv?.setTimeLanes(lanes); }, [tv, lanes]);
  useEffect(() => () => tv?.setTimeLanes(null), [tv]);
  const room = lanes ? Math.min(lanes.room, compact ? 16 : 40) : 0;
  useEffect(() => { onRoom(room); }, [room, onRoom]);
  useEffect(() => () => onRoom(0), [onRoom]);
  // Chart mặc định xem 250 nến: các mốc cách nhau vài phiên dồn thành một vệt. Lần đầu có làn cho mỗi mã và khung thì đưa về khoảng gần; sau đó người dùng tự kéo, phóng.
  const near = useCallback(() => tv?.showNear(compact ? 26 : 58, room), [tv, compact, room]);
  const ready = Boolean(lanes && !m.missing.corp && !m.missing.earnings), viewKey = `${ticker}|${tf}`, seen = useRef("");
  useEffect(() => { if (!ready || !tv || seen.current === viewKey) return; const id = requestAnimationFrame(() => { seen.current = viewKey; near(); }); return () => cancelAnimationFrame(id); }, [ready, tv, viewKey, near]);
  useEffect(() => { setPin(null); setHover(null); setCard(false); setStopText(store.lots[ticker]?.stop?.toLocaleString("vi-VN") ?? ""); }, [ticker]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!tv || tf !== "D" || mode !== "entry") return; return tv.onSession((d, picked) => { if (picked) setPin((p) => (p === d ? null : d)); else if (!compact) setHover(d); }); }, [tv, tf, mode, compact]);

  const last = useMemo(() => { for (let i = daily.length - 1; i >= 0; i--) if (daily[i].date < today || (daily[i].date === today && minute >= 900)) return { date: daily[i].date, close: daily[i].close }; return null; }, [daily, today, minute >= 900]); // eslint-disable-line react-hooks/exhaustive-deps
  const read = mode === "hold" && lot ? readLot(m, lot, last) : mode === "hold" ? null : readEntry(m, sel ?? m.next), list = useMemo(() => upcoming(m), [m]);
  const days = useMemo(() => { const out = daily.slice(-60).map((b) => b.date.slice(0, 10)).reverse(); if (m.next === today && out[0] !== today) out.unshift(today); if (lot && !out.includes(lot.buy)) out.push(lot.buy); return out; }, [daily, m.next, today, lot]);
  const past = useMemo(() => (context && adjusted && bench?.length ? pastDividends(m, daily, bench) : []), [context, adjusted, bench, m, daily]), top = Math.max(0.04, ...past.flatMap((p) => [Math.abs(p.pre ?? 0), Math.abs(p.post ?? 0)]));
  const showZone = zr && (!sel || sel === m.next) ? zr : null;
  const setLot = (p: { buy?: string; stop?: number | null }) => save((s) => { const old = s.lots[ticker], b = p.buy ?? old?.buy; if (!b) return s; return { ...s, lots: { ...s.lots, [ticker]: { buy: b, stop: p.stop !== undefined ? p.stop : old?.stop ?? null, setAt: p.stop !== undefined ? today : old?.setAt ?? today } } }; });
  const who = (k: Store["mode"], t: string) => <button type="button" className="ws-btn" aria-pressed={mode === k} onClick={() => save((s) => ({ ...s, mode: k }))} data-te-mode={k}>{t}</button>;

  return (
    <section className="ws-timeev" aria-label={`Thời điểm và sự kiện ${ticker}`} data-testid="time-events">
      <header className="tev-head">
        <h3>Thời điểm và sự kiện</h3>
        {!isIndex && showZone && <span className="tev-chip" data-tone={showZone.chip.tone} data-testid="time-events-zone">{showZone.chip.text}</span>}
        {!isIndex && read?.chips.map((c) => <span key={c.text} className="tev-chip" data-tone={c.tone}>{c.text}</span>)}
        <span className="tev-gap" />
        {!isIndex && <span role="group" aria-label="Bạn đang" className="tev-seg">{who("entry", "Chưa có hàng")}{who("hold", "Đang giữ")}</span>}
        <button type="button" className="ws-btn tev-x" onClick={onClose} aria-label="Đóng Thời điểm và sự kiện" title="Đóng" data-testid="time-events-close"><X className="w-3.5 h-3.5" /></button>
      </header>
      {isIndex ? <p className="tev-say">Chỉ số không có quyền, KQKD và T+2. Mở một cổ phiếu để dùng chỉ báo này.</p> : (<>
        <p className="tev-say" aria-live={sel ? "off" : "polite"} data-testid="time-events-say">
          {read ? <>{read.main} {read.note && <span>{read.note}</span>}{showZone && <span> {showZone.note}</span>}{zone && adjusted && mode === "entry" && pz.error && !pz.data && <span> Không tải được vùng giá.</span>}</> : "Nhập ngày mua để biết hàng về lúc nào và phiên nào cần quyết."}
          {corp.error && !events && <button type="button" className="ws-btn tev-retry" onClick={corp.retry}>Thử lại</button>}
        </p>
        {mode === "hold" && <div className="tev-lot">
          <label>Ngày mua <select value={lot?.buy ?? ""} onChange={(e) => setLot({ buy: e.target.value })} data-testid="time-events-buy"><option value="" disabled>Chọn phiên</option>{days.map((d) => <option key={d} value={d}>{day(d)}{d.slice(0, 4) !== today.slice(0, 4) ? `/${d.slice(0, 4)}` : ""}</option>)}</select></label>
          <label>Mức sai <input inputMode="decimal" placeholder="chưa đặt" value={stopText} disabled={!lot} onChange={(e) => { setStopText(e.target.value); const v = parsePrice(e.target.value); if (v != null || !e.target.value.trim()) setLot({ stop: v }); }} aria-invalid={stopText.trim() !== "" && parsePrice(stopText) == null} data-testid="time-events-stop" /></label>
          {lot && <button type="button" className="ws-btn" onClick={() => { setStopText(""); save((s) => { const { [ticker]: _gone, ...rest } = s.lots; return { ...s, lots: rest }; }); }}>Xoá lô</button>}
          <span>Chỉ lưu trên trình duyệt này.</span>
        </div>}
        {list.length > 0 && <ul className="tev-next" aria-label="Các mốc sắp tới" data-testid="time-events-next">{list.map((u) => <li key={u.key} data-est={u.est || undefined}><b>{u.title}</b> {u.sub}</li>)}</ul>}
        {context && <div className="tev-ctx">
          {sector && <p data-testid="time-events-sector">{sectorLine(sector)}{!sector.hidden && sector.sector && <button type="button" className="ws-btn tev-retry" onClick={() => save((s) => ({ ...s, sector: !s.sector }))}>{store.sector ? "Ẩn dải ngành" : "Hiện dải ngành"}</button>}</p>}
          {past.length > 0 && <button type="button" className="ws-btn tev-retry" aria-expanded={card} onClick={() => setCard((v) => !v)} data-testid="time-events-history">{card ? "Đóng" : "Mở"} {past.length} đợt cổ tức trước</button>}
        </div>}
        {card && past.length > 0 && <div className="tev-card" data-testid="time-events-card">
          {([["Từ sau công bố tới phiên cuối còn quyền", "pre"], ["Giữ thêm 5 phiên qua GDKHQ", "post"]] as const).map(([title, k]) => <div key={k}><h4>{title}</h4>
            {past.map((p) => { const v = p[k]; return <div className="tev-row" key={p.ex}><span>{day(p.ex)}/{p.ex.slice(2, 4)}</span><i aria-hidden="true">{v != null && <u data-neg={v < 0 || undefined} style={{ width: `${(Math.abs(v) / top) * 50}%` }} />}</i><span>{pctText(v)}</span></div>; })}</div>)}
          <p>So với VN-Index, chưa trừ phí và thuế. {past.length} đợt cổ tức tiền có đủ giá trong chuỗi đã tải{past.length < 8 ? ", dưới 8 đợt nên không tính trung bình hay tỷ lệ thắng" : ", vẫn quá ít để kết luận"}. Đây là quá khứ của từng đợt, không phải dự báo.</p>
        </div>}
        {showZone?.box && <p className="tev-foot">{ZONE_PROOF}</p>}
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
