import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from "react";
import "../../../styles/q-glass.css"; // OG0: chủ đề kính dùng chung — nạp TRƯỚC ta-glass.css để luật riêng của chart thắng (cùng độ đặc hiệu)
import { Boxes, ChartCandlestick, Funnel, ScanSearch, type LucideIcon } from "lucide-react";
import "../../../styles/ta-glass.css"; // chuẩn kính tối của tab Kỹ thuật (T-011, docs/quanta-ui-v2/01 §7)
import { useAppStore } from "../../../store/useAppStore";
import TickerSelector, { DEFAULT_TA_SYMBOL } from "./TickerSelector";
import EliteHlStrip from "./EliteHlStrip";
import TaCommandCenterTab from "./TaCommandCenterTab";
import PanelBoundary from "./workspace/PanelBoundary";
import type { ChartHighlight } from "./TVChartPanel";
import GoldenSepaPanel from "./GoldenSepaPanel";
import ConvergencePanelV2 from "./ConvergencePanelV2";
import { isMarketGatewayEnabled } from "../../../services/marketDataClient";
import PatternScannerPanel from "./PatternScannerPanel";
const FinderPanel = lazy(() => import("./AIPatternFinder/Panel"));
import SubTabNavigation, { TABS, type SubTabKey } from "./SubTabNavigation";
import type { NoteFocus } from "./smartnote/PatternNotesBlock";
import type { NoteSource } from "../../../hooks/usePatternNotes";
import AIChartVisionTab from "./AIChartVision";
import TechnicalFilterPanel from "./TechnicalFilterPanel";
import IhsFilterPanel from "./ihs/IhsFilterPanel";
import Cong0Panel from "./Cong0Panel";
import Cycle3DPanel from "./Cycle3DPanel";
import SepaPanel from "./SepaPanel";
import { FEATURES_DEFAULT, useMarketFeatures } from "../../../hooks/useMarketFeatures";

/** Elliott Pro v4 · EW0: trang duyệt nhãn chuẩn — chỉ khi có ?elliottGold=1 (không vào menu, tải riêng khi cần). */
const ElliottGoldReview = lazy(() => import("./elliott/ElliottGoldReview"));
const showGoldReview = () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("elliottGold") === "1";
/** Wyckoff Pro · WP0: trang duyệt nhãn chuẩn Wyckoff — chỉ khi có ?wyckoffGold=1. */
const WyckoffGoldReview = lazy(() => import("./wyckoff/WyckoffGoldReview"));
const showWyckoffGold = () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("wyckoffGold") === "1";

/** Smart Note v2 (N3): bộ lọc -> nguồn mô hình. AI Chart Vision không phải bộ lọc mô hình. */
const SUBTAB_SOURCE: Partial<Record<SubTabKey, NoteSource>> = { pattern: "patterns", convergence: "convergence", golden: "sepa", camslim: "camslim", "base-breakout": "base-breakout", sepa: "sepa" };

/**
 * Blueprint "2 tab con" (03/12/2026): tab Kỹ thuật tách thành
 *   1. Phân tích kỹ thuật — Super Chart + Smart Note (TaCommandCenterTab, giữ nguyên);
 *   2. Bộ Lọc — 7 bộ lọc (kể cả AI Chart Vision), dựng khi mở lần đầu rồi GIỮ trong cây (như Phòng họp AI ở Elite10Hub).
 *   3. Chu kỳ 3D — Cycle3D v1.3 (đồng thuận năm trường phái + bảng 3D một mã), CẠNH Bộ Lọc. Chỉ hiện khi Gateway bật FEATURE_CYCLE3D
 *      (/api/market/features); tắt thì thanh tab y như trước (2 tab) và ?sub=cycle3d rơi về tab 1.
 * URL: ?sub=analysis|filters|cycle3d & ?screener=<khoá bộ lọc>; link cũ ?tab=phan-tich-ky-thuat (không có sub) mở tab 1.
 */
export type TaMainSubTab = "analysis" | "filters" | "cycle3d";
const MAIN_SUBS: readonly { id: TaMainSubTab; label: string; icon: LucideIcon }[] = [
  { id: "analysis", label: "Phân tích kỹ thuật", icon: ChartCandlestick },
  { id: "filters", label: "Bộ Lọc", icon: Funnel },
  { id: "cycle3d", label: "Chu kỳ 3D", icon: Boxes },
];
const isMainSub = (v: unknown): v is TaMainSubTab => MAIN_SUBS.some((s) => s.id === v);
/** Nơi người dùng chọn mã trước khi sang chart: một bộ lọc, hoặc tab Chu kỳ 3D. */
type ReturnFrom = SubTabKey | "cycle3d";
const SUB_PARAM = "sub";
const SCREENER_PARAM = "screener";
const isSubTabKey = (v: unknown): v is SubTabKey => v==="pattern-finder" || TABS.some((t) => t.key === v);
const labelOf = (k: ReturnFrom) => (k === "cycle3d" ? "Chu kỳ 3D" : k==="pattern-finder"?"AI Pattern Finder":TABS.find((t) => t.key === k)?.label ?? k);

function readUrl(): { sub: TaMainSubTab; screener: SubTabKey } {
  const q = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  const s = q.get(SCREENER_PARAM);
  const sub = q.get(SUB_PARAM);
  return { sub: isMainSub(sub) ? sub : "analysis", screener: isSubTabKey(s) ? s : "pattern" };
}

/** Ghi tab con lên URL bằng replaceState (không thêm mục lịch sử; giữ ?tab=… và các tham số khác). */
function writeUrl(sub: TaMainSubTab, screener: SubTabKey) {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get(SUB_PARAM) === sub && url.searchParams.get(SCREENER_PARAM) === screener) return;
    url.searchParams.set(SUB_PARAM, sub);
    url.searchParams.set(SCREENER_PARAM, screener);
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  } catch { /* môi trường không có history */ }
}

export default function TaVnIndexTab() {
  const globalSelectedTicker = useAppStore((s) => s.selectedTicker);
  // Mặc định VN-Index (TA_VNINDEX_UPGRADE_SPEC §2.1.1) — mã đang chọn ở nơi khác vẫn được ưu tiên.
  const [ticker, setTicker] = useState(globalSelectedTicker ?? DEFAULT_TA_SYMBOL);
  const [initial] = useState(readUrl);
  const [mainSub, setMainSub] = useState<TaMainSubTab>(initial.sub);
  const [requestedTab, setActiveSubTab] = useState<SubTabKey>(initial.screener);
  // Lazy mount + keep-alive: tab Bộ Lọc chỉ dựng khi mở lần đầu, sau đó ẩn (display:none) chứ không huỷ — giữ kết quả quét / cuộn.
  const [filtersOpened, setFiltersOpened] = useState(mainSub === "filters");
  useEffect(() => { if (mainSub === "filters") setFiltersOpened(true); }, [mainSub]);
  // Tab Chu kỳ 3D: chỉ khi Gateway bật FEATURE_CYCLE3D. Dựng khi mở lần đầu rồi giữ trong cây như Bộ Lọc.
  const features = useMarketFeatures();
  // Mở thẳng bằng đường dẫn: chờ Gateway báo cờ (tối đa 6 giây) để không nháy sang bộ lọc khác rồi mới quay lại.
  const [finderWaited, setFinderWaited] = useState(false);
  useEffect(() => { const t = setTimeout(() => setFinderWaited(true), 6000); return () => clearTimeout(t); }, []);
  const finderPending = requestedTab === "pattern-finder" && features === FEATURES_DEFAULT && !finderWaited;
  const activeSubTab = requestedTab === "pattern-finder" && !features.patternFinder && !finderPending ? "pattern" : requestedTab;
  const [finderSource,setFinderSource]=useState<{symbol:string}>();
  const [finderMounted,setFinderMounted]=useState(false);
  useEffect(()=>{if(activeSubTab==="pattern-finder")setFinderMounted(true)},[activeSubTab]);
  const [csView, setCsView] = useState<"cup" | "ihs">("cup");
  const subs = MAIN_SUBS.filter((s) => s.id !== "cycle3d" || features.cycle3d);
  const [c3dOpened, setC3dOpened] = useState(false);
  useEffect(() => { if (mainSub === "cycle3d" && features.cycle3d) setC3dOpened(true); }, [mainSub, features.cycle3d]);
  const shownSub: TaMainSubTab = mainSub === "cycle3d" && !features.cycle3d ? "analysis" : mainSub;
  // Bộ lọc (hoặc tab Chu kỳ 3D) vừa đưa người dùng sang chart -> thanh "← Quay lại …".
  const [returnFromFilter, setReturnFromFilter] = useState<ReturnFrom | null>(null);
  // Super Chart SC4: mẫu hình chọn ở Pattern Scanner v2 -> khoanh vùng trên biểu đồ (nối lại đường đã đứt từ khi thay bộ lọc cũ).
  const [highlight, setHighlight] = useState<ChartHighlight | null>(null);
  // Smart Note v2 (N3): bộ lọc nào vừa chọn mã -> Smart Note mở sẵn nhóm mô hình của bộ lọc đó (Golden SEPA -> SEPA). Không tự vẽ (Q2).
  const [noteFocus, setNoteFocus] = useState<NoteFocus | null>(null);
  useEffect(() => {
    if (globalSelectedTicker) setTicker(globalSelectedTicker);
  }, [globalSelectedTicker]);

  // Đồng bộ URL khi người dùng chuyển tab (bỏ lần dựng đầu: link cũ không bị ghi thêm tham số).
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    writeUrl(shownSub, activeSubTab);
  }, [shownSub, activeSubTab]);

  // TVChartPanel tự cuộn khung chart lên đầu khi nhận noteFocus (từ thời bộ lọc nằm dưới chart; chart dựng lại khi đổi mã nên cuộn
  // đến muộn ~1 giây) -> thanh "Quay lại Bộ Lọc" bị khuất. Trong 2,5 giây sau khi chọn mã: khi trang dừng cuộn mà thanh tab con
  // đã bị đẩy khuất thì cuộn trả về một lần. Người dùng tự cuộn / gõ phím -> huỷ.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const revealUntil = useRef(0);
  useEffect(() => {
    let t: number | undefined;
    const onScroll = () => {
      if (Date.now() > revealUntil.current) return;
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        const el = rootRef.current;
        if (!el || Date.now() > revealUntil.current || el.getBoundingClientRect().top >= 0) return;
        revealUntil.current = 0;
        el.scrollIntoView?.({ behavior: "smooth", block: "start" });
      }, 200);
    };
    const cancel = () => { revealUntil.current = 0; };
    document.addEventListener("scroll", onScroll, true);
    for (const ev of ["wheel", "touchstart", "keydown"] as const) window.addEventListener(ev, cancel, { passive: true });
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("scroll", onScroll, true);
      for (const ev of ["wheel", "touchstart", "keydown"] as const) window.removeEventListener(ev, cancel);
    };
  }, []);

  const handleCandidateSelect = (symbol: string, h?: Omit<ChartHighlight, "n"> | null) => {
    setTicker(symbol);
    setHighlight(h ? { ...h, n: Date.now() } : null);
    // IHS: chọn mã ở tab con "Vai đầu vai ngược" của CAN SLIM -> Smart Note mở nhóm Vai đầu vai ngược.
    const src = activeSubTab === "camslim" && features.ihs && csView === "ihs" ? "ihs" : SUBTAB_SOURCE[activeSubTab];
    if (src) setNoteFocus({ source: src, n: Date.now() });
    else if(activeSubTab==="pattern-finder") setNoteFocus(null);
    setReturnFromFilter(activeSubTab);
    setMainSub("analysis");
    revealUntil.current = Date.now() + 2500;
  };

  // Chọn mã ở tab Chu kỳ 3D -> sang chart, thanh "← Quay lại Chu kỳ 3D".
  const handleCycle3dSelect = (symbol: string) => {
    setTicker(symbol);
    setHighlight(null);
    setReturnFromFilter("cycle3d");
    setMainSub("analysis");
    revealUntil.current = Date.now() + 2500;
  };

  const handleTabChange = (tab: SubTabKey) => setActiveSubTab(tab);
  // Bảng phụ của các bộ lọc -> mở thẳng AI Chart Vision cho mã đó (vẫn ở tab Bộ Lọc).
  const openVision = (symbol: string) => {
    setTicker(symbol);
    setActiveSubTab("aichart");
    setMainSub("filters");
  };

  const subRefs = useRef<Record<TaMainSubTab, HTMLButtonElement | null>>({ analysis: null, filters: null, cycle3d: null });
  const onSubKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = subs.findIndex((s) => s.id === shownSub);
    const n = e.key === "ArrowRight" ? (i + 1) % subs.length : e.key === "ArrowLeft" ? (i - 1 + subs.length) % subs.length : -1;
    if (n < 0) return;
    e.preventDefault();
    setMainSub(subs[n].id);
    subRefs.current[subs[n].id]?.focus();
  };

  const gw = isMarketGatewayEnabled();
  const needGw = (name: string) => <p className="text-[10px] text-slate-500 italic py-4 text-center">{name} cần Market Gateway (chưa bật cho môi trường này).</p>;

  return (
    <div className="ta-vnindex-tab q-glass ta-glass" data-testid="ta-glass-root" ref={rootRef} style={{ scrollMarginTop: 64 }}>
      {showGoldReview() && (
        <Suspense fallback={<p className="text-[11px] text-slate-400">Đang mở trang duyệt nhãn Elliott…</p>}>
          <PanelBoundary label="Duyệt nhãn chuẩn Elliott"><ElliottGoldReview /></PanelBoundary>
        </Suspense>
      )}
      {showWyckoffGold() && (
        <Suspense fallback={<p className="text-[11px] text-slate-400">Đang mở trang duyệt nhãn Wyckoff…</p>}>
          <PanelBoundary label="Duyệt nhãn chuẩn Wyckoff"><WyckoffGoldReview /></PanelBoundary>
        </Suspense>
      )}
      {/* Thanh tab con cấp 1 — chuẩn dự án .q-subtabs (như Elite10Hub / Tổng quan); phím ← → chuyển tab. */}
      {/* 05/12: dải Danh mục Elite HL + cổ phiếu chờ nằm CÙNG HÀNG thanh tab con (khoảng trống bên phải) — màn hẹp tự xuống dòng. */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 8 }}>
      <div role="tablist" aria-label="Kỹ thuật" className="q-subtabs" style={{ flexWrap: "nowrap", overflowX: "auto", marginBottom: 0, flexShrink: 0 }}>
        {subs.map((s) => (
          <button
            key={s.id} type="button" role="tab" id={`ta-${s.id}-tab`} aria-selected={shownSub === s.id} aria-controls={`ta-${s.id}-pane`}
            tabIndex={shownSub === s.id ? 0 : -1} ref={(el) => { subRefs.current[s.id] = el; }} onKeyDown={onSubKey} onClick={() => setMainSub(s.id)}
            className="q-subtab" style={{ flexShrink: 0 }} data-testid={`ta-subtab-${s.id}`}
          >
            <span className="q-subtab-icon" aria-hidden="true"><s.icon /></span>
            {s.label}
            {s.id === "filters" && <span className="num q-subtab-badge">{TABS.length + (features.patternFinder ? 1 : 0)}</span>}
          </button>
        ))}
      </div>
      {shownSub === "analysis" && (
        <div style={{ flex: "1 1 360px", minWidth: 0, display: "flex", justifyContent: "flex-end" }}>
          <EliteHlStrip enabled={shownSub === "analysis"} current={ticker} onPick={(t) => { setTicker(t); setHighlight(null); }} />
        </div>
      )}
      </div>

      {/* Tab con 1 — Chart + bảng điều khiển (Super Chart). Ẩn chứ không huỷ: TVChartPanel tự đo lại kích thước khi hiện lại (ResizeObserver). */}
      <div id="ta-analysis-pane" role="tabpanel" aria-labelledby="ta-analysis-tab" data-testid="ta-analysis-pane" style={{ display: shownSub === "analysis" ? undefined : "none" }}>
        {returnFromFilter !== null && (
          <div
            role="status"
            data-testid="ta-return-filter"
            style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)", borderRadius: 8, padding: "6px 10px", marginBottom: 8 }}
          >
            <span style={{ fontSize: 13, color: "var(--q-text-2)" }}>
              Đang xem mã <b style={{ color: "var(--q-text)", fontWeight: 600 }}>{ticker}</b> từ bộ lọc <b style={{ color: "var(--q-text)", fontWeight: 600 }}>{labelOf(returnFromFilter)}</b>
            </span>
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" className="ws-btn" data-testid="ta-return-filter-back" onClick={() => setMainSub(returnFromFilter === "cycle3d" ? "cycle3d" : "filters")}>← Quay lại {returnFromFilter === "cycle3d" ? "Chu kỳ 3D" : "Bộ Lọc"}</button>
              <button type="button" className="ws-btn" data-testid="ta-return-filter-close" aria-label="Đóng" title="Đóng" onClick={() => setReturnFromFilter(null)}>✕</button>
            </div>
          </div>
        )}
        {/* Ô chọn mã nằm trong thanh đầu của workspace. */}
        <PanelBoundary label="biểu đồ" resetKey={ticker} testid="panel-error-chart"><TaCommandCenterTab ticker={ticker} onRequestTickerChange={setTicker} highlight={highlight} noteFocus={noteFocus} paneVisible={shownSub === "analysis"} tickerSlot={<>
          <TickerSelector indexMenu={features.taToolbarV2} ticker={ticker} onChange={(t) => { setTicker(t); setHighlight(null); }} />
          {features.patternFinder && /^[A-Z][A-Z0-9]{2}$/.test(ticker) && <button type="button" className="ws-btn" data-testid="pf-similar" title={`Tìm mã có biểu đồ giống ${ticker}`} aria-label={`Tìm mã có biểu đồ giống ${ticker}`} onClick={() => { setFinderSource({ symbol: ticker }); setActiveSubTab("pattern-finder"); setMainSub("filters"); }}><ScanSearch className="w-3.5 h-3.5" /></button>}
        </>} /></PanelBoundary>
      </div>

      {/* Tab con 2 — 7 bộ lọc. Dựng khi mở lần đầu, sau đó giữ trong cây. Đây vẫn là nơi DUY NHẤT render các bộ lọc. */}
      {filtersOpened && (
        <div id="ta-filters-pane" role="tabpanel" aria-labelledby="ta-filters-tab" data-testid="ta-filters-pane" style={{ display: shownSub === "filters" ? undefined : "none" }}>
          <div className="sticky top-0 z-20 backdrop-blur-md" style={{ background: "color-mix(in srgb, var(--q-bg) 85%, transparent)" }}>
            <SubTabNavigation finder={features.patternFinder} activeTab={activeSubTab} onTabChange={handleTabChange} />
          </div>
          <div style={{ marginTop: 8 }}>
            {/* Bộ Lọc phần 1 — Cổng 0 v0.4 (pha, chu kỳ, vùng điều chỉnh, đa khung). Phần 2 là các bộ lọc bên dưới; hai phần nối theo mã (mục 3.3). */}
            {gw && activeSubTab !== "pattern-finder" && activeSubTab !== "aichart" && <PanelBoundary label="Cổng 0 v0.4" resetKey="cong0" testid="panel-error-cong0"><Cong0Panel onSelectTicker={handleCandidateSelect} /></PanelBoundary>}
            {finderPending && <p role="status">Đang tải bộ quét…</p>}
            {features.patternFinder && (finderMounted||activeSubTab==="pattern-finder") && <div hidden={activeSubTab!=="pattern-finder"}>
              <PanelBoundary label="AI Pattern Finder" resetKey="pattern-finder">
                <Suspense fallback={<p>Đang tải bộ quét…</p>}><FinderPanel visible={shownSub==="filters"&&activeSubTab==="pattern-finder"} source={finderSource} features={features} open={handleCandidateSelect} vision={openVision}/></Suspense>
              </PanelBoundary>
            </div>}
            {activeSubTab === "aichart" ? (
              <PanelBoundary label="AI Chart Vision" resetKey={ticker}><AIChartVisionTab ticker={ticker} onRequestTickerChange={setTicker} onOpenScreener={(tab) => handleTabChange(tab as SubTabKey)} /></PanelBoundary>
            ) : (
              <PanelBoundary label="bộ lọc" resetKey={activeSubTab} testid="panel-error-filter">
                {/* Pattern Scanner v2 (Pring, P4) thay Pattern Scanner cũ của Project A (/api/pattern-scan, chỉ 4 mẫu, báo mô hình cũ). */}
                {activeSubTab === "pattern" && (gw ? <PatternScannerPanel onSelectTicker={handleCandidateSelect} onOpenVision={openVision} /> : needGw("Pattern Scanner v2"))}
                {/* Hợp lưu v2 chạy trên Gateway (bộ lọc cũ của Project A đã gỡ khỏi tab — H4). */}
                {activeSubTab === "convergence" && (gw ? <ConvergencePanelV2 onSelectTicker={handleCandidateSelect} onOpenVision={openVision} /> : needGw("Bộ lọc Hợp lưu v2"))}
                {/* IH5: khi Gateway bật FEATURE_IHS, CAN SLIM có 2 tab con "Cốc tay cầm" | "Vai đầu vai ngược"; tắt -> y như main. */}
                {activeSubTab === "camslim" && features.ihs && (
                  <div role="tablist" aria-label="Mẫu hình CAN SLIM" className="flex gap-1 mb-2 text-[11px]" data-testid="cs-pattern-tabs">
                    {([["cup", "Cốc tay cầm"], ["ihs", "Vai đầu vai ngược"]] as const).map(([k, label]) => (
                      <button key={k} type="button" role="tab" aria-selected={csView === k} onClick={() => setCsView(k)} data-cs-view={k}
                        className={`px-2.5 py-1 rounded-full border ${csView === k ? "border-white/30 bg-white/10 text-slate-100" : "border-white/10 text-slate-400 hover:text-slate-200"}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                {activeSubTab === "camslim" && features.ihs && csView === "ihs"
                  ? <IhsFilterPanel onSelectTicker={handleCandidateSelect} />
                  : activeSubTab === "camslim" && <TechnicalFilterPanel strategy="camslim" onSelectTicker={handleCandidateSelect} onOpenVision={openVision} />}
                {activeSubTab === "base-breakout" && <TechnicalFilterPanel strategy="base-breakout" onSelectTicker={handleCandidateSelect} onOpenVision={openVision} />}
                {/* SEPA Minervini (SP4) — chiến lược "sepa" của Gateway; bảng phụ phân tích chuyên sâu theo sách. */}
                {activeSubTab === "sepa" && (gw ? <SepaPanel onSelectTicker={handleCandidateSelect} onOpenVision={openVision} /> : needGw("Bộ lọc SEPA"))}
                {/* SP5: Golden SEPA thay hoàn toàn Golden Filter × Top 20 Kỹ thuật + TA Consensus (Project A). */}
                {activeSubTab === "golden" && (gw ? <GoldenSepaPanel onSelectTicker={handleCandidateSelect} onOpenVision={openVision} /> : needGw("Golden SEPA"))}
              </PanelBoundary>
            )}
          </div>
        </div>
      )}

      {/* Tab con 3 — Chu kỳ 3D (Cycle3D v1.3). Chỉ khi FEATURE_CYCLE3D bật; dựng khi mở lần đầu, sau đó giữ trong cây. */}
      {features.cycle3d && c3dOpened && (
        <div id="ta-cycle3d-pane" role="tabpanel" aria-labelledby="ta-cycle3d-tab" data-testid="ta-cycle3d-pane" style={{ display: shownSub === "cycle3d" ? undefined : "none" }}>
          {gw ? <PanelBoundary label="Cycle3D v1.3" resetKey="cycle3d" testid="panel-error-cycle3d"><Cycle3DPanel onSelectTicker={handleCycle3dSelect} /></PanelBoundary> : needGw("Chu kỳ 3D")}
        </div>
      )}
    </div>
  );
}
