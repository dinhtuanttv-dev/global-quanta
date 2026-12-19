// Đồng hồ áp lực sổ lệnh trong mục "Áp lực" (T-065 ĐĐ PR 8). Dùng sổ lệnh luồng giá đã gửi cho chart: 0 request mới.
// Lịch sử theo phút chỉ khi Gateway bật FEATURE_BOOK_RECORDER (một request /book-minutes mỗi 60 giây khi mục đang hiện).
import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { fetchMarketJson } from "../../../../services/marketDataClient";
import {
  DEPTH_LEVELS, GAUGE_LEVELS, bookImbalance, createMinuteAverager, hhmm, historyPoints, imbalanceText, isLive, limitQueue,
  mergePoints, needleAngle, sideSum, vnMinute, type BookMinutesResponse, type BookQuote, type MinutePoint,
} from "./bookModel";

const nf = new Intl.NumberFormat("vi-VN");
const TONE = { buy: "text-emerald-300", sell: "text-rose-300", flat: "text-slate-300", none: "text-slate-400" } as const;

export interface BookGaugeProps {
  ticker: string; active: boolean; quote: BookQuote | null; receivedAt: number | null; streamSession?: string | null;
  /** Gateway bật FEATURE_BOOK_RECORDER: lấy lịch sử theo phút. */
  history?: boolean; now?: () => number;
}

export function BookGauge({ ticker, active, quote, receivedAt, streamSession, history = false, now = Date.now }: BookGaugeProps) {
  const avg = useRef(createMinuteAverager());
  const [local, setLocal] = useState<MinutePoint[]>([]);
  useEffect(() => { avg.current.reset(); setLocal([]); }, [ticker]);
  const t = now();
  const q = quote && quote.symbol === ticker ? quote : null;
  const live = isLive(q, streamSession, receivedAt, t);
  const lock = q ? limitQueue(q) : null;
  const cur = q ? bookImbalance(q) : { bid: 0, ask: 0, imb: null };
  useEffect(() => {
    if (!live || lock || receivedAt == null) return;
    avg.current.push(cur.imb, receivedAt);
    setLocal(avg.current.points());
  }, [receivedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const hist = useSWR<BookMinutesResponse>(active && history ? ["book-minutes", ticker] : null,
    () => fetchMarketJson<BookMinutesResponse>(`/api/market/book-minutes/${encodeURIComponent(ticker)}`),
    { revalidateOnFocus: false, refreshInterval: live ? 60_000 : 0, dedupingInterval: 30_000 });
  const points = useMemo(() => mergePoints(historyPoints(hist.data), live ? local : []), [hist.data, local, live]);
  const minuteNow = vnMinute(t);
  const curMinute = live ? local.find((p) => p.m === minuteNow) ?? null : null;
  const lastPoint = points.length ? points[points.length - 1] : null;
  const shown = curMinute?.imb ?? (live ? cur.imb : lastPoint?.imb ?? null);
  const txt = imbalanceText(shown);

  return (
    <div className="space-y-1" data-testid="book-gauge">
      <div className="flex flex-wrap justify-between gap-1 text-slate-400">
        <span>Áp lực sổ lệnh ({GAUGE_LEVELS} bước giá tốt nhất mỗi bên, trung bình theo phút)</span>
        <span data-testid="book-gauge-state">{live ? "Trực tiếp" : q ? "Ngoài phiên: sổ lệnh không còn cập nhật" : "Chưa có sổ lệnh của mã này"}</span>
      </div>
      {lock ? (
        <p className={lock.kind === "CEILING" ? "text-violet-300" : "text-rose-300"} data-testid="book-gauge-lock">
          {lock.kind === "CEILING" ? `Khoá trần: dư mua ở trần ${nf.format(lock.price)} còn ${nf.format(lock.volume)} cp, không còn dư bán.` : `Khoá sàn: dư bán ở sàn ${nf.format(lock.price)} còn ${nf.format(lock.volume)} cp, không còn dư mua.`}
          {" "}Đồng hồ không vẽ khi khoá vì chỉ còn một phía.
        </p>
      ) : shown == null ? (
        <p className="text-slate-400" data-testid="book-gauge-empty">{live ? "Sổ lệnh trống." : "Chưa có số đo sổ lệnh cho phiên này."}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Dial imb={shown} />
          <div className="space-y-0.5">
            <p className={TONE[txt.tone]} data-testid="book-gauge-text">{live && curMinute ? `Phút ${hhmm(minuteNow)}: ` : !live && lastPoint ? `Phút cuối ${hhmm(lastPoint.m)}: ` : ""}{txt.text}</p>
            {live && q && <p className="text-slate-400" data-testid="book-gauge-depth">Lúc này: dư mua {nf.format(cur.bid)} cp, dư bán {nf.format(cur.ask)} cp ({GAUGE_LEVELS} bước) · độ sâu {DEPTH_LEVELS} bước: mua {nf.format(sideSum(q.bid, DEPTH_LEVELS))}, bán {nf.format(sideSum(q.ask, DEPTH_LEVELS))} cp</p>}
          </div>
          {points.length > 1 && <Spark points={points} />}
        </div>
      )}
      <p className="text-slate-500">Mô tả, chưa kiểm định: sổ lệnh là lệnh chờ, có thể đặt rồi huỷ, không phải tiền đã khớp.</p>
    </div>
  );
}

function Dial({ imb }: { imb: number }) {
  const a = (needleAngle(imb) * Math.PI) / 180;
  const x = 50 + 38 * Math.cos(a), y = 48 - 38 * Math.sin(a);
  return (
    <svg viewBox="0 0 100 56" width={120} role="img" aria-label={`Mất cân bằng sổ lệnh ${Math.round(imb * 100)}%`} data-testid="book-dial">
      <path d="M8 48 A42 42 0 0 1 50 6" fill="none" stroke="rgba(244,63,94,0.55)" strokeWidth={6} />
      <path d="M50 6 A42 42 0 0 1 92 48" fill="none" stroke="rgba(34,197,94,0.55)" strokeWidth={6} />
      <line x1={50} y1={48} x2={x} y2={y} stroke="#e2e8f0" strokeWidth={2} data-testid="book-needle" />
      <circle cx={50} cy={48} r={3} fill="#e2e8f0" />
    </svg>
  );
}

function Spark({ points }: { points: MinutePoint[] }) {
  const W = 180, H = 40;
  const x = (k: number) => (k / Math.max(1, points.length - 1)) * W;
  const y = (v: number) => H / 2 - v * (H / 2 - 2);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} role="img" aria-label={`Mất cân bằng ${points.length} phút gần nhất`} data-testid="book-spark">
      <line x1={0} y1={H / 2} x2={W} y2={H / 2} stroke="rgba(148,163,184,0.35)" />
      <polyline fill="none" stroke="#a5b4fc" strokeWidth={1.5} points={points.map((p, k) => `${x(k).toFixed(1)},${y(p.imb).toFixed(1)}`).join(" ")} />
    </svg>
  );
}
