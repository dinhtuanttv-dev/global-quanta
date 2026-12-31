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
import { anchorFor, buildTimeEvents, day, parsePrice, readEntry, readLot, refMoved, shift, stopState, upcoming, type PriceCheck, type SessionCalendar } from "../../../../lib/ta-command-center/timeEvents/model";
import { ZONE_PROOF, pastDividends, pctText, readZone, sectorLine, type PriceZone, type SectorContext } from "../../../../lib/ta-command-center/timeEvents/extras";
import { fetchMarketJson } from "../../../../services/marketDataClient";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { SEASON, buildSeason, seasonLine, tetBreak, type SeasonYear } from "../../../../lib/ta-command-center/timeEvents/season";
import { useElliottHistory } from "../../../../hooks/useElliottHistory";
import { reconcileBasis } from "../../../../lib/time-center/longSeries";
import { shareNote, shareUpcoming, usable, type DilutionDoc } from "../../../../lib/ta-command-center/timeEvents/shares";
import { readPlan, type ToDoc } from "../../../../lib/ta-command-center/timeEvents/plan";
import { useGatewayBuyTimeline } from "../../../../hooks/useGatewayBuyTimeline";
import OnChart, { ColorLegend, type Tab } from "./OnChart";
import { sayEntry, sayLot, type Say } from "../../../../lib/ta-command-center/timeEvents/say";
import { mergeEvents } from "../../../../lib/ta-command-center/timeEvents/sources";
import { STORE_KEY, parseStore, type Store, type Strip } from "./store";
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

/** Dải chấm: mỗi năm một chấm, một màu trung tính; năm gần nhất màu trắng. Chấm trùng chỗ thì xếp lên. */
function YearDots({ years, limit, mid, picked, onPick, title }: { years: SeasonYear[]; limit: number; mid: number | null; picked: SeasonYear | null; onPick: (y: SeasonYear) => void; title: string }) {
  const at = (v: number) => ((Math.max(-limit, Math.min(limit, v)) + limit) / (2 * limit)) * 100, last = years[years.length - 1]?.year, put: [number, number][] = [];
  return <div className="tev-dots" role="group" aria-label={title}>{mid != null && <i style={{ left: `${at(mid)}%` }} aria-hidden="true" />}
    {[...years].sort((a, b) => a.pct - b.pct).map((y) => { const x = at(y.pct); let k = 0; while (k < 2 && put.some(([a, l]) => l === k && Math.abs(a - x) < 2.6)) k++; put.push([x, k]); return <button key={y.year} type="button" style={{ left: `${x}%`, bottom: `${6 + k * 9}px` }} data-last={y.year === last || undefined} aria-pressed={picked === y} aria-label={`${y.year}: ${pctText(y.pct / 100)}`} title={`${y.year}: ${pctText(y.pct / 100)}`} onClick={() => onPick(y)} />; })}
  </div>;
}

export interface TimeEventsPanelProps { ticker: string; exchange: string | null; isIndex: boolean; /** Nến ngày. */ daily: OhlcvBar[]; /** Nến đang vẽ trên chart. */ chartBars: OhlcvBar[]; timeframe: string; now: number; tv: TVChartManager | null; compact: boolean; onRoom: (bars: number) => void; onClose: () => void;
  /** T-293 (cờ taTimeContext): dải ngành + thẻ lịch sử. */ context?: boolean; /** T-294 (cờ taTimeZone): vùng giá THĂM DÒ. */ zone?: boolean; /** Nến ngày VN-Index, cho thẻ lịch sử. */ bench?: OhlcvBar[] | null; /** Chuỗi giá đã điều chỉnh cộng dồn. */ adjusted?: boolean; /** T-297 (cờ taTimeSeason): dải Mùa vụ, thẻ từng năm, vạch nghỉ Tết. */ season?: boolean;
  /** T-302 (cờ dilutionV2): cổ phiếu mới trên làn "Quyền và tiền". */ shares?: boolean; /** T-303 (cờ taTimePlan): Timeline điểm mua trên làn "Nếu mua phiên này". */ plan?: boolean;
  /** T-306/T-307 (cờ taTimeOnchart): bỏ bảng, câu và thẻ nằm trên chart. `stage` = khung chứa chart. */ onChart?: boolean; stage?: HTMLElement | null; layoutKey?: string; /** Đang vẽ hình: bấm chart không ghim phiên. */ drawing?: boolean;
  /** T-312 (cờ taTimeRefine, cần onChart): kiểm gốc giá, câu ngắn, % cổ tức, hạn mua cuối, lịch quyền tự hỏi lại. */ refine?: boolean; /** T-314 (cờ taTimeSources, cần refine): quyền mới chỉ CafeF có, tin công bố trong ngày, nhãn cảnh báo. */ sources?: boolean; /** Loại chuỗi giá đang vẽ. */ basis?: string | null; /** Giá tham chiếu trên bảng giá. */ refPrice?: number | null }

export default function TimeEventsPanel({ ticker, exchange, isIndex, daily, chartBars, timeframe, now, tv, compact, onRoom, onClose, context = false, zone = false, bench = null, adjusted = false, season = false, shares = false, plan = false, onChart = false, stage = null, layoutKey = "", drawing = false, refine = false, sources = false, basis = null, refPrice = null }: TimeEventsPanelProps) {
  const fix = refine && onChart, src = fix && sources;
  const [store, setStore] = useState<Store>(readStore), [hover, setHover] = useState<string | null>(null), [pin, setPin] = useState<string | null>(null), [stopText, setStopText] = useState(""), [card, setCard] = useState<"" | "past" | "years">(""), [dot, setDot] = useState<SeasonYear | null>(null), [far, setFar] = useState(false), [tab, setTab] = useState<Tab | null>(null), [clear, setClear] = useState(0), openRef = useRef(false), drew = useRef(0);
  // Nét vẽ xong ở lần bấm cuối thì chart vẫn nhận cú bấm đó: chừa 400 ms sau khi thôi vẽ.
  useEffect(() => { if (!drawing) return; drew.current = Infinity; return () => { drew.current = Date.now() + 400; }; }, [drawing]);
  const save = useCallback((f: (s: Store) => Store) => setStore((s) => { const n = f(s); try { window.localStorage.setItem(STORE_KEY, JSON.stringify(n)); } catch { /* bộ nhớ bị chặn: chỉ mất phần nhớ */ } return n; }), []);
  const clock = vnClock(now), today = clock.date, minute = clock.minute, year = Number(today.slice(0, 4)), gateway = getMarketGateway();
  const corp = useCorpEventsTickerState(isIndex ? null : ticker, fix), kqkd = useKqkdCalendar(!isIndex);
  const hol = useSWR<GatewayHolidays | null>(isIndex || !gateway.enabled ? null : ["time-events-holidays", gateway.baseUrl, year], () => fetchGatewayHolidays(gateway.baseUrl, `${year - 4}-01-01`, `${year + 1}-12-31`), { revalidateOnFocus: false, dedupingInterval: 6 * 3600_000 });
  const cal = useMemo(() => sessionCalendar(hol.data ?? null), [hol.data]);
  // Trong giờ `now` nhảy liên tục; mô hình chỉ phụ thuộc ngày và việc đã qua giờ khớp hay chưa.
  const late = minute >= 900 ? 900 : minute >= 885 ? 885 : minute >= 780 ? 780 : 0, traded = daily[daily.length - 1]?.date.slice(0, 10) ?? null;
  const mine = corp.data?.ticker === ticker ? corp.data : null, extraEv = src ? mine?.more : undefined, events = useMemo(() => (mine ? mergeEvents(ticker, mine.events, extraEv) : null), [mine, extraEv, ticker]);
  const m = useMemo(() => buildTimeEvents({ ticker, today, minute: late, exchange, traded, events, corpError: corp.error, kqkd: kqkd.data, kqkdError: kqkd.error, cal, refine: fix, sources: src }), [ticker, today, late, exchange, traded, events, corp.error, kqkd.data, kqkd.error, cal, fix, src]);
  // Kho nạp bốn lượt mỗi ngày, cách nhau tối đa khoảng 10 giờ 30; quá 12 giờ là đã lỡ lượt.
  const loaded = fix && events ? Date.parse(extraEv?.at ?? corp.data?.fetchedAt ?? "") : NaN, stale = now - loaded > 12 * 3600_000, loadedAt = Number.isFinite(loaded) ? vnClock(loaded) : null;

  const tf: LaneTf | null = isIndex ? null : timeframe === "D" ? "D" : timeframe === "W" ? "W" : null, mode = store.mode, lot = store.lots[ticker] ?? null;
  const sel = tf === "D" && mode === "entry" ? pin ?? hover : null, buy = lot?.buy ?? null;
  const dates = useMemo(() => chartBars.map((b) => b.date), [chartBars]);
  const once = { revalidateOnFocus: false, dedupingInterval: 10 * 60_000, shouldRetryOnError: false };
  const sec = useSWR<SectorContext>(context && !isIndex && gateway.enabled ? `ticker-sector:${ticker}` : null, () => fetchMarketJson(`/api/market/ticker-sector/${encodeURIComponent(ticker)}`), once).data ?? null;
  const pz = useSWR<PriceZone>(zone && !isIndex && gateway.enabled ? `price-zone:${ticker}:${today}` : null, () => fetchMarketJson(`/api/elite/price-zone/${encodeURIComponent(ticker)}`), once);
  const lastBar = daily[daily.length - 1], live = lastBar?.date.slice(0, 10) === today ? lastBar.close : null, sector = sec?.ticker === ticker ? sec : null;
  const zr = useMemo(() => (zone && adjusted && mode === "entry" ? readZone(m, pz.data ?? null, live) : null), [zone, adjusted, mode, m, pz.data, live]);
  const bx = zr?.box ?? null, boxKey = bx ? `${bx.lo}|${bx.hi}|${bx.pivot}|${bx.stop}` : "";
  // Mùa vụ: chỉ tải lịch sử dài khi đang chọn dải này. Hai nguồn giá không khớp thì không tính (cùng phép đối chiếu với khối E của bảng Thời gian).
  const strip: Strip = store.strip === "season" && !season ? "sector" : store.strip, wantSeason = season && strip === "season" && !isIndex;
  const hist = useElliottHistory(wantSeason ? ticker : null, "D"), long = wantSeason && hist.data?.symbol === ticker ? hist.data.bars : null, first = dates[0]?.slice(0, 10) ?? today;
  const basisOk = useMemo(() => { if (!long) return false; const cut = (b: readonly OhlcvBar[]) => b.filter((x) => x.date.slice(0, 10) < today).map((x) => ({ ...x, date: x.date.slice(0, 10) })); return reconcileBasis(cut(daily) as never, cut(long) as never).status !== "mismatch"; }, [long, daily, today]);
  const sea = useMemo(() => (long && basisOk ? buildSeason(long, today, first, cal, hol.data?.from ?? today) : null), [long, basisOk, today, first, cal, hol.data]);
  const tet = useMemo(() => (season ? tetBreak(cal, today) : null), [season, cal, today]);
  // Cổ phiếu mới và Timeline: tắt cờ thì không hỏi mạng.
  const dil = useSWR<DilutionDoc>(shares && !isIndex && gateway.enabled ? `dilution-issues:${ticker}:${today}` : null, () => fetchMarketJson(`/api/elite/dilution/${encodeURIComponent(ticker)}`), once).data;
  const issues = useMemo(() => usable(dil, ticker), [dil, ticker]), planOn = plan && !isIndex && mode === "entry";
  const buyTl = useGatewayBuyTimeline(planOn), to = useSWR<ToDoc>(planOn && gateway.enabled ? `div-runup:${ticker}` : null, () => fetchMarketJson(`/api/corp-events/to/ticker/${encodeURIComponent(ticker)}`), once).data;
  const pr = useMemo(() => (planOn && buyTl.data ? readPlan(m, buyTl.data.rows, to?.ticker === ticker ? to.events ?? [] : [], compact) : null), [planOn, buyTl.data, to, m, ticker, compact]);
  const rail = tf === "D" ? pr?.rail ?? (far ? pr?.far ?? null : null) : null, lines = store.lines;
  // T-312: chỉ tin giá tham chiếu từ 09:15 của ngày có phiên, lúc bảng giá chắc chắn đã sang phiên mới.
  const ref = fix && minute >= 555 && cal.isTradingDay(Date.parse(`${today}T00:00:00Z`) / 864e5) ? refPrice : null;
  const check = useMemo<PriceCheck | null>(() => (fix ? { basis, bars: daily, ref, exchange, issues } : null), [fix, basis, daily, ref, exchange, issues]);
  const state = fix && lot && !m.missing.corp?.startsWith("Đang tải") ? stopState(m, lot, check)?.kind : null, old = state === "passed" || state === "moved";
  const v2 = useMemo(() => (onChart ? { clear, stop: lot?.stop ?? null, ...(old ? { old } : {}) } : null), [onChart, clear, lot?.stop, old]);
  const price = fix ? lastBar?.close ?? null : null;
  const extra = useMemo(() => ({ ...(fix ? { price, stale } : {}), v2, lines, issues, rail, season: sea?.cells ?? null, tet, sector: sector?.sector && !sector.hidden && sector.dataAsOf && strip === "sector" ? { name: sector.sector.name, state: sector.state, asOf: sector.dataAsOf, zones: sector.zones } : null, zone: bx }), [sector, strip, boxKey, sea, tet, lines, issues, rail, v2, fix, price, stale]); // eslint-disable-line react-hooks/exhaustive-deps
  const lanes = useMemo(() => (tf && dates.length ? buildLanes(m, dates, tf, { mode, sel, buy, compact, pinned: pin !== null }, extra) : null), [m, dates, tf, mode, sel, buy, compact, extra, pin]);
  useEffect(() => { tv?.setTimeLanes(lanes); }, [tv, lanes]);
  useEffect(() => () => tv?.setTimeLanes(null), [tv]);
  const room = lanes ? Math.min(lanes.room, compact && !(far && rail) ? 16 : 40) : 0;
  useEffect(() => { onRoom(room); }, [room, onRoom]);
  useEffect(() => () => onRoom(0), [onRoom]);
  // Chart mặc định xem 250 nến: các mốc cách nhau vài phiên dồn thành một vệt. Lần đầu có làn cho mỗi mã và khung thì đưa về khoảng gần; sau đó người dùng tự kéo, phóng.
  const near = useCallback(() => tv?.showNear(compact ? (room > 16 ? 12 : 26) : 58, room), [tv, compact, room]);
  const ready = Boolean(lanes && !m.missing.corp && !m.missing.earnings), viewKey = `${ticker}|${tf}`, seen = useRef("");
  useEffect(() => { if (!ready || !tv || seen.current === viewKey) return; const id = requestAnimationFrame(() => { seen.current = viewKey; near(); }); return () => cancelAnimationFrame(id); }, [ready, tv, viewKey, near]);
  useEffect(() => { setCard(""); setDot(null); setStopText(store.lots[ticker]?.stop?.toLocaleString("vi-VN") ?? ""); }, [ticker]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPin(null); setHover(null); setFar(false); }, [ticker, tf, mode]);
  useEffect(() => { setTab(null); }, [ticker]);
  // Bấm "Xem" khung Timeline còn xa: chừa thêm chỗ rồi mới đưa về đó.
  useEffect(() => { if (!far || !rail) return; const id = requestAnimationFrame(near); return () => cancelAnimationFrame(id); }, [far]); // eslint-disable-line react-hooks/exhaustive-deps
  // Máy tính: bấm trong pane làn mới ghim, để bấm chart giá vẫn là việc của công cụ vẽ. Điện thoại: chạm đâu cũng được vì làn quá thấp.
  const lastBarDate = dates[dates.length - 1]?.slice(0, 10) ?? null;
  useEffect(() => {
    if (!tv || tf !== "D" || mode !== "entry") return;
    return tv.onSession((raw, picked, ahead = 0, inLanes = false) => { const d = raw && ahead > 0 && lastBarDate ? shift(cal, lastBarDate, ahead) : raw; if (onChart && picked && Date.now() < drew.current) return; if (onChart && picked && compact && inLanes) { setPin(d); setTab("session"); } else if (picked) setPin((p) => (p === d ? null : d)); else if (!compact) setHover(d); }, compact);
  }, [tv, tf, mode, compact, cal, lastBarDate, onChart]);
  // Chart đang được chọn thì nó luôn nhận Esc trước, nên không xét defaultPrevented.
  useEffect(() => { if (!pin) return; const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !openRef.current) { setPin(null); setHover(null); } }; window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc); }, [pin]);

  const last = useMemo(() => { for (let i = daily.length - 1; i >= 0; i--) if (daily[i].date < today || (daily[i].date === today && minute >= 900)) return { date: daily[i].date, close: daily[i].close }; return null; }, [daily, today, minute >= 900]); // eslint-disable-line react-hooks/exhaustive-deps
  const read = mode === "hold" && lot ? readLot(m, lot, last, onChart, check) : mode === "hold" ? null : readEntry(m, sel ?? m.next), list = useMemo(() => upcoming(m, shareUpcoming(m, issues), fix ? { entry: mode === "entry", price } : {}), [m, issues, fix, mode, price]);
  // Giá tham chiếu chỉ tố cáo việc đổi gốc trong đúng một phiên, nên thấy thì ghi lại cho tới khi người dùng nhập lại mức sai.
  const seenMove = Boolean(check && lot?.stop && !lot.moved && lot.setAt < today && refMoved(m, check));
  useEffect(() => { if (seenMove) save((s) => { const l = s.lots[ticker]; return l?.stop && !l.moved ? { ...s, lots: { ...s.lots, [ticker]: { ...l, moved: today } } } : s; }); }, [seenMove, ticker, today, save]);
  const newNote = read && (mode === "entry" || lot) ? shareNote(m, issues, { at: sel ?? m.next, buy: mode === "hold" ? lot?.buy ?? null : null }) : "";
  const days = useMemo(() => { const out = daily.slice(-60).map((b) => b.date.slice(0, 10)).reverse(); if (m.next === today && out[0] !== today) out.unshift(today); if (lot && !out.includes(lot.buy)) out.push(lot.buy); return out; }, [daily, m.next, today, lot]);
  const past = useMemo(() => (context && adjusted && bench?.length ? pastDividends(m, daily, bench) : []), [context, adjusted, bench, m, daily]), top = Math.max(0.04, ...past.flatMap((p) => [Math.abs(p.pre ?? 0), Math.abs(p.post ?? 0)]));
  const showZone = zr && (!sel || sel === m.next) ? zr : null;
  const anchor = fix ? anchorFor(m, last, check) : null;
  const setLot = (p: { buy?: string; stop?: number | null }) => save((s) => { const old = s.lots[ticker], b = p.buy ?? old?.buy; if (!b) return s; return { ...s, lots: { ...s.lots, [ticker]: { buy: b, stop: p.stop !== undefined ? p.stop : old?.stop ?? null, setAt: p.stop !== undefined ? today : old?.setAt ?? today, ...(!fix ? {} : p.stop === undefined ? { ...(old?.at ? { at: old.at } : {}), ...(old?.moved ? { moved: old.moved } : {}) } : p.stop && anchor ? { at: anchor } : {}) } } }; });
  const who = (k: Store["mode"], t: string) => <button type="button" className="ws-btn" aria-pressed={mode === k} onClick={() => save((s) => ({ ...s, mode: k }))} data-te-mode={k}>{t}</button>;

  const lotForm = mode === "hold" && <div className="tev-lot">
          <label>Ngày mua <select value={lot?.buy ?? ""} onChange={(e) => setLot({ buy: e.target.value })} data-testid="time-events-buy"><option value="" disabled>Chọn phiên</option>{days.map((d) => <option key={d} value={d}>{day(d)}{d.slice(0, 4) !== today.slice(0, 4) ? `/${d.slice(0, 4)}` : ""}</option>)}</select></label>
          <label>Mức sai <input inputMode="decimal" placeholder="chưa đặt" value={stopText} disabled={!lot} onChange={(e) => { setStopText(e.target.value); const v = parsePrice(e.target.value); if (v != null || !e.target.value.trim()) setLot({ stop: v }); }} aria-invalid={stopText.trim() !== "" && parsePrice(stopText) == null} data-testid="time-events-stop" /></label>
          {lot && <button type="button" className="ws-btn" onClick={() => { setStopText(""); save((s) => { const { [ticker]: _gone, ...rest } = s.lots; return { ...s, lots: rest }; }); }}>Xoá lô</button>}
          <span>Chỉ lưu trên trình duyệt này.</span>
        </div>;
  const stripPick = season && <div className="tev-strip"><span id="tev-strip">Dải dưới chart</span><span role="group" aria-labelledby="tev-strip" className="tev-seg">{([["sector", "Ngành"], ["season", "Mùa vụ"], ["off", "Ẩn"]] as const).map(([k, t]) => <button key={k} type="button" className="ws-btn" aria-pressed={strip === k} data-te-strip={k} onClick={() => { save((s) => ({ ...s, strip: k })); if (k !== "season") setCard((c) => (c === "years" ? "" : c)); }}>{t}</button>)}</span></div>;
  const seasonLineEl = wantSeason && <p className="tev-season" data-testid="time-events-season">{sea ? <>{seasonLine(sea)}{sea.rows[0].n >= SEASON.dots && <button type="button" className="tev-link" aria-expanded={card === "years"} onClick={() => { setDot(null); setCard((c) => (c === "years" ? "" : "years")); }} data-testid="time-events-years">Xem từng năm {card === "years" ? "▴" : "▾"}</button>}</> : hist.error ? "Không tải được lịch sử giá nên chưa có mùa vụ." : long && !basisOk ? "Hai nguồn giá không khớp nên không tính mùa vụ." : "Đang tải lịch sử giá."}</p>;
  const yearsCard = wantSeason && sea && card === "years" && <div className="tev-years" data-testid="time-events-years-card">
          {sea.rows.map((r) => { const q = r.n >= SEASON.count, w = r.worst; return <div className="tev-yr" key={r.key}><b>{r.title}</b><YearDots years={r.years} limit={sea.limit} mid={q ? r.mid : null} picked={dot} onPick={setDot} title={r.title} /><span>{q ? `${r.up}/${r.n} tăng, thường ${r.usual}/${r.n}` : `${r.n} năm, ít mẫu`}</span><small>{q && w ? `xấu nhất ${pctText(w.pct / 100)}` : ""}</small></div>; })}
          <p aria-live="polite">{dot ? `Năm ${dot.year}: ${pctText(dot.pct / 100)}, từ ${day(dot.from)}/${dot.from.slice(0, 4)} tới ${day(dot.to)}/${dot.to.slice(0, 4)}.` : `Mỗi chấm một năm, chấm trắng là năm gần nhất; mép trái −${sea.limit}%, mép phải +${sea.limit}%. Bấm chấm để xem ngày. Quá khứ từng năm, chưa kiểm định.`}</p>
        </div>;
  const sectorEl = sector && (!season || strip === "sector") && <p data-testid="time-events-sector">{sectorLine(sector)}{!season && !sector.hidden && sector.sector && <button type="button" className="ws-btn tev-retry" onClick={() => save((s) => ({ ...s, strip: s.strip === "off" ? "sector" : "off" }))}>{strip === "off" ? "Hiện dải ngành" : "Ẩn dải ngành"}</button>}</p>;
  const pastBtn = past.length > 0 && <button type="button" className="ws-btn tev-retry" aria-expanded={card === "past"} onClick={() => setCard((c) => (c === "past" ? "" : "past"))} data-testid="time-events-history">{card === "past" ? "Đóng" : "Mở"} {past.length} đợt cổ tức trước</button>;
  const pastCard = card === "past" && past.length > 0 && <div className="tev-card" data-testid="time-events-card">
          {([["Từ sau công bố tới phiên cuối còn quyền", "pre"], ["Giữ thêm 5 phiên qua GDKHQ", "post"]] as const).map(([title, k]) => <div key={k}><h4>{title}</h4>
            {past.map((p) => { const v = p[k]; return <div className="tev-row" key={p.ex}><span>{day(p.ex)}/{p.ex.slice(2, 4)}</span><i aria-hidden="true">{v != null && <u data-neg={v < 0 || undefined} style={{ width: `${(Math.abs(v) / top) * 50}%` }} />}</i><span>{pctText(v)}</span></div>; })}</div>)}
          <p>So với VN-Index, chưa trừ phí và thuế. {past.length} đợt cổ tức tiền có đủ giá trong chuỗi đã tải{past.length < 8 ? ", dưới 8 đợt nên không tính trung bình hay tỷ lệ thắng" : ", vẫn quá ít để kết luận"}. Đây là quá khứ của từng đợt, không phải dự báo.</p>
        </div>;

  // ---- T-306/T-307: câu trên chart và thẻ ----
  const say = useMemo<Say>(() => (isIndex ? { tone: "none", forms: ["Chỉ số không có mốc quyền"] } : mode === "hold" ? sayLot(m, lot, read, issues) : sayEntry(m, sel ?? m.next, read, pin !== null)), [isIndex, mode, m, lot, read, issues, sel, pin]);
  const retry = corp.error && !events && <button type="button" className="ws-btn tev-retry" onClick={corp.retry}>Thử lại</button>;
  if (onChart) {
    const at = sel ?? m.next, go = (k: number) => { setHover(null); setPin(shift(cal, at, k)); }, setMode = (k: Store["mode"]) => { save((s) => ({ ...s, mode: k })); setTab(k === "hold" ? "lot" : "session"); };
    const years = sea?.rows[0]?.years ?? [], nextYear = (k: number) => { const i = dot ? years.findIndex((y) => y.year === dot.year) : years.length; setDot(years[Math.max(0, Math.min(years.length - 1, i + k))] ?? null); };
    const pick = (k: Store["mode"], t: string) => <button type="button" aria-pressed={mode === k} onClick={() => setMode(k)} data-te-mode={k}>{t}</button>, modes = <span role="group" aria-label="Bạn đang" className="tev2-seg">{pick("entry", "Chưa có hàng")}{pick("hold", "Đang giữ")}</span>;
    return <OnChart tv={tv} stage={stage} layoutKey={layoutKey} compact={compact} ticker={ticker} rows={lanes ? (lanes.names[2] ? 3 : 2) : 0} say={say} hovering={Boolean(hover && !pin)} tab={tab} onTab={setTab} first={isIndex ? "more" : mode === "hold" ? "lot" : "session"} bare={isIndex} onClear={setClear} openRef={openRef}>
      {!isIndex && tab === "session" && <>
        <div className="tev2-row">{modes}{mode === "entry" && tf === "D" && <span className="tev2-step"><button type="button" aria-label="Phiên trước" onClick={() => go(-1)}>‹</button><b>{day(at)}</b><button type="button" aria-label="Phiên sau" onClick={() => go(1)}>›</button>{pin && <button type="button" className="tev2-txt" onClick={() => { setPin(null); setHover(null); }} data-testid="time-events-unpin">Bỏ ghim</button>}</span>}</div>
        <p className="tev2-main" data-testid="time-events-full">{read ? read.main : "Nhập ngày mua ở mục Lô để biết hàng về lúc nào và phiên nào cần quyết."}{retry}</p>
        {read?.note && <p>{read.note}</p>}
        {newNote && <dl><dt>Cổ phiếu mới</dt><dd data-testid="time-events-shares">{newNote}</dd></dl>}
        {showZone || bx ? <dl><dt>Vùng giá</dt><dd data-testid="time-events-zone">{showZone && <>{showZone.chip.text}. {showZone.note} </>}{bx && ZONE_PROOF}</dd></dl> : zone && adjusted && mode === "entry" && pz.error && !pz.data ? <dl><dt>Vùng giá</dt><dd>Không tải được vùng giá.</dd></dl> : null}
        {planOn && (pr?.line || buyTl.error) && <dl><dt>Timeline</dt><dd data-testid="time-events-plan">{pr?.line.replace(/^Timeline: (.)/, (_, c: string) => c.toUpperCase()) || "Không tải được Timeline điểm mua."}{tf === "D" && pr?.far && <button type="button" className="tev2-txt" aria-pressed={far} onClick={() => setFar((v) => !v)} data-testid="time-events-plan-view">{far ? "Ẩn trên chart" : "Xem trên chart"}</button>}</dd></dl>}
      </>}
      {!isIndex && tab === "events" && <>{list.length > 0 ? <ul className="tev2-list" aria-label="Các mốc sắp tới" data-testid="time-events-next">{list.map((u) => <li key={u.key}><b>{u.title}</b><span>{u.sub}</span></li>)}</ul> : <p>Chưa ghi nhận mốc nào sắp tới.{retry}</p>}{loadedAt && <p data-testid="time-events-loaded">Lịch quyền cập nhật {String(Math.floor(loadedAt.minute / 60)).padStart(2, "0")}:{String(loadedAt.minute % 60).padStart(2, "0")} ngày {day(loadedAt.date)}{stale ? ", có thể chưa mới" : ""}.</p>}{context && pastBtn && <div>{pastBtn}</div>}{pastCard}</>}
      {!isIndex && tab === "lot" && <><div className="tev2-row">{modes}</div>{mode === "hold" ? <><p className="tev2-main">{read ? read.main : "Nhập ngày mua để biết hàng về lúc nào và phiên nào cần quyết."}{retry}</p>{read?.note && <p>{read.note}</p>}{newNote && <p>{newNote}</p>}{lotForm}</> : <p>Chọn Đang giữ để nhập ngày mua và mức sai. Chỉ báo nhắc khi giá đóng cửa dưới mức sai và khi tới phiên cuối còn quyền.</p>}</>}
      {!isIndex && tab === "context" && <>{stripPick}{context && sectorEl}{seasonLineEl}{yearsCard}{compact && card === "years" && years.length > 0 && <span className="tev2-step"><button type="button" aria-label="Năm trước" onClick={() => nextYear(-1)}>‹</button><b>{dot?.year ?? "Năm"}</b><button type="button" aria-label="Năm sau" onClick={() => nextYear(1)}>›</button></span>}{!season && !context && <p>Chưa có bối cảnh ngành và mùa vụ.</p>}</>}
      {tab === "more" && <>
        {isIndex && <p>Chỉ số không có quyền, KQKD và T+2. Mở một cổ phiếu để dùng chỉ báo này.</p>}
        <div className="tev2-row tev2-acts">{lanes && <button type="button" onClick={near} data-testid="time-events-near">Xem gần</button>}{lanes && <button type="button" aria-pressed={!lines} onClick={() => save((s) => ({ ...s, lines: !s.lines }))} data-testid="time-events-lines">{lines ? "Ẩn vạch" : "Hiện vạch"}</button>}<button type="button" onClick={onClose} data-testid="time-events-close">Tắt chỉ báo</button></div>
        {!isIndex && <><h4>Màu này nghĩa là gì</h4><ColorLegend /><h4>Cách dùng</h4><p>{tf === null ? "Các làn chỉ vẽ ở khung Ngày và Tuần." : tf === "W" ? "Hỏi từng phiên chỉ có ở khung Ngày." : compact ? "Chạm chart giá để ghim một phiên. Chạm trong các làn để xem chi tiết phiên đó." : "Rê chuột lên một phiên để hỏi mua phiên đó, bấm trong các làn để ghim. Esc đóng thẻ, rồi bỏ ghim."}</p></>}
      </>}
    </OnChart>;
  }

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
          {read ? <>{pin && <>Bạn đang ghim phiên {day(pin)}. </>}{read.main} {read.note && <span>{read.note}</span>}{newNote && <span data-testid="time-events-shares"> {newNote}</span>}{showZone && <span> {showZone.note}</span>}{zone && adjusted && mode === "entry" && pz.error && !pz.data && <span> Không tải được vùng giá.</span>}</> : "Nhập ngày mua để biết hàng về lúc nào và phiên nào cần quyết."}
          {corp.error && !events && <button type="button" className="ws-btn tev-retry" onClick={corp.retry}>Thử lại</button>}
        </p>
        {planOn && (pr?.line || buyTl.error) && <p className="tev-season" data-testid="time-events-plan">{pr?.line || "Không tải được Timeline điểm mua."}{tf === "D" && pr?.far && <button type="button" className="tev-link" aria-pressed={far} onClick={() => setFar((v) => !v)} data-testid="time-events-plan-view">{far ? "Ẩn" : "Xem"}</button>}</p>}
        {lotForm}
        {list.length > 0 && <ul className="tev-next" aria-label="Các mốc sắp tới" data-testid="time-events-next">{list.map((u) => <li key={u.key} data-est={u.est || undefined}><b>{u.title}</b> {u.sub}</li>)}</ul>}
        {stripPick}
        {seasonLineEl}
        {yearsCard}
        {context && <div className="tev-ctx">
          {sectorEl}
        {pastBtn}
        </div>}
        {pastCard}
        {bx && <p className="tev-foot">{ZONE_PROOF}</p>}
        <p className="tev-foot">
          {tf === null ? "Làn sự kiện chỉ vẽ ở khung Ngày và Tuần. " : tf === "D" && mode === "entry" ? (compact ? "Chạm một phiên trên chart để hỏi mua phiên đó. " : "Rê chuột lên một phiên để hỏi mua phiên đó, bấm trong các làn để ghim. ") : ""}
          {lanes && <button type="button" className="ws-btn tev-retry" onClick={near} data-testid="time-events-near">Xem gần</button>}
          {lanes && <button type="button" className="ws-btn tev-retry" aria-pressed={!lines} onClick={() => save((s) => ({ ...s, lines: !s.lines }))} data-testid="time-events-lines">{lines ? "Ẩn vạch" : "Hiện vạch"}</button>}
          {pin && <button type="button" className="ws-btn tev-retry" onClick={() => { setPin(null); setHover(null); }} data-testid="time-events-unpin">Bỏ ghim {day(pin)}</button>}
          Mô tả theo lịch, chưa kiểm định, không phải tín hiệu.
        </p>
      </>)}
    </section>
  );
}
