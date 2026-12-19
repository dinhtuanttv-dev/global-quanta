// Mục "Áp lực" của Trung tâm Dòng tiền (T-065 ĐĐ PR 4, FEATURE_FLOW_PRESSURE): làn Áp lực 60 phiên dưới nến + chi tiết khung có ký hiệu.
// Hàng rào: chỉ gọi /api/market/flow-pressure khi mục đang hiện (active); ngăn ẩn 0 request. ≤ 1.000 phần tử SVG.
// Mô tả, chưa kiểm định: "mua ép" chỉ là chiều ước lượng của các lần khớp, không có danh tính, không phải khuyến nghị.
import { useState, type ReactNode } from "react";
import useSWR from "swr";
import { fetchMarketJson } from "../../../../services/marketDataClient";
import {
  COLOR, STATE_SYMBOL, TONE_CLASS, bandSummary, bandWhiskers, candlesFor, laneBars, methodTag, pctPoints, reconMark, slotRatioText, strongestSlots,
  type CandleLite, type PressureDetail, type PressureResponse, type PressureSession,
} from "./pressureModel";

const opts = { revalidateOnFocus: false, dedupingInterval: 60_000 };
export function usePressure(ticker: string, active: boolean, date: string | null) {
  return useSWR<PressureResponse>(active ? ["flow-pressure", ticker, date ?? "latest"] : null,
    () => fetchMarketJson<PressureResponse>(`/api/market/flow-pressure/${encodeURIComponent(ticker)}`, date ? { date } : {}), opts);
}

const W = 640, CANDLE_H = 70, LANE_H = 64, RECON_H = 14, AXIS_H = 12;

/** Làn Áp lực: tỷ lệ mua − bán chủ động mỗi phiên (đặc = ĐO theo Lee–Ready, gạch = ƯỚC LƯỢNG theo BVC, viền tím = có hấp thụ). */
export function PressureLane({ sessions, candles, selected, onSelect, band = false }: {
  sessions: PressureSession[]; candles: (CandleLite | null)[] | null; selected: string | null; onSelect: (date: string) => void;
  /** ĐĐ PR 9 (FEATURE_FLOW_BAND): vẽ râu dải sai số 80% của phiên BVC đã hiệu chuẩn. */
  band?: boolean;
}) {
  const bars = laneBars(sessions, { width: W, height: LANE_H });
  const whiskers = band ? bandWhiskers(sessions, { width: W, height: LANE_H }) : [];
  const colW = W / Math.max(1, sessions.length);
  const top = candles ? CANDLE_H : 0;
  const H = top + LANE_H + RECON_H + AXIS_H;
  const prices = (candles ?? []).filter((c): c is CandleLite => !!c).flatMap((c) => [c.high, c.low]);
  const lo = prices.length ? Math.min(...prices) : 0, hi = prices.length ? Math.max(...prices) : 1;
  const py = (p: number) => 4 + ((hi - p) / (hi - lo || 1)) * (CANDLE_H - 8);
  const n = sessions.length;
  const lr = sessions.filter((s) => s.method === "LEE_READY").length;
  return (
    <div className="space-y-1" data-testid="pressure-lane">
      <div className="flex flex-wrap justify-between gap-1 text-slate-400">
        <span>Áp lực: tỷ lệ mua − bán chủ động ({lr ? `${lr}/${n} phiên có Lee–Ready, còn lại BVC` : `cả ${n} phiên theo BVC vì mã không có tick đủ phủ`})</span>
        <span><span className="text-emerald-300">■</span> mua chủ động · <span className="text-rose-300">■</span> bán chủ động · đặc = ĐO · gạch = ƯỚC LƯỢNG · <span className="text-violet-300">◇</span> hấp thụ</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Làn Áp lực ${n} phiên`} data-testid="pressure-lane-svg">
        <defs>
          <pattern id="fp-hatch-up" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="4" fill={COLOR.up} /></pattern>
          <pattern id="fp-hatch-down" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="4" fill={COLOR.down} /></pattern>
        </defs>
        {candles && candles.map((c, i) => {
          if (!c) return null;
          const x = i * colW + colW / 2, up = c.close >= c.open;
          const yTop = py(Math.max(c.open, c.close)), yBot = py(Math.min(c.open, c.close));
          return (
            <g key={`c${sessions[i].date}`}>
              <line x1={x} x2={x} y1={py(c.high)} y2={py(c.low)} stroke={up ? COLOR.up : COLOR.down} />
              <rect x={i * colW + colW * 0.22} width={colW * 0.56} y={yTop} height={Math.max(1, yBot - yTop)} fill={up ? COLOR.up : "none"} stroke={up ? COLOR.up : COLOR.down} />
            </g>
          );
        })}
        <line x1={0} x2={W} y1={top + LANE_H / 2} y2={top + LANE_H / 2} stroke={COLOR.grid} />
        {bars.map((b, i) => (
          <g key={b.date}>
            {selected === b.date && <rect x={i * colW} width={colW} y={0} height={top + LANE_H + RECON_H} fill="rgba(255,255,255,0.08)" />}
            {b.drawn && <rect x={b.x} width={b.w} y={top + b.y} height={b.h} fill={b.solid ? (b.up ? COLOR.up : COLOR.down) : `url(#fp-hatch-${b.up ? "up" : "down"})`} stroke={b.absorb ? COLOR.absorb : "none"} />}
            <text x={i * colW + colW / 2} y={top + LANE_H + RECON_H - 3} fontSize={10} textAnchor="middle" fill={b.recon === "OK" ? COLOR.muted : COLOR.warn}>{reconMark(b.recon)}</text>
            <rect x={i * colW} width={colW} y={0} height={top + LANE_H + RECON_H} fill="transparent" role="button" tabIndex={0} aria-label={`Phiên ${b.date}`} style={{ cursor: "pointer" }}
              onClick={() => onSelect(b.date)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(b.date); } }} data-testid="pressure-col">
              <title>{`${b.date}: ${pctPoints(sessions[i].ratio)} điểm % · ${methodTag(sessions[i].method)} · đối soát ${reconMark(b.recon)}${band ? bandTitle(sessions[i]) : ""}`}</title>
            </rect>
          </g>
        ))}
        {whiskers.map((w) => (
          <g key={`w${w.date}`} data-testid="pressure-band">
            <line x1={w.x} x2={w.x} y1={top + w.y1} y2={top + w.y2} stroke={COLOR.muted} strokeWidth={1} />
            <line x1={w.x - 2} x2={w.x + 2} y1={top + w.y1} y2={top + w.y1} stroke={COLOR.muted} />
            <line x1={w.x - 2} x2={w.x + 2} y1={top + w.y2} y2={top + w.y2} stroke={COLOR.muted} />
          </g>
        ))}
        {sessions.map((s, i) => (i % 10 === 9 || i === n - 1 ? <text key={`a${s.date}`} x={i * colW + colW / 2} y={H - 2} fontSize={10} textAnchor="middle" fill={COLOR.muted}>{s.date.slice(8, 10)}/{s.date.slice(5, 7)}</text> : null))}
      </svg>
      <p className="text-slate-500">Dòng ✓ / ! / ∅ = đối soát Σ KL khung với KL khớp sàn công bố: khớp trong 1% / lệch hơn 1% (không vẽ) / thiếu dữ liệu (để trống). Bấm một phiên để xem khung của phiên đó.</p>
    </div>
  );
}

const bandTitle = (s: PressureSession) => {
  const b = s.band;
  if (!b || b.status === "MEASURED") return "";
  return b.status === "OK" && b.band ? ` · dải 80%: ${pctPoints(b.band[0])} đến ${pctPoints(b.band[1])} điểm %` : " · dải sai số: chưa hiệu chuẩn";
};

/** Dải khung theo sàn của một phiên: nhãn giờ, ký hiệu trạng thái, tỷ lệ chủ động (điểm %). */
export function SlotStrip({ detail }: { detail: PressureDetail }) {
  const { buy, sell } = strongestSlots(detail);
  return (
    <div className="space-y-1" data-testid="pressure-slots">
      <p className="text-slate-400">
        Áp lực từng khung phiên {detail.date} · sàn {detail.exchange} ({methodTag(detail.method)} theo {detail.method === "LEE_READY" ? "Lee–Ready" : "BVC"})
        {detail.flips !== null && <> · chiều chủ động đổi <b className="text-slate-200" data-testid="pressure-flips">{detail.flips}</b> lần</>}
        {buy && <> · bên mua mạnh nhất {buy.label}</>}{sell && <> · bên bán mạnh nhất {sell.label}</>}
      </p>
      {detail.recon !== "OK" && <p className="text-amber-300" data-testid="pressure-recon-warn">⚠ Σ KL khung {detail.recon === "MISMATCH" ? `lệch số sàn ${pctPoints(detail.reconRatio)} điểm %` : "thiếu số sàn"}: không kết luận áp lực của phiên này.</p>}
      <div className="flex flex-wrap gap-0.5">
        {detail.slots.map((s, i) => {
          if (!s) return null;
          const meta = STATE_SYMBOL[s.state];
          return (
            <div key={i} className="flex-1 min-w-[34px] flex flex-col items-center rounded-md py-0.5" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }}
              title={`${s.label}: ${meta.vi}${s.zEffort !== null ? ` · nỗ lực z ${s.zEffort} · kết quả z ${s.zResult}` : ""}`} data-testid={`pressure-slot-${i}`}>
              <span className="text-slate-500">{s.label}</span>
              <span className={TONE_CLASS[meta.tone]} data-testid={`pressure-sym-${i}`}>{meta.sym}</span>
              <span className={`font-mono ${s.ratio === null ? "text-slate-400" : s.ratio > 0 ? "text-emerald-300" : s.ratio < 0 ? "text-rose-300" : "text-slate-400"}`}>{slotRatioText(s)}</span>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-slate-400">
        <span><span className="text-emerald-300">▲</span> mua ép</span><span><span className="text-rose-300">▼</span> bán ép</span>
        <span><span className="text-violet-300">◇</span> hấp thụ bán (bán nhiều, giá giữ)</span><span><span className="text-violet-300">◆</span> hấp thụ mua</span>
        <span>○ cân bằng / cạn</span><span>· không có chiều (ATO, ATC, PLO)</span><span><span className="text-amber-300">?</span> không xác định (khoá trần / sàn)</span><span>– chưa đủ 20 phiên trước</span>
      </div>
    </div>
  );
}

/** Mục Áp lực: tải khi hiện, làn 60 phiên + khung của phiên chọn (mặc định phiên mới nhất). */
export function PressureSection({ ticker, active, bars, timeframe, children, band = false }: {
  ticker: string; active: boolean; bars: CandleLite[]; timeframe: string;
  /** ĐĐ PR 9 (FEATURE_FLOW_BAND): dải sai số 80% trên làn. */
  band?: boolean;
  /** Phần thêm dưới dải khung (ĐĐ PR 5: hình chu kỳ), nhận chi tiết phiên đang chọn. */
  children?: (detail: PressureDetail) => ReactNode;
}) {
  const [picked, setPicked] = useState<{ ticker: string; date: string } | null>(null);
  const date = picked?.ticker === ticker ? picked.date : null;
  const lane = usePressure(ticker, active, null);
  const chosen = usePressure(ticker, active && date !== null, date);
  if (lane.error) return <p className="text-amber-300" data-testid="pressure-error">⚠ Áp lực dòng tiền: {String((lane.error as Error)?.message ?? lane.error)}</p>;
  if (!lane.data) return <p className="text-slate-400" data-testid="pressure-loading">Đang tải áp lực dòng tiền…</p>;
  const sessions = lane.data.sessions;
  if (!sessions.length) return <p className="text-slate-400" data-testid="pressure-empty">Chưa có khung phiên đã lưu cho {ticker} (job 16:00 ghi sau khi bật tính năng).</p>;
  const detail = (date ? chosen.data?.detail : lane.data.detail) ?? null;
  return (
    <div className="space-y-2" data-testid="pressure-section">
      <PressureLane sessions={sessions} candles={candlesFor(sessions, bars, timeframe)} selected={detail?.date ?? null} onSelect={(d) => setPicked({ ticker, date: d })} band={band} />
      {band && (() => { const t = bandSummary(sessions, lane.data.bandInfo); return t ? <p className="text-slate-400" data-testid="pressure-band-summary">{t}</p> : null; })()}
      {date && !chosen.data && !chosen.error && <p className="text-slate-400">Đang tải khung phiên {date}…</p>}
      {detail && <SlotStrip detail={detail} />}
      {detail && children?.(detail)}
      <p className="text-slate-500">{lane.data.note}. Áp lực = bên nào chủ động nhiều hơn và giá có đi theo bên đó không, so với 60 phiên trước của chính mã. Không cho biết ai đang ép, không dự báo giá.</p>
    </div>
  );
}
