// T-095 (20/12/2026) — bảng Elliott Pro HAI CHẾ ĐỘ: "Elliott Pro v3 beta" (gốc: cây v3 + kịch bản có sổ ew-scn-1.0 + engine GET, GIỮ mọi tính năng cũ)
// và "Elliott Pro v4" (cây ew-v4.2 + đủ tính năng tương ứng), cùng khung giao diện chuẩn hoá theo bảng Thời gian / Cấu trúc MTF v2
// (thanh neo, khối thu gọn có nhớ, khối "Câu trả lời" kèm n + 3 chip chất lượng). Engine KHÔNG đổi; chỉ MÔ TẢ (EW-r1 KHÔNG ĐẠT).
// Cờ elliottPanelV2 tắt = bảng ElliottProPanel cũ y như main.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Bell, BellRing, Eye, EyeOff } from "lucide-react";
import type { OhlcvBar } from "../../../lib/ta-command-center/types";
import { aggregateToWeekly } from "../../../lib/ta-command-center/TimeframeController";
import { buildWaveTree, type WaveTree } from "../../../lib/quant-core/elliott/v3/waveTree";
import { STATE_LABEL } from "../../../lib/quant-core/elliott/v3/scenarios";
import { displayLevel, ELLIOTT_PRO_MODES, type ElliottProMode, type ScenarioView } from "../../../lib/ta-command-center/chart/elliottProScene";
import { DEGREE_VI } from "../../../lib/quant-core/elliott/v4/panelModel";
import { buildV3Answers, buildOfficialAnswers, buildV4Answers, OFFICIAL_EVIDENCE, OFFICIAL_REASON, distPct, type ElliottAnswer } from "../../../lib/elliott-ui/answers";
import { setElliottPick, useElliottV4 } from "../../../hooks/useElliottV4";
import ElliottCountPicker, { pinNote } from "./ElliottCountPicker";
import { MissingNote, QaBlock, QualityChips, SectionNav, useCollapsed, useNavRoot, type QaSection } from "./shared/analysisUi";
import { BacktestTable, FollowButton, RuleBlock, SymbolLedger, V3Frames } from "./ElliottProPanel";
import { Cards, InvalidationAlertButton, Ladder, V4_EVIDENCE_LINE, V4LiveBlock, V4MineCompare, V4Metrics, V4Rules } from "./ElliottV4Views";
import { ElliottLedgerSummary, ElliottScenarioList } from "./ElliottScenarioList";
import { useElliottAlerts, type ElliottAlert } from "./ElliottAlertsPanel";
import { ElliottBookViewContext } from "./elliottBookContext";
import { V4_OPTS_OFF, V4_OPT_LABEL, V4_OPT_TITLE, type V4OptKey, type V4Opts } from "../../../lib/ta-command-center/chart/elliottV4Extras";
import ElliottMapPanel from "./ElliottMapPanel";
import type { MapOverlay } from "../../../lib/ta-command-center/chart/elliottMapScene";
import "./elliottV2.css";
import { useMarketFeatures } from "../../../hooks/useMarketFeatures";
import { scaleV4Model, v4PriceUnit } from "../../../lib/ta-command-center/chart/elliottV4Extras";
import { fmtPrice } from "../../../lib/quant-core/elliott/price";

export type ElliottView = "v3" | "v4";
export const ELLIOTT_VIEW_KEY = "gq:elliott:view";
export const readElliottView = (): ElliottView => { try { return localStorage.getItem(ELLIOTT_VIEW_KEY) === "v3" ? "v3" : "v4"; } catch { return "v4"; } };
const COLLAPSE_KEY = "gq.elliott.v2.collapsed.1";
const TAB_TO_BLOCK: Record<string, string> = { overview: "ew2-a", scenarios: "ew2-c", rules: "ew2-d", performance: "ew2-e", mine: "ew2-f", book: "ew2-g" };
const toCandles = (bars: OhlcvBar[]) => bars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }));
const fmt = fmtPrice;

export interface ElliottProPanelV2Props {
  tabRequest?: { tab: string; n: number } | null;
  ticker: string; timeframe: string; tree: WaveTree | null; scenarios: ScenarioView[]; dailyBars: OhlcvBar[];
  layerOn: boolean; onToggleLayer: () => void; mode: ElliottProMode; onMode: (m: ElliottProMode) => void;
  mine: ReactNode; book: ReactNode;
  v4LayerOn?: boolean; onToggleV4Layer?: () => void; v4Opts?: V4Opts; onToggleV4Opt?: (k: keyof V4Opts) => void; minePoints?: { date: string; label: string }[] | null; /** EW-57: bậc của cách đếm tay. */ mineDegree?: string | null;
  /** Elliott Pro v5 (cờ elliottMap): thẻ "Bản đồ cấu trúc sóng" ở chế độ v4. Tắt / không truyền = y như main. */
  mapOn?: boolean;
  /** EW-55: đọc cách đếm v5.3 chính thức; bỏ trống = theo cờ elliottOfficial. */
  official?: boolean;
  /** T-227: thẻ Bản đồ đẩy lớp chart (mặc định tắt) lên biểu đồ; null = gỡ. */
  onMapOverlay?: (o: MapOverlay | null) => void;
}

/** Kết quả đo của bản chính thức; số lấy từ docs/elliott-pro-official. */
function OfficialEvidence() {
  return (
    <ul className="ew2-list" data-testid="ew55-evidence">
      {OFFICIAL_EVIDENCE.map((x) => <li key={x}>{x}</li>)}
    </ul>
  );
}

function AnswerCards({ answers, testId }: { answers: ElliottAnswer[]; testId: string }) {
  return (
    <div className="ew2-answers" data-testid={testId}>
      {answers.map((a) => (
        <article key={a.id} className="ew2-answer" data-testid={`ew2-answer-${a.id}`}>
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

/** Theo dõi cách đếm chính của v4: một lần tạo 2 cảnh báo (mục tiêu 1 · vô hiệu). v4 chưa có điểm kích hoạt riêng nên không có cảnh báo kích hoạt (khác kịch bản v3). */
function V4FollowButton({ ticker, row, official = false }: { ticker: string; official?: boolean; row: { degree: keyof typeof DEGREE_VI; invalidation: { price: number; side: "below" | "above"; text: string } | null; targets: { price: number; label: string }[]; current: { text: string; dir: 1 | -1 } | null } | undefined }) {
  const { data, save } = useElliottAlerts();
  if (!data || !row?.invalidation || !row.targets.length) return null;
  const inv = row.invalidation, t1 = row.targets[0], up = (row.current?.dir ?? 1) > 0;
  const base = { symbol: ticker, timeframe: "D", source: "auto" as const, channels: { telegram: false }, enabled: true, oneShot: true, cooldownMin: 240 };
  const want = [
    { ...base, kind: "target" as const, label: `Elliott ${official ? "v5.3" : "v4"} · ${DEGREE_VI[row.degree]}: mục tiêu 1 ${t1.label} ${fmt(t1.price)}`, condition: { type: "level" as const, price: t1.price, side: (up ? "above" : "below") as "above" | "below" } },
    { ...base, kind: "invalidation" as const, label: `Elliott ${official ? "v5.3" : "v4"} · ${DEGREE_VI[row.degree]}: vô hiệu — ${inv.text} (${fmt(inv.price)})`, condition: { type: "level" as const, price: inv.price, side: inv.side } },
  ];
  const same = (a: ElliottAlert, w: (typeof want)[number]) => a.symbol === ticker && JSON.stringify(a.condition) === JSON.stringify(w.condition);
  const following = want.every((w) => data.alerts.some((a) => a.enabled && same(a, w)));
  const toggle = () => {
    const next = following ? data.alerts.filter((a) => !want.some((w) => same(a, w)))
      : [...data.alerts, ...want.filter((w) => !data.alerts.some((a) => same(a, w))).map((w, k) => ({ ...w, id: `v4f${Date.now().toString(36)}${k}`, createdAt: new Date().toISOString(), lastFiredAt: null, firedCount: 0 }))];
    void save(next as ElliottAlert[]);
  };
  return (
    <button type="button" onClick={toggle} aria-pressed={following} data-testid="ew2-v4-follow" className="ew2-btn" title="Tạo một lần 2 cảnh báo: mục tiêu 1 · vô hiệu (máy chủ kiểm mỗi phút trong phiên)">
      {following ? <BellRing className="ew2-ico" aria-hidden="true" /> : <Bell className="ew2-ico" aria-hidden="true" />}{following ? "Đang theo dõi cách đếm chính" : "Theo dõi cách đếm chính (mục tiêu 1 + vô hiệu)"}
    </button>
  );
}

export default function ElliottProPanelV2(p: ElliottProPanelV2Props) {
  const { ticker, timeframe, tree, scenarios, dailyBars, layerOn, onToggleLayer, mode, onMode, mine, book, tabRequest, v4LayerOn = false, onToggleV4Layer, v4Opts = V4_OPTS_OFF, onToggleV4Opt, minePoints = null, mineDegree = null, mapOn = false, onMapOverlay } = p;
  const [view, setViewState] = useState<ElliottView>(readElliottView);
  const root = useNavRoot();
  const rootRef = root as unknown as React.RefObject<HTMLElement | null>;
  const [collapsed, toggle] = useCollapsed(COLLAPSE_KEY);
  const features = useMarketFeatures(), full = p.official ?? features.elliottOfficial, std = full && features.elliottStyle;
  const v4raw = useElliottV4(ticker, full);
  const intraday = timeframe === "1H" || timeframe === "15m";
  const tf = timeframe === "W" || intraday ? timeframe : "D";
  const close = dailyBars.length ? dailyBars[dailyBars.length - 1].close : null;
  // Lịch sử dài tính bằng nghìn đồng, biểu đồ bằng đồng: đổi một lần ở đây để chữ, khoảng cách % và cảnh báo cùng một đơn vị.
  // Hai nguồn không khớp (đang tải mã mới, chia tách chưa đồng bộ) thì không hiện mức nào, tránh đặt cảnh báo sai giá.
  const v4px = v4PriceUnit(v4raw.history?.bars[v4raw.history.bars.length - 1]?.close, close);
  const v4 = useMemo(() => ({ ...v4raw, model: v4raw.model && v4px ? scaleV4Model(v4raw.model, v4px) : null }), [v4raw, v4px]);
  const v4Mismatch = !!v4raw.model && !!close && !v4px;
  const frames = useMemo(() => {
    const d = dailyBars.length >= 60 ? buildWaveTree(toCandles(dailyBars)) : null;
    const wk = dailyBars.length >= 300 ? aggregateToWeekly(dailyBars) : [];
    const w = wk.length >= 60 ? buildWaveTree(toCandles(wk)) : null;
    const rows: { tag: string; t: WaveTree | null }[] = [{ tag: "Tuần", t: w }, { tag: "Ngày", t: d }];
    if (intraday) rows.push({ tag: timeframe, t: tree });
    return rows;
  }, [dailyBars, timeframe, tree, intraday]);
  const lv = tree ? displayLevel(tree) : 0;
  const shown = tree && lv ? tree.levels[lv][tree.levels[lv].length - 1] : null;
  // Chọn chế độ: lưu lại; chuyển lớp vẽ trên chart tương ứng để không vẽ chồng hai bản đếm (chỉ khi đang có một lớp bật).
  const setView = useCallback((v: ElliottView) => {
    if (v === view) return;
    setViewState(v);
    try { localStorage.setItem(ELLIOTT_VIEW_KEY, v); } catch { /* bỏ qua */ }
    if (v === "v4") { if (layerOn) { onToggleLayer(); if (!v4LayerOn) onToggleV4Layer?.(); } }
    else if (v4LayerOn) { onToggleV4Layer?.(); if (!layerOn) onToggleLayer(); }
  }, [view, layerOn, v4LayerOn, onToggleLayer, onToggleV4Layer]);
  // Thanh công cụ yêu cầu mở một tab cũ (VD "Chỉnh tay" -> Của tôi): mở khối tương ứng và cuộn tới.
  useEffect(() => {
    if (!tabRequest) return;
    const id = TAB_TO_BLOCK[tabRequest.tab] ?? "ew2-a";
    toggle(id, true);
    setTimeout(() => (rootRef.current?.querySelector(`#${CSS.escape(id)}`) as HTMLElement | null)?.scrollIntoView?.({ block: "start" }), 0);
  }, [tabRequest]); // eslint-disable-line react-hooks/exhaustive-deps
  const startDate = v4.history?.bars[0]?.date ?? null, closeOnlyUntil = v4.history?.closeOnlyUntil ?? null;
  const answers = useMemo(() => (view === "v4"
    ? full ? buildOfficialAnswers({ model: intraday ? null : v4.model, startDate, closeOnlyUntil, close, intraday, change: v4raw.official?.change ?? null, std, note: std ? pinNote(v4raw.official) : null, none: v4raw.isLoading ? "Đang tải lịch sử dài." : v4raw.official?.map.error ?? "Chưa có cách đếm hợp lệ." })
    : buildV4Answers({ model: intraday ? null : v4.model, startDate, closeOnlyUntil, close, intraday })
    : buildV3Answers({ tree, scenarios, close, dailyBars: dailyBars.length })), [view, full, std, v4raw.official, v4raw.isLoading, v4.model, startDate, closeOnlyUntil, close, intraday, tree, scenarios, dailyBars.length]);
  const showMap = mapOn && view === "v4" && !intraday;
  const sections: QaSection[] = [
    ...(showMap ? [{ id: "ew2-m", nav: "Bản đồ", title: full ? "Bản đồ cấu trúc sóng" : "Bản đồ cấu trúc sóng (v5)" }] : []),
    { id: "ew2-a", nav: "Tóm tắt", title: "Câu trả lời" },
    { id: "ew2-b", nav: "Vị trí", title: view === "v4" ? full ? "Vị trí sóng theo bậc" : "Vị trí sóng theo bậc (v4)" : "Vị trí sóng theo khung (v3)" },
    { id: "ew2-c", nav: "Kịch bản", title: view === "v4" ? full ? "Các cách đếm, vùng tỉ lệ và mốc sai" : "Cách đếm, mục tiêu và vô hiệu (v4)" : "Kịch bản có vòng đời (v3)" },
    { id: "ew2-d", nav: "Quy tắc", title: "Quy tắc và hướng dẫn" },
    { id: "ew2-e", nav: "Hiệu quả", title: "Hiệu quả và kiểm định" },
    { id: "ew2-f", nav: "Của tôi", title: "Cách đếm của tôi" },
    { id: "ew2-g", nav: "Công cụ vẽ", title: view === "v4" ? full ? "Công cụ vẽ (bản cũ, bộ đếm khác)" : "Công cụ vẽ (engine sách GET) + đối chiếu" : "Công cụ vẽ · theo sách (engine GET)" },
  ];
  const sec = (k: string) => sections.find((s) => s.id === `ew2-${k}`)!;
  const block = (s: QaSection, badge: ReactNode, body: ReactNode) => (
    <QaBlock key={s.id} id={s.id} title={`${s.id.slice(-1).toUpperCase()} · ${s.title}`} badge={badge} collapsed={collapsed.has(s.id)} onToggle={() => toggle(s.id)}>{body}</QaBlock>
  );
  const primaryRow = v4.model ? ([...v4.model.rows].reverse().find((r) => r.invalidation && r.level >= 2) ?? v4.model.rows[0]) : undefined;
  const targetRow = v4.model ? ([...v4.model.rows].reverse().find((r) => r.frame === "Tuần" && r.targets.length) ?? [...v4.model.rows].reverse().find((r) => r.targets.length)) : undefined;
  const h = v4.history;
  const v4Weekly = v4.model ? [...v4.model.rows].reverse().find((r) => r.frame === "Tuần" && r.current) ?? null : null;
  const layer = view === "v4" ? { on: v4LayerOn, toggle: onToggleV4Layer ?? (() => {}), title: full ? "Vẽ cách đếm chính lên biểu đồ" : "Lớp Elliott v4 (cây ew-v4.2) trên biểu đồ" } : { on: layerOn, toggle: onToggleLayer, title: "Lớp Elliott Pro v3 (cây v3 + kịch bản có sổ) trên biểu đồ" };
  return (
    <div className="q-ui ew2" ref={root} data-testid="elliott-pro-panel-v2" data-elliott-view={view}>
      <header className="ew2-head">
        <h2 className="ew2-title">Elliott Pro</h2>
        <span className="ew2-views" role="radiogroup" aria-label="Phiên bản Elliott Pro">
          {((full ? [["v4", "Bản chính thức (v5.3)"], ["v3", "Bản cũ (v3)"]] : [["v3", "Elliott Pro v3 beta"], ["v4", "Elliott Pro v4"]]) as [ElliottView, string][]).map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={view === k} data-testid={`ew2-view-${k}`} onClick={() => setView(k)} className="ew2-view">{label}</button>
          ))}
        </span>
        <span className="ew2-badge" title={view === "v4" ? (full ? OFFICIAL_REASON : V4_EVIDENCE_LINE) : "Sổ kịch bản v3: lợi thế nhỏ, chưa trừ phí"}>MÔ TẢ · chưa kiểm định</span>
        <button type="button" onClick={layer.toggle} aria-pressed={layer.on} data-testid="ew2-layer" title={layer.title} className="ew2-btn ew2-right">
          {layer.on ? <Eye className="ew2-ico" aria-hidden="true" /> : <EyeOff className="ew2-ico" aria-hidden="true" />}Trên biểu đồ
        </button>
        {view === "v3" ? (
          <span className="ew2-views" role="radiogroup" aria-label="Chế độ vẽ Elliott Pro v3">
            {ELLIOTT_PRO_MODES.map((m) => <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} onClick={() => onMode(m.id)} data-testid={`elliott-pro-panel-mode-${m.id}`} className="ew2-view">{m.label}</button>)}
          </span>
        ) : null}
      </header>
      <p className="ew2-meta" data-testid="ew2-source">
        {view === "v4"
          ? (h ? <>Gateway · phiên {h.asOf.slice(8, 10)}/{h.asOf.slice(5, 7)}/{h.asOf.slice(0, 4)} · {ticker} · dữ liệu từ {h.bars[0]?.date.slice(5, 7)}/{h.bars[0]?.date.slice(0, 4)}{closeOnlyUntil ? ` · tới ${closeOnlyUntil.slice(0, 4)} nhiều phiên chỉ có giá đóng cửa` : ""} · {full ? "bộ đếm ew-v5.3" : "engine ew-v4.2"}</> : `${ticker} · lịch sử dài Gateway · ${full ? "bộ đếm ew-v5.3" : "engine ew-v4.2"}`)
          : <>{ticker} · cây v3 (ew-v3.1) đếm trên tối đa 750 phiên · kịch bản ghi sổ ew-scn-1.0 · khung {timeframe}</>}
      </p>
      <SectionNav sections={sections} collapsed={collapsed} onOpen={(id) => toggle(id, true)} root={rootRef} />

      {showMap ? block(sec("m"), "MÔ TẢ · chưa kiểm định", <ElliottMapPanel ticker={ticker} history={v4.history} bars={v4.history?.bars ?? null} chartClose={close} onOverlay={onMapOverlay} />) : null}
      {block(sec("a"), `${answers.length} câu trả lời · MÔ TẢ`, <AnswerCards answers={answers} testId="ew2-answers" />)}

      {view === "v4" ? (
        <>
          {block(sec("b"), v4.model ? `${v4.model.rows.length} bậc` : "Chưa có", intraday
            ? <MissingNote>Elliott Pro v4 chỉ có khung Tuần và Ngày. Chuyển biểu đồ sang khung Ngày, hoặc xem chế độ v3 beta cho khung trong ngày.</MissingNote>
            : v4.isLoading ? <MissingNote>Đang tải lịch sử dài và đếm sóng…</MissingNote>
            : v4.model ? <div className="ew2-legacy"><Ladder m={v4.model} /></div>
            : <MissingNote>{v4.error ? `Không tải được lịch sử dài cho ${ticker}.` : v4Mismatch ? "Giá lịch sử dài chưa khớp giá trên biểu đồ nên chưa hiện mức nào." : v4.enabled ? (full ? v4raw.official?.map.error ?? "Chưa có cách đếm hợp lệ." : "Chưa dựng được cây sóng v4 (thiếu nến).") : "Elliott v4 cần Gateway (lịch sử dài)."}</MissingNote>)}
          {block(sec("c"), v4.model ? `${v4.model.cards.length} cách đếm` : "Chưa có", v4.model && !intraday ? (
            <div className="ew2-legacy">
              <Cards m={v4.model} pick={0} std={std} onPick={(i) => { const id = std ? v4.model?.cards[i]?.countId : null; if (id) setElliottPick(ticker, id); }} />
              {std ? <ElliottCountPicker ticker={ticker} full /> : null}
              <p className="ew2-dim">{full ? `Cả các cách đếm đều đúng luật; thứ hạng theo độ khớp hình dạng, không phải xác suất. ${std ? "Bấm một cách đếm để xem trên biểu đồ; bấm Ghim để giữ." : "Chọn hoặc ghim cách đếm khác ở thẻ Bản đồ."}` : "Phần trăm là tỉ trọng điểm giữa các cách đếm, không phải xác suất (chưa hiệu chỉnh)."}</p>
              {targetRow?.current ? <p data-testid="ew2-v4-targets">{full ? "Vùng tỉ lệ" : "Vùng mục tiêu"} {targetRow.current.text}: <b>{targetRow.targets.map((t) => fmt(t.price)).join(" – ")}</b>{close ? <span className="ew2-dim"> ({targetRow.targets.map((t) => distPct(t.price, close)).join(" … ")} so với giá)</span> : null}<span className="ew2-dim"> · {targetRow.targets.map((t) => t.label).join(" · ")}; tỉ lệ sách, chưa kiểm định.</span></p> : null}
              <div className="ew2-actions">
                {primaryRow ? <InvalidationAlertButton r={primaryRow} ticker={ticker} official={full} /> : null}
                <V4FollowButton ticker={ticker} row={targetRow ?? primaryRow} official={full} />
              </div>
              {!full && <MissingNote>Khác v3 beta: v4 chưa có điểm kích hoạt và vòng đời từng kịch bản (chờ kích hoạt → đạt mục tiêu → vô hiệu); sổ kịch bản riêng của v4 ghi ở khối E.</MissingNote>}
            </div>
          ) : <MissingNote>{intraday ? "Chỉ có ở khung Tuần / Ngày." : "Chưa có cách đếm."}</MissingNote>)}
          {block(sec("d"), full ? "Luật cứng" : v4.model?.guide ? `${v4.model.guide.ok}/${v4.model.guide.total} hướng dẫn` : "—", v4.model && !intraday ? <div className="ew2-legacy"><V4Rules m={v4.model} /></div> : <MissingNote>{full ? "Chưa có cách đếm." : "Chưa dựng được cây v4."}</MissingNote>)}
          {full ? block(sec("e"), "MÔ TẢ", <OfficialEvidence />) : block(sec("e"), "EW-r1 KHÔNG ĐẠT", <div className="ew2-legacy"><V4Metrics /><V4LiveBlock ticker={ticker} /></div>)}
          {block(sec("f"), minePoints?.length ? "Có cách đếm tay" : "Chưa có", <div className="ew2-legacy"><V4MineCompare m={v4.model} points={minePoints} degree={mineDegree} />{mine}</div>)}
          {block(sec("g"), "Công cụ vẽ + đối chiếu", (
            <div className="ew2-legacy" data-testid="elliott-pro-book">
              <div className="ew2-v4opts" data-testid="ew2-v4opts" role="group" aria-label="Bản vẽ riêng cho cây v4">
                <b>{full ? "Vẽ theo cách đếm chính:" : "Vẽ theo cây v4:"}</b>
                {(Object.keys(V4_OPT_LABEL) as V4OptKey[]).map((k) => (
                  <button key={k} type="button" className="ew2-btn" aria-pressed={v4Opts[k]} title={V4_OPT_TITLE[k]} data-testid={`ew2-v4opt-${k}`} onClick={() => onToggleV4Opt?.(k)}>
                    {v4Opts[k] ? <Eye className="ew2-ico" aria-hidden="true" /> : <EyeOff className="ew2-ico" aria-hidden="true" />}{V4_OPT_LABEL[k]}
                  </button>
                ))}
                {std && features.elliottClear && (
                  <button type="button" className="ew2-btn" aria-pressed={!v4Opts.noLine} title="Đường đi qua các đỉnh, đáy sóng. Tắt = chỉ còn nhãn" data-testid="ew2-v4opt-line" onClick={() => onToggleV4Opt?.("noLine")}>
                    {v4Opts.noLine ? <EyeOff className="ew2-ico" aria-hidden="true" /> : <Eye className="ew2-ico" aria-hidden="true" />}Đường nối
                  </button>
                )}
              </div>
              <p className="ew2-dim">{std && features.elliottClear ? "Các" : "Bốn"} nút trên vẽ từ {full ? "cách đếm chính (kèm lớp Trên biểu đồ ở đầu bảng)" : "chính cây v4 (đã gồm lớp v4 trên biểu đồ)"}; chỉ ở khung Tuần / Ngày. Kênh và kịch bản là hình học minh hoạ, chưa kiểm định.</p>
              <MissingNote>{full ? "Phần dưới là bộ đếm cũ, có thể khác cách đếm chính: chỉ dùng để đối chiếu. " : ""}Các nút vẽ của engine sách dưới đây (Trên biểu đồ, Oscillator, Fibonacci, Kênh &amp; mốc, Bậc nhỏ, Kịch bản, Phác đồ chi tiết) dùng engine sách (GET): đếm riêng, KHÔNG phải {full ? "cách đếm chính" : "cây v4"}. {full ? "Lớp của cách đếm chính" : "Lớp v4 trên chart"} bật bằng nút lớp ở đầu bảng.</MissingNote>
              <ElliottBookViewContext.Provider value="v4">{book}</ElliottBookViewContext.Provider>
              {!full && <>
              <table className="ew2-table" data-testid="elliott-compare">
                <caption>Hai engine nói gì (khung Ngày)</caption>
                <thead><tr><th scope="col">Engine</th><th scope="col">Nói gì</th></tr></thead>
                <tbody>
                  <tr><th scope="row">v4.2 (mới)</th><td>{v4Weekly?.current ? `${DEGREE_VI[v4Weekly.degree]} ${v4Weekly.title} · đang ${v4Weekly.current.text}` : "—"}</td></tr>
                  <tr><th scope="row">v3 (có sổ)</th><td>{frames[1].t ? (frames[1].t.levels.length > 1 ? "Có cây v3 — xem chế độ v3 beta" : "—") : "—"}</td></tr>
                </tbody>
              </table>
              <p className="ew2-dim">Hai engine có thể khác nhau: v3 đếm trên 750 phiên, mỗi khung một cây; v4 đếm một cây trên lịch sử dài. Muốn xem cây v3 và sổ kịch bản v3, chọn chế độ "Elliott Pro v3 beta".</p>
              </>}
            </div>
          ))}
        </>
      ) : (
        <>
          {block(sec("b"), `${frames.filter((f) => f.t).length} khung`, <div className="ew2-legacy"><V3Frames frames={frames} /></div>)}
          {block(sec("c"), `${scenarios.length} kịch bản`, (
            <div className="ew2-legacy" data-testid="elliott-pro-scenarios">
              <p className="ew2-dim">Kịch bản có vòng đời từ cây v3 — đang ghi sổ ew-scn-1.0 (giữ nguyên để không đứt chuỗi đo).</p>
              <ElliottScenarioList items={scenarios} />
              {scenarios.filter((v) => !v.sc.provisional && (v.lc.state === "waiting" || v.lc.state === "triggered")).slice(0, 3).map((v) => (
                <div key={v.sc.id} className="ew2-follow"><span>{v.sc.title} {v.sc.dir > 0 ? "↑" : "↓"} · {STATE_LABEL[v.lc.state]}:</span><FollowButton sc={v.sc} ticker={ticker} tf={tf} /></div>
              ))}
              <ElliottLedgerSummary />
            </div>
          ))}
          {block(sec("d"), shown ? `bậc ${lv}` : "Chưa có", (
            <div className="ew2-legacy" data-testid="elliott-pro-rules">
              {shown ? <>
                <RuleBlock n={shown} title={`v3 · bậc ${lv} (đang xem)`} />
                {shown.children.filter((c) => (c.kind === "motive" || c.kind === "corrective") && c.fit).slice(-3).map((c, k) => <RuleBlock key={k} n={c} title={`v3 · sóng con ${shown.childLabels[shown.children.indexOf(c)] ?? ""}`} />)}
              </> : <MissingNote>Chưa có cấu trúc để xét quy tắc.</MissingNote>}
              <p className="ew2-dim">Quy tắc cứng loại bỏ, hướng dẫn mềm xếp hạng (không phải xác suất).</p>
            </div>
          ))}
          {block(sec("e"), "Lợi thế nhỏ, chưa trừ phí", <div className="ew2-legacy" data-testid="elliott-pro-performance"><ElliottLedgerSummary /><SymbolLedger ticker={ticker} /><BacktestTable /></div>)}
          {block(sec("f"), minePoints?.length ? "Có cách đếm tay" : "Chưa có", <div className="ew2-legacy" data-testid="elliott-pro-mine">{mine}</div>)}
          {block(sec("g"), "Engine GET cũ", <div className="ew2-legacy" data-testid="elliott-pro-book">{book}</div>)}
        </>
      )}
    </div>
  );
}
