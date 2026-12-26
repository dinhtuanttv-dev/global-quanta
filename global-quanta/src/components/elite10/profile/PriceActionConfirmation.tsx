// pa-book-2 (26/11/2026) — Hồ sơ 360° · Doanh nghiệp: "Price Action × Khối lượng · xác nhận kỹ thuật".
// Engine src/lib/price-action (định nghĩa mẫu hình theo sách, vùng/xu hướng không nhìn trước, cổng lời/lỗ ≥ 1,5, khối lượng ở phiên kích hoạt).
// Sàn / bước giá tra ở danh sách đủ mã (/api/market/securities) khi mã không thuộc /api/market/universe (chỉ ~100 mã chỉ số) —
// trước đây mọi mã ngoài 100 mã (VD NAF trong danh mục Elite HL) không bao giờ xác nhận được.
import { useEffect, useMemo } from "react";
import { useAdjustedDaily } from "../../../hooks/elite10/useAdjustedDaily";
import { usePriceAction } from "../../../hooks/usePriceAction";
import { PATTERN_VI, SETUP_VI, PRICE_ACTION_ENGINE_VERSION, type PASetup, type TrendState } from "../../../lib/price-action/index.ts";
import { PA_SERIES_SOURCE, sessionsSinceTrigger, venueTickLabel } from "../../../lib/price-action/market.ts";
import { PA_VOL_R1 } from "../../../lib/price-action/validation.ts";
import type { PriceActionEvidence } from "../../../lib/evidenceBrain/snapshot";
import { observeResearchPrice } from "../../../lib/evidenceBrain/priceObservation";

// PA1: danh sách mã, sàn, bước giá, biên độ, giờ đóng phiên chuyển về hooks/usePriceAction + lib/price-action/market (một nguồn).
export { loadInstruments } from "../../../hooks/usePriceAction";

const TREND_LABEL: Record<TrendState, string> = { bullish: "Tăng (HH + HL)", bearish: "Giảm (LH + LL)", mixed: "Hỗn hợp", undetermined: "Chưa xác định" };
const dateLabel = (date?: string | null) => (date ? date.slice(0, 10).split("-").reverse().join("/") : "—");
const px = (price: number | null | undefined) => (price == null || !Number.isFinite(price) ? "—" : price.toLocaleString("vi-VN", { maximumFractionDigits: price >= 1000 ? 0 : 2 }));
const x2 = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: d }));
const pct = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%`);
const ok = (b: boolean | null | undefined) => (b == null ? "text-slate-400" : b ? "text-emerald-300" : "text-amber-300");

function SetupCard({ setup, lastIndex, closed }: { setup: PASetup; lastIndex: number; closed: boolean }) {
  // F1: nến cuối chưa đóng -> phiên cuối của engine là phiên trước.
  const ago = setup.state === "triggered" ? sessionsSinceTrigger(setup.stateIndex, lastIndex, closed) : null;
  const v = setup.volume, target = setup.targetReferences[0];
  return (
    <div className="mt-2 rounded border border-white/10 p-2 text-[11px]" data-testid="pa-setup">
      <p className="font-semibold text-slate-100">
        {SETUP_VI[setup.kind]} · {PATTERN_VI[setup.patternId]} · mẫu hình {dateLabel(setup.confirmedDate)}
        <span className="ml-1 font-normal text-slate-400">
          {setup.state === "triggered" ? (ago === 0 ? "· kích hoạt hôm nay" : `· kích hoạt ${ago} phiên trước (${dateLabel(setup.stateDate)})`) : "· chờ giá đóng cửa vượt mức kích hoạt"}
        </span>
      </p>
      <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 md:grid-cols-4">
        <span>Kích hoạt <b className="text-slate-100">{px(setup.entryReference)}</b></span>
        <span>Cắt lỗ <b className="text-slate-100">{px(setup.invalidationLevel)}</b></span>
        <span title={target?.basis}>Mục tiêu <b className="text-slate-100">{px(target?.price)}</b>{target ? "" : " (chưa có kháng cự phía trên)"}</span>
        <span>Lời : lỗ <b className={ok(setup.rewardRiskOk)}>{setup.rewardRisk == null ? "—" : `${x2(setup.rewardRisk, 1)} : 1`}</b>
          {setup.rewardRiskOk === false && <span className="text-amber-300"> · dưới 1,5 — sách khuyên bỏ qua</span>}</span>
      </div>
      <p className="mt-1 text-slate-300" data-testid="pa-volume">
        Khối lượng: RVOL phiên mẫu hình <b>{x2(v.patternRvol)}×</b>
        {setup.state === "triggered" && <> · phiên kích hoạt <b className={ok(v.triggerRvol == null ? null : v.triggerRvol >= 1.5)}>{x2(v.triggerRvol)}×</b>
          {" "}· KL phiên tăng / giảm 20 phiên <b className={ok(v.upDownRatio == null ? null : v.upDownRatio >= 1)}>{x2(v.upDownRatio)}</b>
          {" "}→ <b className={ok(v.confirmed)}>{v.confirmed == null ? "thiếu dữ liệu khối lượng" : v.confirmed ? "khối lượng xác nhận" : "khối lượng CHƯA xác nhận"}</b></>}
      </p>
      <p className="mt-0.5 text-[10px] text-slate-500">{setup.evidence.map((e) => e.split(":")[1] || e).join(" · ")} · {setup.stateReason}</p>
    </div>
  );
}

export default function PriceActionConfirmation({ ticker, onEvidence, evidenceOnly = false }: {
  ticker: string; onEvidence?: (evidence: PriceActionEvidence) => void; evidenceOnly?: boolean;
}) {
  const { bars: rawBars, priceBasis, isLoading, error, warnings, gapRepairs } = useAdjustedDaily(ticker, evidenceOnly);
  const pa = usePriceAction({ ticker, rawBars, priceBasis, enabled: !evidenceOnly });
  const { result, buy, venue, instrument, isIndex, instrumentsError: universeError, instrumentsLoading: universeLoading } = pa;
  const universe = pa.instrumentsReady;
  const lastBar = pa.bars[pa.bars.length - 1];
  const closed = pa.closed ?? false;
  const latestDate = buy.latestDate;
  // F1 (PA2): chỉ xác nhận khi nến ngày cuối đã đóng — như Phòng họp AI (priceObservation).
  const confirmed = Boolean(buy.confirmed && closed && venue && priceBasis && !error && !universeError);
  const todayTrigger = closed ? buy.triggeredToday : null;
  const patterns = result?.patterns.filter((p) => p.confirmedDate === latestDate && p.role !== "context").map((p) => PATTERN_VI[p.id]).slice(0, 3) ?? [];
  const lastVol = result?.volumeFeatures[result.trend.asOfIndex] ?? null;
  const blockers = [
    !venue && !universeLoading ? "Chưa xác định sàn; không phát xác nhận theo bước giá" : null,
    !priceBasis ? "Thiếu cơ sở giá" : null,
    !closed && lastBar ? "Nến ngày cuối chưa đóng; chỉ phân tích các nến hoàn tất" : null,
    error ? "Không tải được chuỗi giá điều chỉnh" : null,
    universeError ? "Không xác minh được mã với danh sách thị trường" : null,
  ].filter((item): item is string => Boolean(item));
  const evidence = useMemo<PriceActionEvidence>(() => {
    const setup = buy.setup;
    const state: PriceActionEvidence["state"] = isIndex ? "NOT_APPLICABLE"
      : isLoading || universeLoading || (!universe && !universeError) ? "LOADING"
        : !result || result.status !== "ready" || error || universeError ? "INSUFFICIENT"
          : confirmed ? "TRIGGERED" : buy.triggeredToday ? "INSUFFICIENT" : buy.pending ? "FORMING"
            : result.setups.some((item) => item.direction === "bullish" && item.state === "invalidated") ? "INVALIDATED"
              : result.setups.some((item) => item.direction === "bullish" && item.state === "expired") ? "EXPIRED" : "UNKNOWN";
    return {
      ticker: ticker.toUpperCase(), state, trend: result?.trend.state ?? null, asOf: latestDate ?? lastBar?.date ?? null,
      priceBasis, venue, barClosed: lastBar ? closed : null, confirmed,
      setup: setup ? { id: setup.id, kind: setup.kind, stateDate: setup.stateDate, entryReference: setup.entryReference, invalidationLevel: setup.invalidationLevel,
        target: setup.targetReferences[0]?.price ?? null, patternId: setup.patternId, state: setup.state, rewardRisk: setup.rewardRisk, rewardRiskOk: setup.rewardRiskOk, volume: setup.volume } : null,
      patterns, blockers, source: PA_SERIES_SOURCE, methodVersion: PRICE_ACTION_ENGINE_VERSION,
      loading: !isIndex && (isLoading || universeLoading), error: error ? String(error) : universeError ? String(universeError) : null,
      tickerVerified: Boolean(instrument), instrumentName: instrument?.name ?? null,
    };
  }, [ticker, isIndex, isLoading, universeLoading, universe, result, buy, latestDate, lastBar?.date, priceBasis, venue, closed, confirmed, patterns.join("|"), blockers.join("|"), error, universeError, instrument]);
  const roomEvidence = useMemo(() => evidenceOnly ? observeResearchPrice({
    ticker: ticker.toUpperCase(), rawBars, priceBasis, instrument: instrument ?? null, observedAt: new Date().toISOString(),
    loading: Boolean(isLoading || universeLoading || (!universe && !universeError)),
    priceError: error ? String(error) : null, instrumentError: universeError ? String(universeError) : null,
    warnings, repairDates: (gapRepairs ?? []).map((entry) => entry.date), moved: pa.moved,
  }).evidence : evidence, [evidenceOnly, ticker, rawBars, priceBasis, instrument, pa.moved, isLoading, universeLoading, universe, universeError, error, warnings, gapRepairs, evidence]);
  useEffect(() => { onEvidence?.(roomEvidence); }, [roomEvidence, onEvidence]);
  if (evidenceOnly) return null;
  if (isIndex) return <div className="mt-2 rounded border border-white/10 p-2 text-[10px] text-slate-500" data-testid="pa-confirmation">Price Action xác nhận mua cổ phiếu không áp dụng cho chỉ số {ticker}.</div>;
  const label = isLoading || universeLoading ? "Đang tải dữ liệu" : error || universeError || !result || result.status !== "ready" ? "Chưa đủ dữ liệu tin cậy"
    : todayTrigger ? "Kích hoạt nhưng chưa đủ điều kiện" : buy.pending ? "Chờ kích hoạt" : buy.recent ? "Vừa kích hoạt" : "Chưa có setup mua";

  return (
    <div className="mt-3 rounded-md border border-white/15 bg-slate-950/50 p-2.5 text-slate-200" data-testid="pa-confirmation">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-q-text-2">Price Action × Khối lượng · xác nhận kỹ thuật</p>
          <p className="text-[10px] text-slate-500">OHLCV ngày điều chỉnh · {priceBasis ?? "chưa rõ cơ sở giá"} · đến {dateLabel(latestDate ?? lastBar?.date)} · {PRICE_ACTION_ENGINE_VERSION}</p>
        </div>
        <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${confirmed ? "border-emerald-400/50 bg-emerald-500/10 text-emerald-300" : "border-white/15 text-slate-300"}`} data-testid="pa-status">
          {confirmed ? (buy.volumeConfirmed ? "XÁC NHẬN KỸ THUẬT + KHỐI LƯỢNG" : "XÁC NHẬN KỸ THUẬT") : label}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 md:grid-cols-4">
        <div className="rounded border border-white/10 p-1.5"><p className="text-[10px] text-slate-500">Cấu trúc ngày</p>
          <p className="text-[11px] font-semibold">{result ? TREND_LABEL[result.trend.state] : "—"}</p>
          {result?.trend.broken && <p className="text-[10px] text-amber-300">Giá đã đóng cửa phá đỉnh/đáy cấu trúc gần nhất</p>}</div>
        <div className="rounded border border-white/10 p-1.5"><p className="text-[10px] text-slate-500">Mẫu nến phiên cuối</p><p className="text-[11px] font-semibold">{patterns.length ? patterns.join(" · ") : "Không có"}</p></div>
        <div className="rounded border border-white/10 p-1.5"><p className="text-[10px] text-slate-500">Khối lượng phiên cuối</p>
          <p className="text-[11px] font-semibold" data-testid="pa-last-volume">RVOL {x2(lastVol?.rvol)}× · tăng/giảm {x2(lastVol?.upDownRatio)}</p></div>
        <div className="rounded border border-white/10 p-1.5"><p className="text-[10px] text-slate-500">Sàn / bước giá</p><p className="text-[11px] font-semibold">{venue ? `${venue} · ${venueTickLabel(venue)}` : "Chưa xác định"}</p></div>
      </div>
      {buy.setup && result && <SetupCard setup={buy.setup} lastIndex={result.trend.asOfIndex} closed={closed} />}
      {blockers.length > 0 && <p className="mt-2 text-[10px] leading-relaxed text-amber-200/90">{blockers.join(" · ")}</p>}
      <p className={`mt-2 rounded border px-2 py-1 text-[10px] leading-relaxed ${PA_VOL_R1.verdict === "ĐẠT" ? "border-emerald-400/40 text-emerald-200" : "border-amber-400/40 text-amber-200"}`} data-testid="pa-validation">
        <b>{PA_VOL_R1.test} · {PA_VOL_R1.verdict}</b> — {PA_VOL_R1.summaryVi}
      </p>
      <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
        Theo sách: xu hướng → vùng hỗ trợ/kháng cự → mẫu hình → vào khi giá đóng cửa phá mức kích hoạt → cắt lỗ dưới mẫu hình → chốt tại kháng cự gần nhất, bỏ qua nếu lời : lỗ &lt; 1,5;
        khối lượng phải đồng thuận xu hướng và tăng vọt khi phá vỡ. Không cộng Điểm Elite, không thay kiểm tra thanh khoản / quản trị rủi ro, không tự đặt lệnh.
      </p>
    </div>
  );
}
