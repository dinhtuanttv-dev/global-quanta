"use client";
// T-235 (cờ FEATURE_TA_BRIEF) — BẢNG CHI TIẾT · Tổng quan thành "Bản tin tổng hợp" (Mẫu A2, docs/ta-brief-t235/02_MAU_GIAO_DIEN.md).
// Tầng 1: đếm hướng 3 nhóm ĐÃ ĐO trên nến ngày ĐÃ ĐÓNG (tier1.ts, khớp docs/ta-brief-t235/bt/measure.mjs). Không điểm tổng, không nhãn
// "thuận tăng"; đo 2018–2021: trung vị T+20 âm ở mọi tổ hợp → "Mô tả, chưa kiểm định". Mô hình / mức giá / OB ở ngoài tầng 1.
// 0 request mạng mới: chỉ đọc dữ liệu đã có (nến, Worker, Smart Note, Elite HL dùng chung bộ đệm SWR). Nút AI chỉ qua /explain (có kiểm số).
// PR 3 (FEATURE_TA_BRIEF_AUTOLOAD): thêm dòng phụ Gateway (MTF, dòng tiền, hồ sơ giá) nạp lười, tái dùng khoá SWR — không vào tầng 1.
// Mọi hook nằm Ở ĐÂY (TVChartPanel có return sớm), component chỉ mount khi tab Tổng quan đang hiện.
import { useEffect, useMemo, useRef, useState } from "react";
import type { SmcState } from "../../../../lib/ta-command-center/AnalysisController";
import type { AdxResult, MacdResult, RsiResult } from "../../../../lib/ta-command-center/detectors/technicalOscillators";
import type { VsaSignal } from "../../../../lib/quant-core";
import type { WyScreen } from "../../../../lib/quant-core/wyckoffPro/screen";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { explainPatternModels, type ExplainResult, type NoteModel, type PatternNotesDoc } from "../../../../hooks/usePatternNotes";
import { useEliteDecision } from "../../../../hooks/elite10/useEliteCenter";
import { eliteStripGroups } from "../EliteHlStrip";
import { computeTier1, countLine, coverageNote, divergenceLine, type Dir } from "../../../../lib/ta-command-center/brief/tier1";
import { composeBrief, type VsaBrief } from "../../../../lib/ta-command-center/brief/composeBrief";
import { elliottBriefText, type ElliottBriefParts } from "../../../../lib/ta-command-center/brief/elliott";
import { BRIEF_FOOTER, BRIEF_LABEL, BRIEF_NO_EDGE, briefAiSentences, elliottBriefLine, vn, vnDate, vnIndexPoints, vnPct, vnPrice } from "../../../../lib/ta-command-center/brief/wording";
import { sessionKpis } from "./sessionKpis";
import type { Structure3Doc } from "../../../../hooks/useStructure3";
import { useBriefGateway } from "../../../../hooks/useBriefGateway";
import { gatewayLines } from "../../../../lib/ta-command-center/brief/gateway";
import type { DockTab } from "./workspaceModel";

const ARROW: Record<Dir, string> = { up: "▲", down: "▼", neutral: "●", none: "—" };
const DIR_VI: Record<Dir, string> = { up: "hướng lên", down: "hướng xuống", neutral: "trung tính", none: "thiếu dữ liệu" };

export interface InspectorBriefProps {
  ticker: string; timeframe: string;
  /** Nến NGÀY (prop bars của TVChartPanel, đã gộp giá trực tiếp). */
  dailyBars: readonly OhlcvBar[];
  /** Nến ngày cuối đang hình thành → tầng 1 bỏ nến đó. */
  dailyForming: boolean;
  /** T-236: nến ngày cuối đã qua giờ chốt nhưng còn là nến tạm → tầng 1 tính cả nến này, kèm cảnh báo. */
  dailyProvisional?: boolean;
  /** Wyckoff Pro TVChartPanel đã tính (chỉ khung D) — dùng lại khi khớp chuỗi đã đóng. */
  wyScreen: WyScreen | null;
  notes: PatternNotesDoc | null; pinnedId: string | null; snV3: boolean;
  smc: SmcState; vsa: VsaSignal[]; currentBars: readonly OhlcvBar[]; displayBars: readonly OhlcvBar[];
  rsi: RsiResult; macd: MacdResult; adx: AdxResult; elliottPro: string | null;
  /** T-236 (L17): cấu trúc sóng cho dòng Elliott (có thì thay chuỗi tóm tắt `elliottPro`). */
  elliottParts?: ElliottBriefParts | null;
  /** T-236 (S5): chuỗi điểm chỉ số. */
  indexPoints?: boolean;
  priceAdjusted: boolean; eventsSkipped: number;
  onOpen: (t: DockTab) => void; onOpenCard: (modelId: string) => void;
  onDrawNote: (m: NoteModel) => void; onDrawOb: (ob: { date: string }) => void;
  /** PR 3: nạp lười dữ liệu Gateway (cờ taBriefAutoload). */
  autoload?: boolean;
  /** Doc MTF TVChartPanel đã nạp khi lớp MTF bật — dùng lại, không gọi lần hai. */
  structureDoc?: Structure3Doc | null;
  /** Bố cục di động: không dính đầu bảng. */
  mobile?: boolean;
}

function eliteLine(groups: ReturnType<typeof eliteStripGroups>, ticker: string): string | null {
  const t = ticker.toUpperCase();
  const p = groups.portfolio.find((x) => x.ticker === t);
  if (p) return `Có trong Elite HL · danh mục${p.rank != null ? `, hạng HL ${p.rank}` : ""}`;
  if (groups.queue.some((x) => x.ticker === t)) return "Có trong Elite HL · Hàng chờ (danh sách theo dõi)";
  if (groups.watch.some((x) => x.ticker === t)) return "Có trong Elite HL · Chờ nền (danh sách theo dõi)";
  return null;
}

export default function InspectorBrief(p: InspectorBriefProps) {
  const closed = useMemo(() => (p.dailyForming ? p.dailyBars.slice(0, -1) : p.dailyBars), [p.dailyBars, p.dailyForming]);
  const last = closed[closed.length - 1];
  // Khoá theo nến ĐÃ ĐÓNG cuối: nến trực tiếp gộp mỗi 60 giây không làm tính lại tầng 1. T-236 (S1): gồm cả cao / thấp / KL —
  // nến chính thức thay nến tạm cùng giá đóng nhưng khác KL vẫn phải tính lại (Giá–KL, Wyckoff dùng KL).
  const key = `${p.ticker}|${closed.length}|${last?.date ?? ""}|${last?.close ?? ""}|${last?.high ?? ""}|${last?.low ?? ""}|${last?.volume ?? ""}`;
  const reuseWy = p.timeframe === "D" && !p.dailyForming && p.wyScreen && p.wyScreen.asOf?.slice(0, 10) === last?.date?.slice(0, 10) ? p.wyScreen : undefined;
  const tier1 = useMemo(() => computeTier1(closed, reuseWy), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data: elite } = useEliteDecision(true);
  const ownDoc = p.structureDoc && p.structureDoc.symbol?.toUpperCase() === p.ticker.toUpperCase() ? p.structureDoc : null;
  const gwSrc = useBriefGateway(p.ticker, p.autoload === true, ownDoc);
  const gw = useMemo(() => (p.autoload ? gatewayLines(tier1, gwSrc.s3, gwSrc.vol, gwSrc.res) : null), [p.autoload, tier1, gwSrc.s3, gwSrc.vol, gwSrc.res]);
  const loading = (x: { state: string }) => x.state === "loading";
  const kpis = useMemo(() => sessionKpis(p.displayBars), [p.displayBars]);
  // T-236 (L20): KL so TB20 trên nến D ĐÃ ĐÓNG (trước đây nến đang chạy: 10:00 ra 0,55× trong khi cả ngày 2,20×; khung W là tuần).
  const volRatio = useMemo(() => sessionKpis(closed)?.volRatio ?? null, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  // T-236 (L18): mọi tín hiệu VSA trong 10 nến gần nhất, có chiều (trước đây chỉ tín hiệu cuối, mất chiều, che tín hiệu ngược).
  const vsa = useMemo<VsaBrief[]>(() => p.vsa.map((x) => ({ type: x.type, dir: x.dir, ago: p.currentBars.length - 1 - x.index })).filter((x) => x.ago >= 0 && x.ago <= 10).sort((a, b) => b.ago - a.ago), [p.vsa, p.currentBars.length]);
  const eliteGroup = elite ? eliteLine(eliteStripGroups(elite), p.ticker) : null;
  // T-236 (S6): composeBrief (xếp hạng + gom cụm + ATR) chỉ chạy lại khi đầu vào đổi, không mỗi nhịp vẽ lại của chart.
  const brief = useMemo(() => composeBrief({
    ticker: p.ticker, timeframe: p.timeframe, tier1, forming: p.dailyForming, provisional: p.dailyProvisional === true, notes: p.notes, pinnedId: p.pinnedId, snV3: p.snV3,
    obMap: p.smc.obMap, displayBars: p.displayBars, vsa,
    rsi: p.rsi.latest, macdHist: p.macd.latest.histogram, adx: p.adx.latest,
    volRatio, atrPct: kpis?.atrPct ?? null, eliteGroup, priceAdjusted: p.priceAdjusted, eventsSkipped: p.eventsSkipped, indexPoints: p.indexPoints === true,
  }), [p.ticker, p.timeframe, tier1, p.dailyForming, p.dailyProvisional, p.notes, p.pinnedId, p.snV3, p.smc.obMap, p.displayBars, vsa, p.rsi.latest, p.macd.latest.histogram, p.adx.latest, volRatio, kpis?.atrPct, eliteGroup, p.priceAdjusted, p.eventsSkipped, p.indexPoints]);
  const price = (v: number) => (p.indexPoints ? vnIndexPoints(v) : vnPrice(v));
  const ewLine = p.elliottParts !== undefined ? elliottBriefText(p.elliottParts, p.timeframe) : elliottBriefLine(p.elliottPro);
  const lag = divergenceLine(tier1), cov = coverageNote(tier1);
  // T-236 (L16, S3): kết quả AI gắn với MÃ + ngày dữ liệu + mô hình. Id mô hình trùng giữa các mã (VD FALLING_WEDGE cùng ngày ở
  // HPG/SSI/TCB) → trước đây đổi mã vẫn hiện câu AI của mã cũ. Kết quả về muộn (đã đổi mã) bị bỏ; nút không khoá theo mã cũ.
  const scope = `${p.ticker.toUpperCase()}|${p.notes?.dataAsOf ?? ""}`;
  const [ai, setAi] = useState<{ busy: boolean; res: ExplainResult | null; err: string | null; id: string | null; scope: string | null }>({ busy: false, res: null, err: null, id: null, scope: null });
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  useEffect(() => { setAi({ busy: false, res: null, err: null, id: null, scope: null }); }, [scope]);
  const top = brief.pattern.top;
  const topModel = top ? p.notes?.models.find((m) => m.id === top.id) ?? null : null;
  const askAi = () => {
    if (!top) return;
    const id = top.id, at = scope, sym = p.ticker;
    setAi({ busy: true, res: null, err: null, id, scope: at });
    const done = (v: { res: ExplainResult | null; err: string | null }) => { if (scopeRef.current === at) setAi({ busy: false, ...v, id, scope: at }); };
    explainPatternModels(sym, [id]).then(
      (res) => done(res.symbol && res.symbol.toUpperCase() !== sym.toUpperCase() ? { res: null, err: "Kết quả AI không khớp mã đang xem." } : { res, err: null }),
      (e: Error) => done({ res: null, err: e.message }));
  };
  const aiMine = top != null && ai.id === top.id && ai.scope === scope;
  const aiBusy = ai.busy && ai.scope === scope;
  const aiText = useMemo(() => {
    if (!ai.res || !topModel) return null;
    const targets = [...topModel.levels.filter((l) => l.kind === "target").map((l) => l.price), ...(topModel.plan?.target != null ? [topModel.plan.target] : [])];
    return briefAiSentences(ai.res.sentences, targets);
  }, [ai.res, topModel]);
  const [g0, g1, g2] = tier1.groups;
  const n = (v: number | null, d = 1) => (v == null || !Number.isFinite(v) ? "—" : vn(v, d));
  const lv = brief.levels;
  const warnings = gw ? [...brief.warnings, ...gw.warnings] : brief.warnings;
  return (
    <div className="tb-root" data-testid="inspector-brief">
      <div className={`tb-head${p.mobile ? "" : " tb-sticky"}`} data-testid="tb-headline">
        <div className="tb-row">
          <span className="tb-muted" data-testid="tb-asof">{p.ticker}{tier1.close != null ? ` · đóng ${price(tier1.close)}` : ""} · nến D đã đóng {vnDate(tier1.asOf)}</span>
          <span className="tb-badge">{BRIEF_LABEL}</span>
        </div>
        <div className="tb-chips" data-testid="tb-chips">
          {tier1.groups.map((g) => (
            <span key={g.id} className="tb-chip" data-dir={g.dir} title={`${g.name}: ${DIR_VI[g.dir]}`}>{g.name} <b className={`tb-${g.dir}`} aria-label={DIR_VI[g.dir]}>{ARROW[g.dir]}</b></span>
          ))}
        </div>
        <p className="tb-line" data-testid="tb-count">{countLine(tier1)}{cov && <span className="tb-muted"> ({cov})</span>}</p>
        {lag && <p className="tb-line" data-testid="tb-lag">{lag}</p>}
        <p className="tb-line">{BRIEF_NO_EDGE}</p>
      </div>
      {warnings.length > 0 && (
        <details className="tb-warn" data-testid="tb-warn">
          <summary><span className="tb-warn-ico" aria-hidden="true">⚠</span> {warnings[0]}{warnings.length > 1 ? ` (+${warnings.length - 1})` : ""}</summary>
          <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </details>
      )}
      <section className="tb-sec" data-testid="tb-sec-structure">
        <div className="tb-row"><span className="tb-h">Cấu trúc &amp; pha</span><span className="tb-muted">khung D · {tier1.bars} nến</span></div>
        <div className="tb-row"><span>Xu hướng <b className="tb-val"><span className={`tb-${g0.dir}`} aria-label={DIR_VI[g0.dir]}>{ARROW[g0.dir]}</span> {g0.text}</b></span>{g0.age && <span className="tb-muted">{g0.age}</span>}</div>
        {gw && <div className="tb-sub tb-gw" data-testid="tb-gw-structure">{gw.structure ?? (loading(gwSrc.s3) ? "Gateway MTF: đang tải…" : "Gateway MTF: chưa có")}</div>}
        {(gw?.dow ?? tier1.dowLine) && <div className="tb-sub">{gw?.dow ?? tier1.dowLine}</div>}
        <div className="tb-row"><span>Pha Wyckoff Pro <b className="tb-val"><span className={`tb-${g1.dir}`} aria-label={DIR_VI[g1.dir]}>{ARROW[g1.dir]}</span> {g1.text}</b></span></div>
        <div className="tb-sub">{[g1.age, tier1.wyWeekLine].filter(Boolean).join(" · ")}</div>
        {ewLine && <div className="tb-sub" data-testid="tb-elliott">{ewLine}</div>}
        <div className="tb-actions"><button type="button" className="tb-btn" onClick={() => p.onOpen("structure")}>Mở MTF</button><button type="button" className="tb-btn" onClick={() => p.onOpen("methods")}>Mở Wyckoff</button><button type="button" className="tb-btn" onClick={() => p.onOpen("elliott")}>Mở Elliott</button></div>
      </section>
      <section className="tb-sec" data-testid="tb-sec-pricevol">
        <span className="tb-h">Giá–khối lượng &amp; động lượng</span>
        <div className="tb-row"><span>Giá–KL <b className="tb-val"><span className={`tb-${g2.dir}`} aria-label={DIR_VI[g2.dir]}>{ARROW[g2.dir]}</span> {g2.text}</b></span></div>
        <div className="tb-sub">{[g2.age, brief.pricevolSub].filter(Boolean).join(" · ")}</div>
        {gw && <div className="tb-sub tb-gw" data-testid="tb-gw-flow">{gw.flow ?? (loading(gwSrc.vol) ? "Dòng tiền (Gateway): đang tải…" : "Dòng tiền (Gateway): chưa có")}</div>}
        <div className="tb-box tb-num" data-testid="tb-momentum">RSI {n(brief.momentum.rsi)} · MACD hist {brief.momentum.macdPct == null ? "—" : Math.abs(brief.momentum.macdPct) < 0.005 ? "≈ 0% giá" : `${vnPct(brief.momentum.macdPct, 2)} giá`} · ADX {n(brief.momentum.adx)} ({brief.momentum.adxVi}) · ATR {n(brief.momentum.atrPct)}%</div>
        <div className="tb-actions"><button type="button" className="tb-btn" onClick={() => p.onOpen("flow")}>Mở Dòng tiền</button><button type="button" className="tb-btn" onClick={() => p.onOpen("indicators")}>Mở chỉ báo</button></div>
      </section>
      <details className="tb-sec tb-fold" data-testid="tb-sec-pattern">
        <summary>
          <span className="tb-h">Mô hình giá <span className="tb-muted">· ngoài tầng 1, chưa đo</span></span>
          <span className="tb-sub" data-testid="tb-pattern-head">{!brief.pattern.loaded ? "Smart Note chưa tải" : top ? `${top.pinned ? "Đã ghim: " : ""}${top.title} (${top.timeframe})${top.checks.total ? ` · đạt ${top.checks.ok}/${top.checks.total} tiêu chí sách` : ""}` : brief.pattern.inactiveOnly ? `Không có mô hình còn hiệu lực (${brief.pattern.inactiveOnly} mô hình đã hết hiệu lực / đạt mục tiêu)` : "không có mô hình"}</span>
        </summary>
        {top && (
          <div className="tb-body">
            <div className="tb-sub">{top.source} · {top.status}{top.variants ? ` · ${top.variants} biến thể chồng nhau` : ""}</div>
            {lv.pullback && <div className="tb-sub" data-testid="tb-pullback">{lv.pullback}</div>}
            {top.tier > 0 && <div className="tb-sub" data-testid="tb-pinned-inactive">Mô hình đã ghim không còn hiệu lực: mức giá bên dưới không lấy từ mô hình này.</div>}
            {top.checks.failed.length > 0 && <div className="tb-sub">Chưa đạt: {top.checks.failed.slice(0, 3).join(" · ")}{top.checks.failed.length > 3 ? ` (+${top.checks.failed.length - 3})` : ""}</div>}
            {brief.pattern.alternates.length > 0 && <div className="tb-sub" data-testid="tb-alternates">Khác: {brief.pattern.alternates.map((x) => `${x.title} (${x.timeframe}, ${x.status})`).join(" · ")}</div>}
            <div className="tb-sub" data-testid="tb-scan">{brief.pattern.scan.bullOnly}/{brief.pattern.scan.total} bộ lọc chỉ dò mô hình chiều tăng{brief.pattern.scan.fromBullOnly ? ` (${brief.pattern.scan.fromBullOnly} mô hình đang có đến từ các bộ lọc này)` : ""}, nên số mô hình tăng và giảm không so được với nhau.</div>
            <div className="tb-actions">
              <button type="button" className="tb-btn" data-testid="tb-open-card" onClick={() => p.onOpenCard(top.id)}>Xem thẻ</button>
              {topModel && <button type="button" className="tb-btn" data-testid="tb-draw-note" onClick={() => p.onDrawNote(topModel)}>Vẽ</button>}
              {p.snV3 && <button type="button" className="tb-btn" data-testid="tb-ai" disabled={aiBusy} onClick={askAi}>{aiBusy ? "Đang diễn giải…" : "Diễn giải AI"}</button>}
            </div>
            {aiMine && ai.err && <p className="tb-sub" role="alert">{ai.err}</p>}
            {aiMine && ai.res && aiText && (
              <div className="tb-box" data-testid="tb-ai-result">
                {aiText.kept.map((s) => <p key={s}>{s}</p>)}
                {aiText.kept.length === 0 && <p className="tb-muted">AI không có câu mô tả nào qua bộ lọc của Bản tin.</p>}
                <p className="tb-muted">{ai.res.label}{aiText.dropped > 0 ? ` · bỏ ${aiText.dropped} câu nói về mục tiêu hoặc có cụm cấm` : ""}</p>
              </div>
            )}
          </div>
        )}
      </details>
      <details className="tb-sec tb-fold" data-testid="tb-sec-levels">
        <summary>
          <span className="tb-h">Mức giá theo mô hình &amp; OB</span>
          <span className="tb-sub">{[lv.pivot != null ? `phá vỡ ${price(lv.pivot)}` : null, lv.invalid != null ? `vô hiệu ${price(lv.invalid)}` : null, lv.ob ? "OB gần giá" : null].filter(Boolean).join(" · ") || "chưa có mức"}</span>
        </summary>
        <div className="tb-body">
          {(lv.pivot != null || lv.invalid != null || lv.measured != null) && (
            <div className="tb-grid">
              {([[lv.basis ? "Ngưỡng phá vỡ" : "Phá vỡ", lv.pivot, lv.dist.pivot], ["Vô hiệu", lv.invalid, lv.dist.invalid], ["Mức đo hình học", lv.measured, lv.dist.measured]] as const).map(([label, v, d]) => (
                <div key={label} className="tb-box"><span className="tb-muted">{label}</span><b>{v != null ? price(v) : "—"}</b>{d != null && <span className="tb-muted" data-testid="tb-dist">{vnPct(d)} so với giá</span>}</div>
              ))}
            </div>
          )}
          {lv.basis && <div className="tb-sub" data-testid="tb-level-basis">{[lv.basis.pivot ? `Ngưỡng: ${lv.basis.pivot}` : null, lv.basis.invalid ? `Vô hiệu: ${lv.basis.invalid}` : null].filter(Boolean).join(". ")}.</div>}
          {lv.measured != null && <div className="tb-sub">Mức đo hình học, chưa kiểm định.{lv.ref != null ? ` Khoảng cách tính từ giá ${price(lv.ref)}.` : ""}</div>}
          {lv.ob ? (
            <div className="tb-row"><span className="tb-sub">{lv.ob.text} · OB chưa có lợi thế đã đo (OBP-r1)</span>
              <button type="button" className="tb-btn" data-testid="tb-draw-ob" onClick={() => { const ob = p.smc.obMap.find((o) => o.bottom === lv.ob!.low && o.top === lv.ob!.high); if (ob) p.onDrawOb(ob); }}>Vẽ OB</button></div>
          ) : <div className="tb-sub">Không có OB còn hiệu lực</div>}
          {gw?.profile && <div className="tb-sub" data-testid="tb-gw-profile">{gw.profile}</div>}
          {brief.elite && <div className="tb-sub" data-testid="tb-elite">{brief.elite}</div>}
        </div>
      </details>
      <p className="tb-foot">{BRIEF_FOOTER}</p>
    </div>
  );
}
