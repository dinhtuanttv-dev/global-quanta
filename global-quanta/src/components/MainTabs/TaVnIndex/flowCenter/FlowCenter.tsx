// Trung tâm Dòng tiền (T-053/T-054, docs/dong-tien/01_DAC_TA.md) — chỉ hiện khi Gateway báo taFlowCenter === true.
// Hàng rào: chỉ gọi API khi tab Dòng tiền ĐANG HIỆN (active — ngăn dưới chart dựng sẵn mọi tab, chỉ ẩn bằng hidden; tab con
// Phân tích ẩn bằng display:none); không gọi detail=full (120 phiên phút); IFE chỉ khi bấm; không tự bật lớp chart; thiếu = "—".
import { useMemo, useState } from "react";
import useSWR from "swr";
import { fetchMarketJson } from "../../../../services/marketDataClient";
import { useVolumeAnalysis, type VolumeAnalysis } from "../../../../hooks/useVolumeAnalysis";
import type { ResearchOverview, ResearchSymbol } from "../../../../hooks/useResearch";
import type { ForeignDay } from "../../../../hooks/useTaFlow";
import type { Analysis, FlowMinute } from "../../../../lib/quant-core";
import OrderFlowPanel from "../OrderFlowPanel";
import IntentFootprintPanel from "../../SieuQuetAI/IntentFootprintPanel";
import {
  foreignNet5, liquidityView, researchValue, sessionVolumeFrom, sourceRows, STEALTH_Z, structureView, summarize, tapeCoverage,
  type FBar, type SourceState, type StructureView, type TapeCoverage, type ZoneLite, type ZoneView,
} from "./flowModel";
import { FLOW_EVIDENCE } from "./flowEvidence";
import { closeLocation, flowStateView } from "./flowState";
import { FlowStateCard, FlowStrip } from "./FlowStateViews";
import { PressureSection } from "./PressureViews";
import { BookGauge } from "./BookGauge";
import type { BookQuote } from "./bookModel";
import { CycleChart } from "./CycleChart";

export type FlowSection = "summary" | "structure" | "tape" | "pressure" | "large" | "market" | "evidence";
const SECTIONS: { id: FlowSection; label: string; stockOnly?: boolean; pressureOnly?: boolean }[] = [
  { id: "summary", label: "Tổng hợp" }, { id: "structure", label: "Cấu trúc" }, { id: "tape", label: "Dòng lệnh", stockOnly: true },
  { id: "pressure", label: "Áp lực", stockOnly: true, pressureOnly: true },
  { id: "large", label: "Dòng lớn", stockOnly: true }, { id: "market", label: "Thị trường" }, { id: "evidence", label: "Bằng chứng" },
];

export interface FlowCenterProps {
  /** Tab Dòng tiền đang thực sự hiện trên màn hình — false -> không gọi API nào. */
  active: boolean;
  ticker: string;
  isIndex: boolean;
  timeframe: string;
  bars: FBar[];
  /** OB / FVG còn hiệu lực trên TOÀN chuỗi (không phải 10 vùng vẽ trên chart). */
  obs: ZoneLite[];
  fvgs: ZoneLite[];
  /** Dữ liệu /ta-flow (cùng khoá SWR với lớp chart) — null khi chưa tải. */
  flow: { data: { minutes: FlowMinute[]; largePrintThreshold: number | null; foreign: ForeignDay[]; coverage: { requestedSessions: number; tickSessions: number } | null } | null; isLoading: boolean; error: string | null };
  /** true khi lớp Order Flow / Khối ngoại đang bật hoặc người dùng đã bấm "Tải dòng lệnh" cho đúng mã này. */
  tapeLoaded: boolean;
  onLoadTape: () => void;
  orderFlow: Analysis["orderFlow"];
  foreignNote: string | null;
  /** T-058 FEATURE_TA_FLOW_STATE: thẻ trạng thái FS-v1 + dải nhịp 20 phiên + dòng "Lệnh lớn hôm nay". Mặc định false = y như #629. */
  v2?: boolean;
  /** T-065 FEATURE_FLOW_PRESSURE: mục "Áp lực" (làn 60 phiên, khung theo sàn, chu kỳ trong phiên). Mặc định false = không có mục, y như main. */
  pressure?: boolean;
  /** T-065 ĐĐ PR 8: sổ lệnh mới nhất của mã đang xem từ luồng giá của chart (0 request mới) -> đồng hồ áp lực sổ lệnh trong mục Áp lực. */
  book?: { quote: BookQuote | null; receivedAt: number | null; session: string | null } | null;
  /** Gateway bật FEATURE_BOOK_RECORDER: đồng hồ lấy thêm lịch sử theo phút từ /book-minutes. */
  bookHistory?: boolean;
  /** T-065 ĐĐ PR 9 FEATURE_FLOW_BAND: dải sai số 80% cho tỷ lệ chủ động BVC trên làn Áp lực. */
  band?: boolean;
}

const opts = { revalidateOnFocus: false, dedupingInterval: 60_000, refreshInterval: 5 * 60_000 };
/** Cùng khoá + fetcher + kiểu với useResearchSymbol / useResearchOverview -> dùng chung bộ đệm, không phụ thuộc công tắc "AI nghiên cứu". */
export function useResearchSym(symbol: string | null) {
  return useSWR<ResearchSymbol>(symbol ? ["research-symbol", symbol] : null, () => fetchMarketJson<ResearchSymbol>(`/api/market/research/${encodeURIComponent(symbol!)}`), opts);
}
export function useOverview(on: boolean) {
  return useSWR<ResearchOverview>(on ? "research-overview" : null, () => fetchMarketJson<ResearchOverview>("/api/market/research/overview"), opts);
}

const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const fmt = (x: number | null | undefined, d = 2) => (!fin(x) ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: d }));
const bn = (x: number | null | undefined, d = 1) => (!fin(x) ? "—" : `${(x / 1e9).toLocaleString("vi-VN", { maximumFractionDigits: d })} tỷ`);
const pctS = (x: number | null | undefined) => (!fin(x) ? "—" : `${Math.round(x * 100)}%`);
const tone = (x: number | null | undefined) => (!fin(x) || x === 0 ? "text-slate-200" : x > 0 ? "text-emerald-300" : "text-rose-300");
const errMsg = (e: unknown) => String((e as Error)?.message ?? e);

export function Kpi({ label, value, sub, cls = "text-slate-200", testId }: { label: string; value: string; sub?: string; cls?: string; testId?: string }) {
  return (
    <div className="min-w-[96px] px-2 py-1 rounded-md" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }} data-testid={testId}>
      <p className="text-[11px] text-slate-400">{label}</p>
      <p className={`text-[12px] font-mono font-semibold ${cls}`} data-testid={testId ? `${testId}-v` : undefined}>{value}</p>
      {sub && <p className="text-[11px] text-slate-500" data-testid={testId ? `${testId}-s` : undefined}>{sub}</p>}
    </div>
  );
}

export default function FlowCenter(p: FlowCenterProps) {
  const [section, setSection] = useState<FlowSection>("summary");
  const visible = SECTIONS.filter((s) => !(p.isIndex && s.stockOnly) && !(s.pressureOnly && p.pressure !== true));
  const active = visible.some((s) => s.id === section) ? section : "summary";
  // Nền chung theo mã: KL ngày (summary, không nến phút) + research (KV). Chỉ số: Market Intel thay cho hai nguồn này.
  const stockOn = p.active && !p.isIndex;
  const vol = useVolumeAnalysis(stockOn ? p.ticker : null, stockOn, "summary");
  const res = useResearchSym(stockOn ? p.ticker : null);
  const ov = useOverview(p.active && (p.isIndex || active === "market"));
  const v = vol.data ?? null;
  const rvol = v ? (v.today.rvolMode === "intraday" ? v.today.rvolTimeAdjusted : v.today.rvol20) : null;
  // Phiên đang chạy: nến cuối của bars30 là nến ghép dở (KL/GT một phần) -> bỏ khỏi thanh khoản thoát.
  const liq = v ? liquidityView(v.partialToday ? v.trend.bars30.slice(0, -1) : v.trend.bars30) : null;
  const stealth20 = researchValue(res.data?.features, "stealth20");
  const structure = useMemo(() => (p.active ? structureView(p.bars, p.obs, { isIndex: p.isIndex, fvgs: p.fvgs }) : null), [p.active, p.bars, p.obs, p.fvgs, p.isIndex]);
  const tape = useMemo(() => {
    if (!p.flow.data) return null;
    const first = tapeCoverage(p.flow.data.minutes);
    return tapeCoverage(p.flow.data.minutes, { session: first.session ?? undefined, sessionVolume: sessionVolumeFrom(p.bars, first.session) });
  }, [p.flow.data, p.bars]);
  const tapeState: SourceState = !p.tapeLoaded ? "idle" : p.flow.error ? "error" : p.flow.isLoading && !p.flow.data ? "loading" : "ok";
  const largeState: SourceState = res.error ? "error" : !res.data ? "loading" : "ok";
  const ic = ov.data?.intel?.current ?? null;

  return (
    <div className="rounded-xl p-2 space-y-2" style={{ background: "var(--q-surface-1)", border: "1px solid var(--q-line-2)" }} data-testid="flow-center">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
        <span className="font-semibold text-slate-100">Dòng tiền · {p.ticker}</span>
        <span className="text-slate-400" data-testid="flow-asof">
          {p.isIndex ? `chế độ chỉ số (không có dòng lệnh theo mã) · Market Intel ${ic?.date ?? "—"}`
            : `KL ngày đã chốt ${v?.coverage?.lastClosedSession ?? "—"}${v?.partialToday ? " (+ phiên đang chạy)" : ""} · ngoại ${v?.foreign.lastSettledDate ?? "—"} · research ${res.data?.asOf ?? "—"}${tape?.session ? ` · tick ${tape.session}` : ""}`}
        </span>
        <span className="ml-auto text-slate-500">Mô tả, chưa kiểm định</span>
      </div>

      {p.isIndex ? (
        <div className="flex flex-wrap gap-1.5" data-testid="flow-kpis">
          <Kpi label="Impulse 2.0" value={fmt(ic?.impulse2, 0)} testId="kpi-impulse" />
          <Kpi label="Độ rộng trên MA20" value={fin(ic?.breadth) ? `${fmt(ic?.breadth, 0)}%` : "—"} testId="kpi-breadth" />
          <Kpi label="Dòng lớn TT zLd5" value={fmt(ic?.zLd5)} cls={tone(ic?.zLd5)} testId="kpi-zld5" />
          <Kpi label="Ngoại TT zFr5" value={fmt(ic?.zFr5)} cls={tone(ic?.zFr5)} testId="kpi-zfr5" />
          <Kpi label="Ngày phân phối 25P" value={ic ? String(ic.dist25) : "—"} testId="kpi-dist" />
          {ov.error && <p className="text-[11px] text-amber-300 self-center">⚠ Market Intel: {errMsg(ov.error)}</p>}
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5" data-testid="flow-kpis">
          <Kpi label={v?.today.rvolMode === "intraday" ? "RVOL cùng giờ" : "RVOL20"} value={fmt(rvol)} sub={rvol === null && v?.today.rvolMode === "intraday" ? "chưa có mẫu cùng giờ" : undefined} testId="kpi-rvol" cls={fin(rvol) && rvol >= 1.5 ? "text-amber-300" : "text-slate-200"} />
          <Kpi label="GTGD TB20" value={bn(liq?.avgValue20)} sub={liq?.p10Value20 !== null && liq?.p10Value20 !== undefined ? `ngày xấu P10 ${bn(liq.p10Value20)}` : undefined} testId="kpi-value" />
          {p.v2 && <Kpi label="Giá phiên" value={fin(v?.today.changePct) ? `${v!.today.changePct! >= 0 ? "+" : ""}${fmt(v!.today.changePct)}%` : "—"} sub={clvLabel(closeLocation(lastBarOf(p.bars, v?.today.date)))} cls={tone(v?.today.changePct)} testId="kpi-price" />}
          <Kpi label="CMF20" value={fmt(v?.trend.cmf20)} cls={tone(v?.trend.cmf20)} testId="kpi-cmf" />
          <Kpi label="Ngoại 5 phiên" value={bn(foreignNet5(v?.foreign))} cls={tone(foreignNet5(v?.foreign))} testId="kpi-foreign" />
          <Kpi label="Stealth 20 (sổ)" value={largeState === "ok" ? fmt(stealth20) : largeState === "loading" ? "…" : "—"}
            sub={largeState === "loading" ? "đang tải" : largeState === "error" ? "lỗi tải research" : stealth20 === null ? "0 / thiếu cửa sổ: không phân biệt được" : `ngưỡng ±${STEALTH_Z} · MF-r1 KHÔNG ĐẠT (mô tả)`} cls={tone(stealth20)} testId="kpi-stealth" />
          <Kpi label="Amihud (|r|/tỷ)" value={fin(liq?.amihud) ? liq!.amihud!.toExponential(1) : "—"} testId="kpi-amihud" />
          {vol.error && <p className="text-[11px] text-amber-300 self-center">⚠ KL ngày: {errMsg(vol.error)}</p>}
        </div>
      )}

      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Mục Dòng tiền">
        {visible.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={active === s.id} className="ws-btn" aria-pressed={active === s.id} onClick={() => setSection(s.id)} data-testid={`flow-tab-${s.id}`}>{s.label}</button>
        ))}
      </div>

      <div className="text-[11px] text-slate-300" role="tabpanel">
        {active === "summary" && <SummaryView v={v} res={res.data ?? null} largeState={largeState} structure={structure} tape={tape} tapeState={tapeState} rvol={rvol} isIndex={p.isIndex} timeframe={p.timeframe} v2={p.v2 === true} bars={p.bars} />}
        {active === "structure" && <StructureSection s={structure} timeframe={p.timeframe} />}
        {active === "tape" && <TapeSection {...p} cov={tape} />}
        {active === "pressure" && p.book && <BookGauge ticker={p.ticker} active={p.active} quote={p.book.quote} receivedAt={p.book.receivedAt} streamSession={p.book.session} history={p.bookHistory === true} />}
        {active === "pressure" && <PressureSection ticker={p.ticker} active={p.active} bars={p.bars} timeframe={p.timeframe} band={p.band === true}>{(d) => <CycleChart detail={d} />}</PressureSection>}
        {active === "large" && <LargeSection res={res.data ?? null} error={res.error} ticker={p.ticker} active={p.active} />}
        {active === "market" && <MarketSection ov={ov.data ?? null} error={ov.error} />}
        {active === "evidence" && <EvidenceSection />}
      </div>
    </div>
  );
}

const posVi = (s: StructureView | null) => (!s?.position ? "—" : s.position === "above" ? "trên vùng giá trị" : s.position === "below" ? "dưới vùng giá trị" : "trong vùng giá trị");

/** Nến NGÀY của một phiên từ nến chart: gộp mọi nến cùng ngày (khung phút) — khung tuần/tháng không khớp ngày -> null. */
export const lastBarOf = (bars: FBar[], date: string | null | undefined) => {
  if (!date) return null;
  const same = bars.filter((b) => b.date.slice(0, 10) === date);
  if (!same.length) return null;
  return { high: Math.max(...same.map((b) => b.high)), low: Math.min(...same.map((b) => b.low)), close: same[same.length - 1].close };
};
const clvLabel = (c: number | null) => (c === null ? undefined : c >= 0.3 ? "đóng gần đỉnh nến" : c <= -0.3 ? "đóng gần đáy nến" : "đóng giữa nến");

export function SummaryView({ v, res, largeState, structure, tape, tapeState, rvol, isIndex, timeframe, v2, bars }: {
  v: VolumeAnalysis | null; res: ResearchSymbol | null; largeState: SourceState; structure: StructureView | null; tape: TapeCoverage | null; tapeState: SourceState; rvol: number | null; isIndex: boolean; timeframe: string;
  v2: boolean; bars: FBar[];
}) {
  const rows = isIndex ? [] : sourceRows({
    priceVolume: v ? { obv: v.trend.obvDirection, cmf20: v.trend.cmf20, upDown20: v.trend.upDownVolumeRatio20, rvol, avgVolume20: v.trend.ma20Volume } : null,
    tape, tapeState,
    large: res ? { stealth20: researchValue(res.features, "stealth20"), stealth5: researchValue(res.features, "stealth5"), netIntent: researchValue(res.features, "netIntent") } : null,
    largeState,
    ...(v2 ? { largeNow: res ? researchValue(res.features, "zLarge") : null } : {}),
    foreign: v ? { net5Val: foreignNet5(v.foreign), streakDir: v.foreign.streak.direction, streak: v.foreign.streak.sessions } : null,
  });
  const s = summarize(rows, isIndex ? null : rvol);
  const fsView = v2 && !isIndex ? flowStateView(res?.flowSeries) : null;
  return (
    <div className="space-y-1" data-testid="flow-summary">
      {v2 && !isIndex && (
        <FlowStateCard view={fsView} ctx={{
          position: structure?.position ?? null, foreign5: foreignNet5(v?.foreign), changePct: v?.today.changePct ?? null,
          clv: closeLocation(lastBarOf(bars, v?.today.date)), asOf: res?.asOf ?? null,
          activeSignals: res ? [...new Set(res.recentSignals.filter((x) => x.date === res.asOf && !/^STEALTH/.test(x.signal)).map((x) => `${x.label}${x.direction < 0 ? " (bán)" : x.direction > 0 ? " (mua)" : ""}`))] : [],
        }} />
      )}
      {isIndex ? <p className="text-slate-200" data-testid="flow-summary-text">Chỉ số không có dòng lệnh theo mã: xem thanh KPI và mục Thị trường.</p>
        : <p className="text-slate-200" data-testid="flow-summary-text">{s.text}</p>}
      {s.conflict && <p className="text-amber-300" data-testid="flow-conflict">Trái chiều: {s.up.join(", ")} ngược với {s.down.join(", ")} — không nhóm nào được cộng dồn.</p>}
      {rows.length > 0 && (
        <table className="w-full"><tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t" style={{ borderColor: "var(--q-line-2)" }} data-testid={`flow-row-${r.id}`}>
              <td className="py-0.5 pr-2 text-slate-400 whitespace-nowrap">{r.label}</td>
              <td className={`py-0.5 pr-2 font-mono ${r.dir === 1 ? "text-emerald-300" : r.dir === -1 ? "text-rose-300" : "text-slate-400"}`}>{r.dir === 1 ? "▲ mua" : r.dir === -1 ? "▼ bán" : r.dir === 0 ? "trung tính" : "—"}</td>
              <td className="py-0.5 text-slate-300">{r.detail}</td>
            </tr>
          ))}
        </tbody></table>
      )}
      <p className="text-slate-400" data-testid="flow-position">Vị trí giá (khung {timeframe}, không phải hướng dòng tiền): {posVi(structure)}{fin(structure?.pocDistAtr) ? ` · cách POC ${fmt(structure!.pocDistAtr)} ATR (POC ${structure!.bars} nến ${timeframe}, khác POC 20 phiên của research)` : ""}.</p>
      {v2 && !isIndex && res?.flowSeries && res.flowSeries.length >= 2 && <FlowStrip series={res.flowSeries} foreign={v?.foreign.netSeries20 ?? []} />}
      <p className="text-slate-500">Mỗi dòng là MỘT nhóm nguồn: OBV, CMF và KL tăng/giảm cùng sinh từ giá × KL nên chỉ tính một lần. Các nhóm có thể lệch ngày (xem dòng ngày dữ liệu phía trên).{v2 ? " \"Lệnh lớn hôm nay\" và \"Dòng lệnh\" cùng lấy từ dòng lệnh của phiên — không phải hai xác nhận độc lập." : ""} Không phải khuyến nghị mua / bán.</p>
    </div>
  );
}

function ZoneLine({ z, kind, side }: { z: ZoneView; kind: string; side: string }) {
  return <p>{kind} {z.dir === "bullish" ? "tăng" : "giảm"} {side}: {fmt(z.bottom)}–{fmt(z.top)}{z.date ? ` (gốc ${z.date})` : ""}{z.inside ? " · giá đang nằm trong vùng" : ` · cách ${fmt(z.distAtr)} ATR`} · trong vùng giá trị {pctS(z.overlapVa)}</p>;
}

export function StructureSection({ s, timeframe }: { s: StructureView | null; timeframe: string }) {
  if (!s) return <p className="text-slate-400">Cần ≥ 20 nến hợp lệ để dựng cấu trúc.</p>;
  return (
    <div className="space-y-0.5" data-testid="flow-structure">
      <p className="text-slate-400">Volume Profile {s.bars} nến khung {timeframe}, phân bổ tam giác như chart (KL theo nến, xấp xỉ — không phải footprint).</p>
      <p>POC <b className="font-mono">{fmt(s.poc)}</b> · VAH {fmt(s.vah)} · VAL {fmt(s.val)} · giá {posVi(s)} · cách POC {fmt(s.pocDistAtr)} ATR (ATR14 {fmt(s.atr)})</p>
      <p>Nút KL cao (HVN) {s.hvn.length ? s.hvn.map((x) => fmt(x)).join(", ") : "—"} · nút KL thấp (LVN) {s.lvn.length ? s.lvn.map((x) => fmt(x)).join(", ") : "—"}</p>
      {s.avwap && <p>AVWAP neo đáy thấp nhất {s.avwap.anchor}: {fmt(s.avwap.value)} · giá cách {fmt(s.avwap.distAtr)} ATR</p>}
      {s.obAt && <ZoneLine z={s.obAt} kind="OB" side="đang chứa giá" />}
      {s.obAbove ? <ZoneLine z={s.obAbove} kind="OB" side="gần nhất phía trên" /> : <p className="text-slate-400">Không có OB còn hiệu lực phía trên.</p>}
      {s.obBelow ? <ZoneLine z={s.obBelow} kind="OB" side="gần nhất phía dưới" /> : <p className="text-slate-400">Không có OB còn hiệu lực phía dưới.</p>}
      {s.fvgAbove && <ZoneLine z={s.fvgAbove} kind="FVG" side="gần nhất phía trên" />}
      {s.fvgBelow && <ZoneLine z={s.fvgBelow} kind="FVG" side="gần nhất phía dưới" />}
      <p className="text-slate-500">OBP-r1 KHÔNG ĐẠT: OB chỉ là vùng tham chiếu. Vẽ lên chart bằng lớp SMC / Volume Profile / AVWAP sẵn có.</p>
    </div>
  );
}

export function TapeSection(p: FlowCenterProps & { cov: TapeCoverage | null }) {
  if (!p.tapeLoaded) {
    return (
      <div className="space-y-1" data-testid="flow-tape-idle">
        <p className="text-slate-400">Dòng lệnh theo phút chỉ tải khi bạn yêu cầu (20 phiên, dùng chung dữ liệu với lớp Order Flow của chart).</p>
        <button type="button" className="ws-btn" onClick={p.onLoadTape} data-testid="flow-load-tape">Tải dòng lệnh</button>
      </div>
    );
  }
  const cov = p.cov;
  return (
    <div className="space-y-1.5" data-testid="flow-tape">
      {cov && cov.basis === "NONE" && <p className="text-slate-400" data-testid="flow-tape-coverage">Không có tick trong 20 phiên gần nhất.</p>}
      {cov && cov.basis !== "NONE" && (
        <p data-testid="flow-tape-coverage">
          Phiên {cov.session}: ghi được <b className="font-mono">{pctS(cov.observedPct)}</b> KL phiên (so với nến) · trong đó khớp liên tục có chiều {pctS(cov.signedPct)} · đấu giá ATO/ATC {pctS(cov.auctionPct)} (không tính vào delta; giờ đấu giá theo quy ước Gateway)
          {fin(cov.observedRaw) && cov.observedRaw > 1.05 && <span className="text-amber-300" data-testid="flow-tape-over"> · tick vượt KL nến ({pctS(cov.observedRaw)}) — kiểm dữ liệu</span>}
          {cov.basis === "TICK" ? <> · delta tick phiên <b className={`font-mono ${tone(cov.delta)}`}>{fmt(cov.delta, 0)}</b> cp</> : <span className="text-amber-300"> · chưa đủ phủ (cần ≥ 50% KL phiên và ≥ 50% có chiều): không kết luận chiều</span>}
        </p>
      )}
      <OrderFlowPanel enabled loading={p.flow.isLoading} error={p.flow.error} orderFlow={p.orderFlow} largePrintThreshold={p.flow.data?.largePrintThreshold ?? null}
        foreign={p.flow.data?.foreign ?? []} coverage={p.flow.data?.coverage ?? null} foreignNote={p.foreignNote} />
      <p className="text-slate-500">Số trong thẻ Order Flow tính theo nến của khung chart ({p.timeframe}); "delta tick phiên" ở trên tính riêng cho một phiên — hai đại lượng khác kỳ. CVD phân kỳ (BVC ngày): KHÔNG ĐẠT.{!p.orderFlow ? " Bật lớp Order Flow để có CVD, VPIN, hấp thụ." : ""}</p>
    </div>
  );
}

export function LargeSection({ res, error, ticker, active }: { res: ResearchSymbol | null; error: unknown; ticker: string; active: boolean }) {
  const [ife, setIfe] = useState(false);
  if (error) return <p className="text-amber-300">⚠ Research {ticker}: {errMsg(error)}</p>;
  if (!res) return <p className="text-slate-400">Đang tải research…</p>;
  const f = (n: string) => researchValue(res.features, n);
  const recent = res.recentSignals.filter((s) => /STEALTH/.test(s.signal)).slice(0, 5);
  return (
    <div className="space-y-1" data-testid="flow-large">
      <p>Stealth 20 <b className={`font-mono ${tone(f("stealth20"))}`}>{fmt(f("stealth20"))}</b> · Stealth 5 <b className={`font-mono ${tone(f("stealth5"))}`}>{fmt(f("stealth5"))}</b> (ngưỡng tín hiệu ±{STEALTH_Z}) · dòng tay to zLarge {fmt(f("zLarge"))} · ý đồ ròng (HMM) {fmt(f("netIntent"))} · phương pháp {res.method ?? "—"} · dữ liệu {res.asOf ?? "—"}</p>
      <p className="text-slate-400">Stealth "—" = kho ghi 0, không phân biệt được thiếu cửa sổ với trung tính.</p>
      {recent.length > 0 && (
        <ul className="list-disc pl-4" data-testid="flow-stealth-signals">
          {recent.map((s) => <li key={`${s.date}${s.signal}`}>{s.date} · {s.label} · {s.direction > 0 ? "mua" : s.direction < 0 ? "bán" : "—"} · điểm {fmt(s.score)}{Object.entries(s.outcomes).map(([h, o]) => ` · T+${h} vượt trội so VN-Index ${o.excess === null ? "—" : `${(o.excess * 100).toFixed(1)}%`}${o.hit === null ? "" : o.hit ? " (đúng)" : " (sai)"}`).join("")}</li>)}
        </ul>
      )}
      {active && (ife ? <IntentFootprintPanel symbol={ticker} /> : <button type="button" className="ws-btn" onClick={() => setIfe(true)} data-testid="flow-load-ife">Phân tích ý đồ (IFE)</button>)}
      <p className="text-slate-500">Hai định nghĩa lệnh lớn khác nhau: p99 kích thước tick (mục Dòng lệnh) và phút KL cao p95 (Stealth / research). Kết quả trên là sổ nghiên cứu: tính từ đóng cửa ngày tín hiệu, so VN-Index, chưa trừ phí. MF-r1 (vào lệnh mở cửa T+1, sau phí): KHÔNG ĐẠT — Stealth chỉ là mô tả.</p>
    </div>
  );
}

export function MarketSection({ ov, error }: { ov: ResearchOverview | null; error: unknown }) {
  if (error) return <p className="text-amber-300">⚠ Market Intel: {errMsg(error)}</p>;
  if (!ov) return <p className="text-slate-400">Đang tải bối cảnh thị trường…</p>;
  const c = ov.intel?.current ?? null;
  if (!c) return <p className="text-slate-400">Chưa có Market Intelligence.</p>;
  return (
    <div className="space-y-0.5" data-testid="flow-market">
      <p>Ngày {c.date}: Impulse {fmt(c.impulse, 0)} · Impulse 2.0 {fmt(c.impulse2, 0)} · độ rộng trên MA20 {fmt(c.breadth, 0)}% · trạng thái {c.regime ?? "—"}</p>
      <p>Dấu chân dòng lớn 5 phiên zLd5 <b className={`font-mono ${tone(c.zLd5)}`}>{fmt(c.zLd5)}</b> · ngoại zFr5 <b className={`font-mono ${tone(c.zFr5)}`}>{fmt(c.zFr5)}</b> · ngày phân phối 25 phiên {c.dist25} · tích luỹ {c.acc25}{c.effortNoResult ? " · nỗ lực không kết quả" : ""}</p>
      {fin(c.risk) && <p>Rủi ro rút tiền {fmt(c.risk, 0)}</p>}
      <p className="text-slate-500">Impulse 2.0 và Trading Matrix cùng dùng zLd5 — không phải hai xác nhận độc lập. Độ rộng ở đây là % mã trên MA20 (Market Intel), khác độ rộng MA50 của Pring PI-2. Dòng tiền ngành: xem tab Ngành (chưa nhúng để không kích dựng RRG nặng).</p>
    </div>
  );
}

export function EvidenceSection() {
  return (
    <table className="w-full" data-testid="flow-evidence">
      <thead><tr className="text-slate-400 text-left"><th className="pr-2 font-normal">Chỉ báo</th><th className="pr-2 font-normal">Kết luận</th><th className="font-normal">Kết quả</th></tr></thead>
      <tbody>
        {FLOW_EVIDENCE.map((e) => (
          <tr key={e.id} className="border-t align-top" style={{ borderColor: "var(--q-line-2)" }} title={e.source} data-testid={`ev-${e.id}`}>
            <td className="py-0.5 pr-2">{e.indicator}</td>
            <td className={`py-0.5 pr-2 whitespace-nowrap ${e.verdict === "KHÔNG ĐẠT" ? "text-rose-300" : e.verdict === "Mô tả" ? "text-slate-400" : "text-amber-300"}`}>{e.verdict}</td>
            <td className="py-0.5 text-slate-300">{e.result}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
