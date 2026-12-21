// T-102 — Trung tâm Dòng tiền v3 (cờ flowCenterV3): khung A–G theo bảng Thời gian (6 câu × 3 chip) + bề mặt 3D, tái dùng nguyên các mục nghiệp vụ của FlowCenter.
// MÔ TẢ, chưa kiểm định. Khối đóng không tạo request riêng; nguồn dùng chung (KL ngày, research) giữ cách FlowCenter đang làm.
import { useMemo, useState, type ReactNode } from "react";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { buildFlowAnswers, FLOW_VALIDATION_LINES, type FlowAnswerInput } from "../../../../lib/flow-center/answers";
import { prepareClosedDaily } from "../../../../lib/flow-center/prepareDaily";
import { buildRvSurface, rvSummary } from "../../../../lib/flow-center/realizedVol";
import { buildVolumeSurface, volumeSummary } from "../../../../lib/flow-center/volumeSurface";
import type { FlowAnswer, SurfaceGrid, SurfaceMode } from "../../../../lib/flow-center/types";
import { useVolumeAnalysis } from "../../../../hooks/useVolumeAnalysis";
import { MissingNote, QaBlock, QualityChips, SectionNav, useCollapsed, useNavRoot, type QaSection } from "../shared/analysisUi";
import {
  EvidenceSection, Kpi, LargeSection, MarketSection, StructureSection, SummaryView, TapeSection, useOverview, useResearchSym, type FlowCenterProps,
} from "./FlowCenter";
import { foreignNet5, liquidityView, priceVolumeDir, researchValue, sessionVolumeFrom, STEALTH_Z, structureView, tapeCoverage, type SourceState } from "./flowModel";
import { flowStateView } from "./flowState";
import { PressureSection, usePressure } from "./PressureViews";
import { BookGauge } from "./BookGauge";
import { CycleChart } from "./CycleChart";
import FlowSurface3D from "./FlowSurface3D";
import "../shared/analysisUi.css";
import "../elliottV2.css";
import "./flowCenterV3.css";

const COLLAPSE_KEY = "gq.flow-center.v3.collapsed.1";
const MODE_KEY = "gq:flow:surface-mode";
const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const fmt = (x: number | null | undefined, d = 2) => (!fin(x) ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: d }));
const bn = (x: number | null | undefined, d = 1) => (!fin(x) ? "—" : `${(x / 1e9).toLocaleString("vi-VN", { maximumFractionDigits: d })} tỷ`);
const tone = (x: number | null | undefined) => (!fin(x) || x === 0 ? "text-slate-200" : x > 0 ? "text-emerald-300" : "text-rose-300");
const dmy = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const errMsg = (e: unknown) => String((e as Error)?.message ?? e);

export interface FlowCenterV3Props extends FlowCenterProps {
  /** Nến Ngày đã điều chỉnh (nguồn của bề mặt) — độc lập với khung chart đang xem. */
  dailyBars: OhlcvBar[];
  dailyLastPartial?: boolean;
  replayDate?: string | null;
}

function AnswerCards({ answers }: { answers: FlowAnswer[] }) {
  return (
    <div className="ew2-answers" data-testid="fc3-answers">
      {answers.map((a) => (
        <article key={a.id} className="ew2-answer" data-testid={`fc3-answer-${a.id}`}>
          <h4 className="ew2-q">{a.title}</h4>
          <p className="ew2-a">{a.text}</p>
          <p className="ew2-basis">n = {a.n} · {a.basis}</p>
          <QualityChips axes={a.quality} />
          {a.details.length ? <details className="ew2-details"><summary>Xem căn cứ</summary><ul className="ew2-list">{a.details.map((x) => <li key={x}>{x}</li>)}</ul></details> : null}
        </article>
      ))}
    </div>
  );
}

const readMode = (): SurfaceMode => { try { return localStorage.getItem(MODE_KEY) === "volume" ? "volume" : "rv"; } catch { return "rv"; } };

export default function FlowCenterV3(p: FlowCenterV3Props) {
  const root = useNavRoot();
  const rootRef = root as unknown as React.RefObject<HTMLElement | null>;
  const [collapsed, toggle] = useCollapsed(COLLAPSE_KEY);
  const [mode, setModeState] = useState<SurfaceMode>(readMode);
  const setMode = (m: SurfaceMode) => { setModeState(m); try { localStorage.setItem(MODE_KEY, m); } catch { /* riêng tư */ } };
  const open = (k: string) => !collapsed.has(`fc3-${k}`);

  // Nguồn dùng chung (giữ đúng điều kiện của FlowCenter).
  const stockOn = p.active && !p.isIndex;
  const vol = useVolumeAnalysis(stockOn ? p.ticker : null, stockOn, "summary");
  const res = useResearchSym(stockOn ? p.ticker : null);
  const ov = useOverview(p.active && (p.isIndex || open("f")));
  const lane = usePressure(p.ticker, p.active && !p.isIndex && p.pressure === true && open("e"), null);
  const v = vol.data ?? null;
  const rvol = v ? (v.today.rvolMode === "intraday" ? v.today.rvolTimeAdjusted : v.today.rvol20) : null;
  const liq = v ? liquidityView(v.partialToday ? v.trend.bars30.slice(0, -1) : v.trend.bars30) : null;
  const stealth20 = researchValue(res.data?.features, "stealth20");
  const largeState: SourceState = res.error ? "error" : !res.data ? "loading" : "ok";
  const structure = useMemo(() => (p.active ? structureView(p.bars, p.obs, { isIndex: p.isIndex, fvgs: p.fvgs }) : null), [p.active, p.bars, p.obs, p.fvgs, p.isIndex]);
  const tape = useMemo(() => {
    if (!p.flow.data) return null;
    const first = tapeCoverage(p.flow.data.minutes);
    return tapeCoverage(p.flow.data.minutes, { session: first.session ?? undefined, sessionVolume: sessionVolumeFrom(p.bars, first.session) });
  }, [p.flow.data, p.bars]);
  const tapeState: SourceState = !p.tapeLoaded ? "idle" : p.flow.error ? "error" : p.flow.isLoading && !p.flow.data ? "loading" : "ok";
  const ic = ov.data?.intel?.current ?? null;

  // Bề mặt: RV luôn tính (rẻ, cho câu A6); bề mặt khối lượng chỉ khi chế độ này và khối C đang mở.
  const prepared = useMemo(() => (p.active && p.dailyBars.length >= 2 ? prepareClosedDaily({ bars: p.dailyBars, lastPartial: p.dailyLastPartial, replayDate: p.replayDate }) : null), [p.active, p.dailyBars, p.dailyLastPartial, p.replayDate]);
  const rvGrid = useMemo(() => (prepared ? buildRvSurface(prepared) : null), [prepared]);
  const volGrid = useMemo(() => (prepared && mode === "volume" && open("c") ? buildVolumeSurface(prepared) : null), [prepared, mode, collapsed]); // eslint-disable-line react-hooks/exhaustive-deps
  const grid: SurfaceGrid | null = mode === "rv" ? rvGrid : volGrid;
  const summaryOf = useMemo(() => (g: SurfaceGrid | null) => (xi: number) => (!g ? null : g.mode === "rv" ? rvSummary(g, xi) : volumeSummary(g, xi)), []);
  const surfaceSummary = useMemo(() => (rvGrid && rvGrid.xs.length ? rvSummary(rvGrid, rvGrid.xs.length - 1) : null), [rvGrid]);
  const rvObs = useMemo(() => (rvGrid ? (rvGrid.z[rvGrid.ys.indexOf(20)] ?? []).filter((x) => x !== null).length : 0), [rvGrid]);

  const fsView = p.v2 === true && !p.isIndex ? flowStateView(res.data?.flowSeries) : null;
  const pressureSessions = (lane.data?.sessions ?? []).filter((s) => s.recon === "OK" && fin(s.ratio));
  const answerInput: FlowAnswerInput = {
    isIndex: p.isIndex, asOf: v?.coverage?.lastClosedSession ?? prepared?.asOf ?? null,
    pv: v ? (() => {
      const pv = { obv: v.trend.obvDirection, cmf20: v.trend.cmf20, upDown20: v.trend.upDownVolumeRatio20, rvol, avgVolume20: v.trend.ma20Volume };
      const valid = (pv.obv === "up" || pv.obv === "down" || (pv.obv === "flat" && (pv.avgVolume20 ?? 1) > 0) ? 1 : 0) + (fin(pv.cmf20) ? 1 : 0) + (fin(pv.upDown20) ? 1 : 0);
      return { dir: priceVolumeDir(pv), valid };
    })() : null,
    liquidity: v && liq ? { rvol, rvolMode: v.today.rvolMode === "intraday" ? "intraday" : "daily", avgValue20: liq.avgValue20, p10Value20: liq.p10Value20, amihud: liq.amihud, sessions: liq.sessions, pairs: liq.pairs } : null,
    state: p.isIndex ? null : { enabled: p.v2 === true, label: fsView?.latest?.state?.label ?? null, bias: fsView?.latest?.state?.bias ?? null, streak: fsView?.streak ?? 0, flipDate: fsView?.lastFlipDate ?? null, days: fsView?.days.filter((d) => d.state).length ?? 0 },
    structure: structure ? { position: structure.position, pocDistAtr: structure.pocDistAtr, bars: structure.bars, avwapDistAtr: structure.avwap?.distAtr ?? null } : null,
    aggressor: p.isIndex ? null : { requested: p.pressure === true && open("e"), loading: lane.isLoading && !lane.data, sessions: pressureSessions.length, latestRatio: pressureSessions.length ? pressureSessions[pressureSessions.length - 1].ratio : null, method: pressureSessions.length ? pressureSessions[pressureSessions.length - 1].method : null },
    surface: surfaceSummary, rvObs,
  };
  const answers = useMemo(() => buildFlowAnswers(answerInput), [JSON.stringify(answerInput)]); // eslint-disable-line react-hooks/exhaustive-deps

  const sections: QaSection[] = [
    { id: "fc3-a", nav: "Tóm tắt", title: "Câu trả lời" },
    { id: "fc3-b", nav: "Nhịp tiền", title: "Nhịp tiền và thanh khoản" },
    { id: "fc3-c", nav: "Bề mặt 3D", title: "Bề mặt 3D: biến động thực hiện và khối lượng theo giá" },
    { id: "fc3-d", nav: "KL theo giá", title: "Cấu trúc khối lượng theo giá" },
    { id: "fc3-e", nav: "Dòng lệnh", title: "Dòng lệnh và áp lực" },
    { id: "fc3-f", nav: "Dòng lớn", title: "Dòng lớn, khối ngoại và thị trường" },
    { id: "fc3-g", nav: "Bằng chứng", title: "Bằng chứng và giới hạn" },
  ];
  const sec = (k: string) => sections.find((s) => s.id === `fc3-${k}`)!;
  const block = (k: string, badge: ReactNode, body: ReactNode) => {
    const s = sec(k);
    return <QaBlock key={s.id} id={s.id} title={`${k.toUpperCase()} · ${s.title}`} badge={badge} collapsed={collapsed.has(s.id)} onToggle={() => toggle(s.id)}>{body}</QaBlock>;
  };

  return (
    <div className="q-ui ew2 fc3" ref={root} data-testid="flow-center-v3">
      <header className="ew2-head">
        <h2 className="ew2-title">Dòng tiền · {p.ticker}</h2>
        <span className="ew2-badge" title={FLOW_VALIDATION_LINES.join("\n")}>MÔ TẢ · chưa kiểm định</span>
      </header>
      <p className="ew2-meta" data-testid="fc3-asof">
        {p.isIndex ? `chế độ chỉ số (không có dòng lệnh theo mã) · Market Intel ${ic?.date ?? "—"}`
          : `khung ${p.timeframe} · KL ngày đã chốt ${dmy(v?.coverage?.lastClosedSession)}${v?.partialToday ? " (+ phiên đang chạy)" : ""} · ngoại ${dmy(v?.foreign.lastSettledDate)} · ${p.dailyBars.length} nến Ngày`}
      </p>
      <SectionNav sections={sections} collapsed={collapsed} onOpen={(id) => toggle(id, true)} root={rootRef} />

      {block("a", `${answers.length} câu trả lời · MÔ TẢ`, <AnswerCards answers={answers} />)}

      {block("b", p.isIndex ? "Chỉ số" : fin(rvol) ? `RVOL ${fmt(rvol)}×` : "—", (
        <div className="ew2-legacy" data-testid="fc3-b">
          {p.isIndex ? (
            <div className="flex flex-wrap gap-1.5" data-testid="flow-kpis">
              <Kpi label="Impulse 2.0" value={fmt(ic?.impulse2, 0)} testId="kpi-impulse" />
              <Kpi label="Độ rộng trên MA20" value={fin(ic?.breadth) ? `${fmt(ic?.breadth, 0)}%` : "—"} testId="kpi-breadth" />
              <Kpi label="Dòng lớn TT zLd5" value={fmt(ic?.zLd5)} cls={tone(ic?.zLd5)} testId="kpi-zld5" />
              <Kpi label="Ngoại TT zFr5" value={fmt(ic?.zFr5)} cls={tone(ic?.zFr5)} testId="kpi-zfr5" />
              <Kpi label="Ngày phân phối 25P" value={ic ? String(ic.dist25) : "—"} testId="kpi-dist" />
              {ov.error ? <p className="ew2-dim">⚠ Market Intel: {errMsg(ov.error)}</p> : null}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5" data-testid="flow-kpis">
                <Kpi label={v?.today.rvolMode === "intraday" ? "RVOL cùng giờ" : "RVOL20"} value={fmt(rvol)} testId="kpi-rvol" />
                <Kpi label="GTGD TB20" value={bn(liq?.avgValue20)} sub={fin(liq?.p10Value20) ? `ngày xấu P10 ${bn(liq?.p10Value20)}` : undefined} testId="kpi-value" />
                <Kpi label="CMF20" value={fmt(v?.trend.cmf20)} cls={tone(v?.trend.cmf20)} testId="kpi-cmf" />
                <Kpi label="Ngoại 5 phiên" value={bn(foreignNet5(v?.foreign))} cls={tone(foreignNet5(v?.foreign))} testId="kpi-foreign" />
                <Kpi label="Stealth 20 (sổ)" value={largeState === "ok" ? fmt(stealth20) : largeState === "loading" ? "…" : "—"} sub={`ngưỡng ±${STEALTH_Z}`} testId="kpi-stealth" />
                <Kpi label="Amihud (|r|/tỷ)" value={fin(liq?.amihud) ? liq!.amihud!.toExponential(1) : "—"} testId="kpi-amihud" />
                {vol.error ? <p className="ew2-dim">⚠ KL ngày: {errMsg(vol.error)}</p> : null}
              </div>
              <SummaryView v={v} res={res.data ?? null} largeState={largeState} structure={structure} tape={tape} tapeState={tapeState} rvol={rvol} isIndex={p.isIndex} timeframe={p.timeframe} v2={p.v2 === true} bars={p.bars} />
            </>
          )}
        </div>
      ))}

      {block("c", grid ? `${grid.xs.length} ngày · ${mode === "rv" ? "RV" : "KL theo giá"}` : "Chưa có", (
        open("c") ? <FlowSurface3D grid={grid} summaryOf={summaryOf(grid)} mode={mode} onMode={setMode} /> : <MissingNote>Khối đang đóng.</MissingNote>
      ))}

      {block("d", structure ? `${structure.bars} nến` : "Chưa có", <div className="ew2-legacy" data-testid="fc3-d"><StructureSection s={structure} timeframe={p.timeframe} /></div>)}

      {block("e", p.isIndex ? "Không áp dụng" : p.pressure === true ? "Có áp lực" : "Dòng lệnh", p.isIndex ? <MissingNote>Chỉ số không có dòng lệnh / sổ lệnh theo mã.</MissingNote> : (
        <div className="ew2-legacy" data-testid="fc3-e">
          <TapeSection {...p} cov={tape} />
          {p.pressure === true && p.book ? <BookGauge ticker={p.ticker} active={p.active && open("e")} quote={p.book.quote} receivedAt={p.book.receivedAt} streamSession={p.book.session} history={p.bookHistory === true} /> : null}
          {p.pressure === true ? <PressureSection ticker={p.ticker} active={p.active && open("e")} bars={p.bars} timeframe={p.timeframe} band={p.band === true}>{(d) => <CycleChart detail={d} />}</PressureSection> : <p className="ew2-dim">Mục Áp lực chưa bật trên Gateway (cờ flowPressure).</p>}
        </div>
      ))}

      {block("f", p.isIndex ? "Market Intel" : "Dòng lớn", (
        <div className="ew2-legacy" data-testid="fc3-f">
          {p.isIndex ? null : <LargeSection res={res.data ?? null} error={res.error} ticker={p.ticker} active={p.active && open("f")} />}
          <MarketSection ov={ov.data ?? null} error={ov.error} />
        </div>
      ))}

      {block("g", "KHÔNG ĐẠT / mô tả", (
        <div className="ew2-legacy" data-testid="fc3-g">
          <EvidenceSection />
          <ul className="ew2-list" data-testid="fc3-validation">{FLOW_VALIDATION_LINES.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}
