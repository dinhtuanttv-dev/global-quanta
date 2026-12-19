<!-- T-062 · GPT (Codex CLI) · 2026-12-19 03:07 UTC -->

### TỆP MỚI: src/lib/ta-command-center/chart/pringInsightFocus.ts

```ts
import type { OhlcvBar } from "../types";
import { pringInsightSceneItems, ROLE_VI, toChartWeekly, type PringInsightSceneResult, type PringInsightShape } from "./pringScene";
import { GQ_COLORS, LABEL_PRIORITY, rgba, type SceneItem } from "./scene";

export type InsightView =
  | { mode: "off" }
  | { mode: "pattern"; key: string | null }
  | { mode: "chain" };

const distance = (p: PringInsightShape) =>
  p.distancePct != null && Number.isFinite(p.distancePct) ? Math.abs(p.distancePct) : Infinity;

const confirmedAt = (p: PringInsightShape) => p.confirmDate ?? p.breakout?.date ?? p.endDate;

/** Trong cùng nhóm ưu tiên, lấy forming gần nhất hoặc confirmed mới nhất.
 * Nếu bằng nhau, giữ thứ tự Gateway. Không sửa mảng đầu vào.
 */
function best(patterns: readonly PringInsightShape[], rank: (p: PringInsightShape) => number) {
  let pick: PringInsightShape | null = null;
  for (const p of patterns) {
    if (!pick || rank(p) < rank(pick)) pick = p;
    else if (rank(p) === rank(pick)) {
      const better = p.kind === "forming" ? distance(p) < distance(pick) : confirmedAt(p) > confirmedAt(pick);
      if (better) pick = p;
    }
  }
  return pick;
}

/** T-062: mô hình chi tiết của khung đang xem. Khoá người dùng chọn luôn thắng nếu còn hợp lệ. */
export function selectInsightPattern(patterns: readonly PringInsightShape[], focusKey: string | null = null) {
  const focused = focusKey == null ? null : patterns.find((p) => p.key === focusKey);
  return focused ?? best(patterns, (p) => {
    const continuation = p.role === "continuation";
    if (p.kind === "forming") return continuation && p.scenario != null ? 0 : 2;
    return continuation ? 1 : 3;
  });
}

/** Khung lớn ưu tiên cấu trúc đã xác nhận, bất kể vai trò tiếp diễn hay đảo chiều. */
export function selectStructurePattern(patterns: readonly PringInsightShape[]) {
  return best(patterns, (p) => p.kind === "confirmed" ? 0 : 1);
}

/** Cấu trúc tuần trên chart ngày: biên mờ, liền, 1px và duy nhất một nhãn.
 * Giữ ngày phiên cuối tuần của Gateway. Dùng lại phép kẹp nến và nội suy mép trái của PI-3b.
 */
export function structureSceneItems(bars: OhlcvBar[], shape: PringInsightShape): SceneItem[] {
  const lines = shape.lines.filter((l) => l.name !== "Cột cờ");
  if (!bars.length || !lines.length) return [];

  const base = pringInsightSceneItems(bars, [{ ...shape, lines }]);
  const color = shape.dir === "bull" ? GQ_COLORS.bull : GQ_COLORS.bear;
  const edges = base.items.filter((x): x is Extract<SceneItem, { kind: "segment" }> => x.kind === "segment");
  if (!edges.length) return [];

  // Dựng lại segment để không mang theo dash, độ đậm hay thuộc tính của hình chi tiết.
  const items: SceneItem[] = edges.map(({ a, b }) => ({
    kind: "segment", a, b, color: rgba(color, 0.3), width: 1,
  }));
  const role = shape.role ? ROLE_VI[shape.role] : null;
  items.push({
    kind: "text", ...edges[0].a,
    label: {
      text: `Tuần: ${shape.label}${role ? ` (${role})` : ""}`,
      color: rgba(color, 0.7), priority: LABEL_PRIORITY.other,
    },
  });
  return items;
}

/** Một mô hình chi tiết + cấu trúc tuần nếu đang ở D.
 * Bộ đếm drawn/dropped/clipped chỉ mô tả mô hình chi tiết.
 */
export function insightPatternScene(
  bars: OhlcvBar[],
  timeframe: string,
  daily: PringInsightShape[],
  weekly: PringInsightShape[],
  focusKey: string | null,
): PringInsightSceneResult | null {
  if (timeframe !== "D" && timeframe !== "W") return null;

  const pick = selectInsightPattern(timeframe === "W" ? weekly : daily, focusKey);
  const structure = timeframe === "D" ? selectStructurePattern(weekly) : null;
  const background = structure ? structureSceneItems(bars, structure) : [];

  if (!pick) return background.length ? { items: background, drawn: 0, dropped: 0, clipped: 0 } : null;

  const selected = timeframe === "W" ? toChartWeekly([pick])[0] : pick;
  const detail = pringInsightSceneItems(bars, [selected], { focusKey: selected.key });
  return { ...detail, items: [...background, ...detail.items] };
}
```

### SỬA: src/components/MainTabs/TaVnIndex/TVChartPanel.tsx

**TÌM**

```ts
import { pringInsightSceneItems, toChartWeekly } from "../../../lib/ta-command-center/chart/pringScene";
```

**THAY BẰNG**

```ts
import { toChartWeekly } from "../../../lib/ta-command-center/chart/pringScene";
import { insightPatternScene, type InsightView } from "../../../lib/ta-command-center/chart/pringInsightFocus";
```

**TÌM**

```ts
  const [pringMarkDoc, setPringMarkDoc] = useState<PringInsightDoc | null>(null); // T-049 PI-1: chuỗi Pring trên chart (null = tắt)
  const [pringShown, setPringShown] = useState(false); // một trạng thái chung cho mọi bản khối (inspector / cổ điển / sheet Thêm)
  const [pringFocus, setPringFocus] = useState<string | null>(null); // T-060 PI-3c: mô hình Insight đang chọn để vẽ mức (null = mô hình chính)
  useEffect(() => { setPringShown(false); setPringMarkDoc(null); setPringFocus(null); }, [ticker]);
```

**THAY BẰNG**

```ts
  const { pringInsightV2 } = useMarketFeatures();

  // PI-1 giữ trạng thái Hiện/Tắt và tài liệu chuỗi riêng.
  const [pi1MarkDoc, setPringMarkDoc] = useState<PringInsightDoc | null>(null);
  const [pringShown, setPringShown] = useState(false);

  // T-062: một chế độ chung cho inspector, cổ điển và sheet Thêm.
  const [insightView, setInsightView] = useState<InsightView>({ mode: "off" });
  const [insightDoc, setInsightDoc] = useState<PringInsightDoc | null>(null);
  const activeInsightDoc = insightDoc?.symbol === ticker.toUpperCase() ? insightDoc : null;

  // Marker effect nhận null ở cả hai chế độ off và pattern của v2.
  const pringMarkDoc = pringInsightV2 === true
    ? (insightView.mode === "chain" ? activeInsightDoc : null)
    : pi1MarkDoc;

  useEffect(() => {
    setPringShown(false);
    setPringMarkDoc(null);
    setInsightDoc(null);
    setInsightView({ mode: "off" });
  }, [ticker, pringInsightV2]);
```

**TÌM**

```ts
  const [timeframe, setTimeframeState] = useState<Timeframe>("D");
```

**THAY BẰNG**

```ts
  const [timeframe, setTimeframeState] = useState<Timeframe>("D");
  useEffect(() => {
    if (pringInsightV2 === true) setInsightView((v) => v.mode === "pattern" ? { mode: "pattern", key: null } : v);
  }, [timeframe, pringInsightV2]);
```

**TÌM**

```ts
    // T-049 PI-1: chuỗi Pring Insight (chỉ khi người dùng bấm "Hiện trên chart"; cờ tắt -> pringMarkDoc luôn null, y như main).
```

**THAY BẰNG**

```ts
    // PI-1 giữ chuỗi ngày. Với v2, chỉ chế độ chuỗi mới cấp pringMarkDoc.
```

Giữ nguyên câu lệnh gọi `pringChainMarkers`, `setMarkers` và dependency của marker effect. `pringMarkDoc` giờ là giá trị dẫn xuất. Chuyển từ `chain` sang `pattern` hoặc `off` làm giá trị này thành `null`, nên effect chạy lại và gỡ các mốc chuỗi.

**TÌM**

```ts
  const { pringInsightV2 } = useMarketFeatures(); // T-060: cờ Pring Insight v2 (dòng riêng, không đụng hàng rào Dòng tiền)
  // fcTape giữ MÃ đã bấm tải (không phải boolean) -> đổi mã là tự hết hiệu lực ngay trong cùng lần render, không chờ effect.
```

**THAY BẰNG**

```ts
  // fcTape giữ MÃ đã bấm tải (không phải boolean) -> đổi mã là tự hết hiệu lực ngay trong cùng lần render, không chờ effect.
```

Giữ nguyên dòng `const { taFlowCenter, taFlowState } = useMarketFeatures();` ngay phía trên.

**TÌM**

```ts
  // T-060 PI-3b: hình Pring Insight v2 ("Hiện trên chart") — khung ngày và tuần; cờ tắt / chưa bấm -> null, chart y như main.
  const pringInsightScene = useMemo(() => {
    if (!pringInsightV2 || !pringMarkDoc) return null;
    const g = timeframe === "D" ? pringMarkDoc.geometry : timeframe === "W" ? pringMarkDoc.weekly?.geometry : null;
    if (!g?.patterns.length) return null;
    return pringInsightSceneItems(currentBars, timeframe === "W" ? toChartWeekly(g.patterns) : g.patterns, { focusKey: pringFocus });
  }, [pringInsightV2, pringMarkDoc, timeframe, currentBars, pringFocus]);
```

**THAY BẰNG**

```ts
  // T-062: chỉ chế độ Mô hình dựng hình Insight. D có thêm cấu trúc tuần ở nền.
  const pringInsightScene = useMemo(() => {
    if (pringInsightV2 !== true || insightView.mode !== "pattern" || !activeInsightDoc) return null;
    return insightPatternScene(currentBars, timeframe, activeInsightDoc.geometry?.patterns ?? [],
      activeInsightDoc.weekly?.geometry?.patterns ?? [], insightView.key);
  }, [pringInsightV2, insightView, activeInsightDoc, currentBars, timeframe]);

  // Chỉ tạm ẩn nguồn trùng khi thật sự có hình. Một nhãn dự phòng đơn độc không đủ.
  const drawingInsight = pringInsightScene?.items.some((item) => item.kind !== "text") === true;
  const hideScanner = drawingInsight && noteDrawn?.source === "patterns";
  const visiblePring = drawingInsight ? null : pringScene;
  const visibleNoteItems = hideScanner ? null : noteItems;
```

**TÌM**

```ts
    profile: sceneProfile, avwap: sceneAvwap, ichimoku: ichiValues, bollinger: bbValues, superTrend: stValues, msGarch: msgarchBands, elliott: elliottScene, pring: pringScene, elliottPro: elliottProInput, elliottV4: elliottV4Model, wyckoffPro: wyckoffProScene,
    shapeDraft, digits: priceDigits, sessionBreaks: isIntradayTf(timeframe), noteOverlay: noteItems, alertOverlay, pringInsight: pringInsightScene?.items ?? null,
  }), [pringInsightScene, currentBars, smc, wyckoffResult, layerState, visiblePrims, draftPrimitive, elliottDraft, fibExtensionMode, highlightRange, sceneProfile, sceneAvwap, ichiValues, bbValues, stValues, msgarchBands, elliottScene, pringScene, elliottProInput, elliottV4Model, wyckoffProScene, shapeDraft, priceDigits, timeframe, noteItems, alertOverlay]);
```

**THAY BẰNG**

```ts
    profile: sceneProfile, avwap: sceneAvwap, ichimoku: ichiValues, bollinger: bbValues, superTrend: stValues, msGarch: msgarchBands, elliott: elliottScene, pring: visiblePring, elliottPro: elliottProInput, elliottV4: elliottV4Model, wyckoffPro: wyckoffProScene,
    shapeDraft, digits: priceDigits, sessionBreaks: isIntradayTf(timeframe), noteOverlay: visibleNoteItems, alertOverlay, pringInsight: pringInsightScene?.items ?? null,
  }), [pringInsightScene, currentBars, smc, wyckoffResult, layerState, visiblePrims, draftPrimitive, elliottDraft, fibExtensionMode, highlightRange, sceneProfile, sceneAvwap, ichiValues, bbValues, stValues, msgarchBands, elliottScene, visiblePring, elliottProInput, elliottV4Model, wyckoffProScene, shapeDraft, priceDigits, timeframe, visibleNoteItems, alertOverlay]);
```

**TÌM**

```ts
  const onDrawNote = (m: NoteModel | null) => {
    setNoteDrawn(m);
    if (!m) return;
```

**THAY BẰNG**

```ts
  const onDrawNote = (m: NoteModel | null) => {
    if (pringInsightV2 === true && m?.source === "patterns") setInsightView({ mode: "off" });
    setNoteDrawn(m);
    if (!m) return;
```

**TÌM**

```ts
  const pringInsight = <PringInsightBlock ticker={ticker} shown={pringShown} onShownChange={setPringShown} onMarkers={setPringMarkDoc}
    onJump={timeframe === "D" ? (d) => jumpToDate(d) : pringInsightV2 && timeframe === "W" ? (d) => jumpToDate(mondayOf(d)) : undefined}
    timeframe={timeframe} focusKey={pringFocus} onFocus={setPringFocus} sceneInfo={pringInsightScene ? { drawn: pringInsightScene.drawn, dropped: pringInsightScene.dropped, clipped: pringInsightScene.clipped } : null} />;
  const patternNotes = <PatternNotesBlock ticker={ticker} focus={notesFocus} drawnId={noteDrawn?.id ?? null} onDraw={onDrawNote} onSave={onSaveNote}
```

**THAY BẰNG**

```ts
  const pringInsight = <PringInsightBlock ticker={ticker}
    shown={pringShown}
    onShownChange={setPringShown} onMarkers={pringInsightV2 === true ? setInsightDoc : setPringMarkDoc}
    onJump={timeframe === "D" ? (d) => jumpToDate(d) : pringInsightV2 && timeframe === "W" ? (d) => jumpToDate(mondayOf(d)) : undefined}
    timeframe={timeframe} view={insightView} onViewChange={setInsightView}
    sceneInfo={pringInsightScene ? { drawn: pringInsightScene.drawn, dropped: pringInsightScene.dropped, clipped: pringInsightScene.clipped } : null} />;
  const patternNotes = <PatternNotesBlock ticker={ticker} focus={notesFocus} drawnId={hideScanner ? null : noteDrawn?.id ?? null} onDraw={onDrawNote} onSave={onSaveNote}
```

`PatternNotesBlock.tsx` dùng `drawnId === m.id ? null : m` khi bấm nút vẽ. Truyền `drawnId={null}` trong lúc tạm ẩn Scanner giúp người dùng bấm lại đúng mô hình đó để chuyển về Scanner ngay.

Các vị trí render `{pringInsight}` trong inspector, cổ điển và sheet Thêm giữ nguyên.

**TÌM**

```ts
            {noteDrawn && (
```

**THAY BẰNG**

```ts
            {noteDrawn && !hideScanner && (
```

### SỬA: src/components/MainTabs/TaVnIndex/smartnote/PringInsightBlock.tsx

**TÌM**

```ts
import { OUTCOME_VI, ROLE_VI, type PringInsightShape } from "../../../../lib/ta-command-center/chart/pringScene";
```

**THAY BẰNG**

```ts
import { OUTCOME_VI, ROLE_VI, type PringInsightShape } from "../../../../lib/ta-command-center/chart/pringScene";
import { selectInsightPattern, selectStructurePattern, type InsightView } from "../../../../lib/ta-command-center/chart/pringInsightFocus";
```

**TÌM**

```ts
  timeframe: string; focusKey: string | null; onFocus?: (key: string | null) => void;
```

**THAY BẰNG**

```ts
  timeframe: string; focusKey: string | null; onFocus?: (key: string | null) => void;
  view?: InsightView; onViewChange?: (view: InsightView) => void;
```

**TÌM**

```ts
function MainPatternCard({ geo, opts, unit, onDraw }: { geo: InsightGeometry | null | undefined; opts: InsightV2Opts; unit: string; onDraw?: (key: string) => void }) {
  const list = geo?.patterns ?? [];
  if (!list.length) return <p className="text-[11px] text-slate-400" data-testid="pring-main-empty">Chưa có mô hình Pring nào gần điểm phá vỡ (≤ 8%) hay vừa xác nhận ({unit}).</p>;
  const main = list.find((p) => p.key === opts.focusKey) ?? list[0];
```

**THAY BẰNG**

```ts
function MainPatternCard({ geo, opts, unit, onDraw, structure }: {
  geo: InsightGeometry | null | undefined; opts: InsightV2Opts; unit: string;
  onDraw?: (key: string) => void; structure: PringInsightShape | null;
}) {
  const list = geo?.patterns ?? [];
  const main = selectInsightPattern(list, opts.focusKey);
  const context = structure && (
    <p className="text-[11px] text-slate-300" data-testid="pring-structure">
      Cấu trúc khung tuần: {structure.label} · {structure.role ? ROLE_VI[structure.role] ?? structure.role : "chưa rõ vai trò"} · {structure.kind === "forming"
        ? "đang hình thành" : structure.confirmDate ? `đã xác nhận ngày ${structure.confirmDate}` : "đã xác nhận"}
    </p>
  );
  if (!main) return <>{context}<p className="text-[11px] text-slate-400" data-testid="pring-main-empty">Chưa có mô hình Pring nào gần điểm phá vỡ (≤ 8%) hay vừa xác nhận ({unit}).</p></>;
```

**TÌM**

```ts
    <div className="rounded-md p-1.5 space-y-1 text-[11px]" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }} data-testid="pring-main">
      <div className="flex items-center gap-1 flex-wrap">
        <span className="text-slate-400">Mô hình {main.key === list[0].key ? "chính" : "đang chọn"} ({unit}):</span>
```

**THAY BẰNG**

```ts
    <div className="rounded-md p-1.5 space-y-1 text-[11px]" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }} data-testid="pring-main">
      {context}
      <div className="flex items-center gap-1 flex-wrap">
        <span className="text-slate-400">Mô hình {main.key === opts.focusKey ? "đang chọn" : "chính"} ({unit}):</span>
```

**TÌM**

```ts
              style={{ border: `1px solid ${p.key === main.key ? "var(--q-accent, #4f8ef7)" : "var(--q-line-2)"}`, borderStyle: p.kind === "forming" ? "dashed" : "solid" }}
              onClick={() => { opts.onFocus?.(p.key); onDraw?.(p.key); }}>
              <span className={p.dir === "bull" ? "text-emerald-300" : "text-rose-300"}>{p.dir === "bull" ? "▲" : "▼"}</span> {p.label}{p.role ? ` · ${ROLE_VI[p.role] ?? p.role}` : ""}
```

**THAY BẰNG**

```ts
              style={{ borderWidth: 1, borderColor: p.key === main.key ? "var(--q-accent, #4f8ef7)" : "var(--q-line-2)", borderStyle: p.kind === "forming" ? "dashed" : "solid" }}
              disabled={!onDraw} onClick={() => onDraw?.(p.key)}>
              <span className={p.dir === "bull" ? "text-emerald-300" : "text-rose-300"}>{p.dir === "bull" ? "▲" : "▼"}</span> {p.label}
              {p.role === "continuation" ? <b className="ml-1 text-cyan-300">tiếp diễn</b> : p.role ? ` · ${ROLE_VI[p.role] ?? p.role}` : ""}
```

**TÌM**

```ts
      <p className="text-slate-500">Nét đứt = đang hình thành, nét liền = đã xác nhận. Kịch bản là quy tắc của Pring, không phải dự báo. Mô tả, chưa kiểm định.</p>
```

**THAY BẰNG**

```ts
      <p className="text-slate-500">Mô hình chi tiết dùng nét đứt khi đang hình thành, nét liền khi đã xác nhận. Biên tuần trên khung ngày luôn mờ và liền. Kịch bản là quy tắc của Pring, không phải dự báo. Mô tả, chưa kiểm định.</p>
```

**TÌM**

```ts
  const draw = v2 && onShow && tfOk ? (key: string) => { v2.onFocus?.(key); onShow(true); } : undefined;
```

**THAY BẰNG**

```ts
  const structure = v2?.timeframe === "D" ? selectStructurePattern(doc.weekly?.geometry?.patterns ?? []) : null;
  const mode = v2?.view?.mode ?? (shown ? "pattern" : "off");
  const changeView = v2?.onViewChange ?? (v2 && onShow ? (next: InsightView) => {
    v2.onFocus?.(next.mode === "pattern" ? next.key : null);
    onShow(next.mode !== "off");
  } : undefined);
  const draw = changeView && tfOk ? (key: string) => changeView({ mode: "pattern", key }) : undefined;
```

**TÌM**

```ts
        {onShow && (
```

**THAY BẰNG**

```ts
        {!v2 && onShow && (
```

**TÌM**

```ts
      {v2 && !tfOk && <p className="text-[11px] text-amber-300" data-testid="pring-tf-note">Khung đang xem không vẽ được mô hình Pring — chọn khung ngày (D) hoặc tuần (W).</p>}
      {v2 && <MainPatternCard geo={tfOk ? geo : doc.geometry} opts={v2} unit={v2.timeframe === "W" ? "khung tuần" : "khung ngày"} onDraw={draw} />}
```

**THAY BẰNG**

```ts
      {v2 && changeView && (
        <fieldset className="flex flex-wrap gap-1" aria-label="Pring trên chart" disabled={!tfOk} data-testid="pring-insight-show"
          title={tfOk ? undefined : "Chỉ vẽ được ở khung ngày (D) và tuần (W)"}>
          <button type="button" disabled={!tfOk} className="ws-btn" data-testid="pring-view-pattern" aria-pressed={mode === "pattern"}
            onClick={() => changeView({ mode: "pattern", key: null })}>Mô hình</button>
          <button type="button" disabled={!tfOk} className="ws-btn" data-testid="pring-view-chain" aria-pressed={mode === "chain"}
            onClick={() => changeView({ mode: "chain" })}>Chuỗi sự kiện</button>
          <button type="button" disabled={!tfOk} className="ws-btn" data-testid="pring-view-off" aria-pressed={mode === "off"}
            onClick={() => changeView({ mode: "off" })}>Tắt</button>
        </fieldset>
      )}
      {v2?.timeframe === "W" && mode === "chain" && <p className="text-[11px] text-amber-300" data-testid="pring-chain-daily">Chuỗi sự kiện chỉ có ở khung ngày.</p>}
      {v2 && !tfOk && <p className="text-[11px] text-amber-300" data-testid="pring-tf-note">Khung đang xem không vẽ được mô hình Pring — chọn khung ngày (D) hoặc tuần (W).</p>}
      {v2 && <MainPatternCard geo={tfOk ? geo : doc.geometry} opts={v2} unit={v2.timeframe === "W" ? "khung tuần" : "khung ngày"} onDraw={draw} structure={structure} />}
```

**TÌM**

```ts
export default function PringInsightBlock({ ticker, shown: shownProp, onShownChange, onMarkers, onJump, timeframe, focusKey = null, onFocus, sceneInfo = null }: {
```

**THAY BẰNG**

```ts
export default function PringInsightBlock({ ticker, shown: shownProp, onShownChange, onMarkers, onJump, timeframe, focusKey = null, onFocus, sceneInfo = null, view, onViewChange }: {
```

**TÌM**

```ts
  timeframe?: string; focusKey?: string | null; onFocus?: (key: string | null) => void; sceneInfo?: InsightV2Opts["sceneInfo"];
```

**THAY BẰNG**

```ts
  timeframe?: string; focusKey?: string | null; onFocus?: (key: string | null) => void; sceneInfo?: InsightV2Opts["sceneInfo"];
  view?: InsightView; onViewChange?: (view: InsightView) => void;
```

**TÌM**

```ts
  const v2: InsightV2Opts | undefined = on && features.pringInsightV2 === true && timeframe ? { timeframe, focusKey, onFocus, sceneInfo } : undefined;
  const { data, error, isLoading } = usePringInsight(ticker, on);
  const controlled = shownProp !== undefined;
  const [shownLocal, setShownLocal] = useState(false);
  const shown = controlled ? shownProp : shownLocal;
  const setShown = controlled ? (v: boolean) => onShownChange?.(v) : setShownLocal;
  useEffect(() => { if (!controlled) setShownLocal(false); }, [ticker, controlled]);
```

**THAY BẰNG**

```ts
  const { data, error, isLoading } = usePringInsight(ticker, on);
  const enabledV2 = on && features.pringInsightV2 === true && !!timeframe;
  const controlled = shownProp !== undefined || (enabledV2 && view !== undefined);
  const [shownLocal, setShownLocal] = useState(false);
  const [localView, setLocalView] = useState<InsightView>({ mode: "off" });

  // TVChartPanel truyền view chung. localView giữ tương thích với nơi dùng khối độc lập.
  const current = view ?? localView;
  const shown = enabledV2 && view ? view.mode !== "off" : shownProp ?? shownLocal;
  const setShown = controlled ? (v: boolean) => onShownChange?.(v) : setShownLocal;
  useEffect(() => { if (!controlled) setShownLocal(false); }, [ticker, controlled]);

  useEffect(() => {
    if (enabledV2 && !view) setLocalView({ mode: "off" });
  }, [ticker, enabledV2, view]);
  useEffect(() => {
    if (enabledV2 && !view) setLocalView((v) => v.mode === "pattern" ? { mode: "pattern", key: null } : v);
  }, [timeframe, enabledV2, view]);

  const v2: InsightV2Opts | undefined = enabledV2 && timeframe ? {
    timeframe, sceneInfo, view: current,
    focusKey: !view && focusKey != null ? focusKey : current.mode === "pattern" ? current.key : null,
    onViewChange: onViewChange ?? (onMarkers ? (next) => {
      setLocalView(next);
      onFocus?.(next.mode === "pattern" ? next.key : null);
      setShown(next.mode !== "off");
    } : undefined),
  } : undefined;
```

Giữ nguyên hai effect `onMarkers` bên dưới và câu lệnh `return <PringInsightView ... />` hiện có.

Trong luồng thực tế của `TVChartPanel`, `onViewChange` nhận đúng một đối tượng `InsightView` mỗi lần bấm. `onFocus` và `onShownChange` được giữ để tương thích với cách dùng cũ của khối độc lập.

### TỆP MỚI: src/lib/ta-command-center/chart/pringInsightFocus.test.ts

```ts
import { describe, expect, it } from "vitest";
import { insightPatternScene, selectInsightPattern, selectStructurePattern, structureSceneItems } from "./pringInsightFocus";
import type { PringInsightShape } from "./pringScene";
import { GQ_COLORS, rgba } from "./scene";

const bars = ["2026-09-04", "2026-09-07", "2026-09-11", "2026-09-14"].map((date) =>
  ({ date, open: 10, high: 15, low: 9, close: 12, volume: 1 }));

const form: PringInsightShape = {
  key: "F", kind: "forming", role: "continuation", type: "FLAG", label: "Cờ tăng", dir: "bull", stateLabel: "Đang hình thành",
  startDate: "2026-09-04", endDate: "2026-09-11",
  points: [{ name: "A", date: "2026-09-04", price: 14 }, { name: "B", date: "2026-09-11", price: 11 }],
  lines: [
    { name: "Biên trên", d0: "2026-09-04", d1: "2026-09-11", p0: 14, p1: 13 },
    { name: "Biên dưới", d0: "2026-09-05", d1: "2026-09-11", p0: 10, p1: 11 },
  ],
  breakout: null, failLevel: null, targets: [16], levelNow: 13, distancePct: -3, invalidation: 11, apexBarsAhead: null,
  scenario: { trigger: 13, target: 16, invalidation: 11 },
};

const rev: PringInsightShape = { ...form, key: "R", role: "reversal", distancePct: 0.1 };

const conf: PringInsightShape = {
  ...form, key: "C", kind: "confirmed", scenario: null, confirmDate: "2026-09-11",
  breakout: { date: "2026-09-11", price: 14 }, failLevel: 10,
};

const recent: PringInsightShape = { ...conf, key: "N", role: "reversal", confirmDate: "2026-09-14" };

describe("selectInsightPattern", () => {
  it("ưu tiên tiếp diễn có kịch bản, sau đó tiếp diễn đã xác nhận, rồi forming khác và confirmed khác", () => {
    const noScenario = { ...form, key: "S", scenario: null, distancePct: 0 };
    const list = [recent, rev, noScenario, conf, form];

    expect(selectInsightPattern(list)).toBe(form);
    expect(selectInsightPattern(list.slice(0, 4))).toBe(conf);
    expect(selectInsightPattern([recent, rev, noScenario])).toBe(noScenario);
    expect(selectInsightPattern([recent, rev])).toBe(rev);
    expect(selectInsightPattern([recent])).toBe(recent);
    expect(list.map((p) => p.key)).toEqual(["N", "R", "S", "C", "F"]);
  });

  it("so trị tuyệt đối trong nhóm, xếp khoảng cách thiếu sau cùng và ưu tiên ngày xác nhận mới", () => {
    const near = { ...form, key: "B", distancePct: 1 };
    const missing = { ...form, key: "M", distancePct: null };
    expect(selectInsightPattern([missing, form, near])).toBe(near);

    const older = { ...conf, key: "O", confirmDate: "2026-09-10" };
    expect(selectInsightPattern([older, conf])).toBe(conf);
    expect(selectInsightPattern([{ ...older, role: null }, recent])).toBe(recent);
  });

  it("chọn đúng khoá, khoá lạ về mặc định, danh sách rỗng trả null", () => {
    expect(selectInsightPattern([rev, form], "R")).toBe(rev);
    expect(selectInsightPattern([rev, form], "?")).toBe(form);
    expect(selectInsightPattern([], "R")).toBeNull();
  });
});

describe("cấu trúc tuần", () => {
  it("lấy xác nhận mới nhất, nếu không có thì lấy forming gần nhất bất kể vai trò", () => {
    expect(selectStructurePattern([form, conf, recent, rev])).toBe(recent);
    expect(selectStructurePattern([form, rev])).toBe(rev);
    expect(selectStructurePattern([])).toBeNull();
  });

  it("chỉ có hai biên mờ liền 1px và một nhãn, giữ thứ Sáu và kẹp ngày thiếu", () => {
    const pole = { ...form.lines[0], name: "Cột cờ" };
    const items = structureSceneItems(bars, { ...form, lines: [pole, ...form.lines] });

    expect(items.map((x) => x.kind)).toEqual(["segment", "segment", "text"]);
    expect(items.some((x) => x.kind === "hline" || "nodeLabels" in x)).toBe(false);

    for (const edge of items.slice(0, 2)) {
      expect(edge).toMatchObject({ width: 1, color: rgba(GQ_COLORS.bull, 0.3) });
      expect(edge).not.toHaveProperty("dash");
    }

    expect(items[0]).toMatchObject({ a: { t: "2026-09-04" }, b: { t: "2026-09-11" } });
    expect(items[1]).toMatchObject({ a: { t: "2026-09-07" } });
    expect(items[2]).toMatchObject({ label: { text: "Tuần: Cờ tăng (tiếp diễn)" } });
    expect(structureSceneItems(bars, conf).map((x) => x.kind)).toEqual(["segment", "segment", "text"]);
  });

  it("cắt đúng độ dốc, không để lại nhãn khi không có biên", () => {
    const cut = {
      ...form, startDate: "2026-08-28",
      lines: [{ ...form.lines[0], d0: "2026-08-28", p0: 15 }],
    };

    expect(structureSceneItems(bars, cut)[0]).toMatchObject({ a: { t: "2026-09-04", price: 14 } });
    expect(structureSceneItems([], form)).toEqual([]);
    expect(structureSceneItems(bars, { ...form, lines: [] })).toEqual([]);
    expect(structureSceneItems(bars.slice(-1), form)).toEqual([]);
  });
});

describe("insightPatternScene", () => {
  it("D chỉ có một chi tiết, nền tuần nằm trước và không cộng vào bộ đếm", () => {
    const r = insightPatternScene(bars, "D", [form, conf], [recent, form], "C")!;

    expect(r).toMatchObject({ drawn: 1, clipped: 0, dropped: 0 });
    expect(r.items.slice(0, 3)).toEqual(structureSceneItems(bars, recent));
    expect(r.items.filter((x) => x.kind === "poly")).toHaveLength(1);
    expect(r.items.filter((x) => x.kind === "vline")).toHaveLength(1);

    const past = { ...form, key: "old", startDate: "2025-01-01", endDate: "2025-02-01" };
    expect(insightPatternScene(bars, "D", [form, past], [], "old"))
      .toMatchObject({ drawn: 0, dropped: 1, items: [] });

    expect(insightPatternScene(bars, "D", [], [conf], null))
      .toMatchObject({ drawn: 0, items: structureSceneItems(bars, conf) });
  });

  it("W chọn theo ưu tiên chi tiết, đổi về thứ Hai đúng một lần, không có nền", () => {
    const mondays = [{ ...bars[0], date: "2026-08-31" }, bars[1], bars[3]];
    const r = insightPatternScene(mondays, "W", [conf], [recent, form], null)!;

    expect(r.drawn).toBe(1);
    expect(r.items[0]).toMatchObject({
      kind: "segment",
      a: { t: "2026-08-31" },
      b: { t: "2026-09-07" },
      dash: [5, 4],
    });
    expect(r.items.some((x) => x.kind === "text" || x.kind === "vline")).toBe(false);
    expect(insightPatternScene(bars, "W", [form], [], null)).toBeNull();
    expect(insightPatternScene(bars, "15", [form], [conf], null)).toBeNull();
  });
});
```

### SỬA: src/components/MainTabs/TaVnIndex/smartnote/PringInsightV2.test.tsx

Giữ toàn bộ fixture, mock và các test hiện có. Các khối dưới đây bổ sung đầy đủ test mới vào tệp.

**TÌM**

```ts
import { act } from "react";
```

**THAY BẰNG**

```ts
import { act, useState } from "react";
import type { InsightView } from "../../../../lib/ta-command-center/chart/pringInsightFocus";
```

**TÌM**

```ts
    expect(onFocus).toHaveBeenLastCalledWith("C1");
  });
```

**THAY BẰNG**

```ts
    expect(onFocus).toHaveBeenLastCalledWith("C1");
    expect(onFocus.mock.calls).toEqual([["F1"], ["C1"]]);
  });

  it("hai bản khối dùng chung chế độ, một lần bấm chip chỉ phát một thay đổi", async () => {
    h.v2 = true;
    const changed = vi.fn(), onFocus = vi.fn(), onMarkers = vi.fn();

    function Pair() {
      const [view, setView] = useState<InsightView>({ mode: "off" });
      return <>{[1, 2].map((id) => (
        <PringInsightBlock key={id} ticker="DIG" timeframe="D" view={view} onFocus={onFocus}
          onViewChange={(next) => { changed(next); setView(next); }} onMarkers={onMarkers} />
      ))}</>;
    }

    const el = await render(<Pair />);
    const click = async (id: string) => {
      await act(async () => { (q(el, id) as HTMLButtonElement).click(); });
    };
    const pressed = (mode: string) =>
      expect(el.querySelectorAll(`[data-testid="pring-view-${mode}"][aria-pressed="true"]`)).toHaveLength(2);

    pressed("off");
    expect(q(el, "pring-structure")?.textContent)
      .toBe("Cấu trúc khung tuần: Cờ đuôi nheo · tiếp diễn · đã xác nhận ngày 2026-11-13");
    expect(q(el, "pring-main-list")?.querySelector("b")?.textContent).toBe("tiếp diễn");

    await click("pring-view-pattern");
    pressed("pattern");
    expect(onMarkers).toHaveBeenLastCalledWith(DOC);

    await click("pring-view-chain");
    pressed("chain");

    const chip = q(el, "pring-main-list")!.querySelectorAll("button")[1];
    await act(async () => { chip.click(); });

    pressed("pattern");
    expect(onFocus).not.toHaveBeenCalled();
    expect(q(el, "pring-main-summary")?.textContent).toContain("đạt mục tiêu 1×");

    await click("pring-view-pattern");
    expect(q(el, "pring-main-summary")?.textContent).toContain("Nếu đóng cửa");

    await click("pring-view-off");
    pressed("off");
    expect(onMarkers).toHaveBeenLastCalledWith(null);

    expect(changed.mock.calls).toEqual([
      [{ mode: "pattern", key: null }],
      [{ mode: "chain" }],
      [{ mode: "pattern", key: "C1" }],
      [{ mode: "pattern", key: null }],
      [{ mode: "off" }],
    ]);
  });

  it("W không có nền tuần và báo chuỗi chỉ có ở khung ngày", async () => {
    h.v2 = true;
    const el = await render(
      <PringInsightBlock ticker="DIG" timeframe="W" view={{ mode: "chain" }} onViewChange={() => {}} />
    );

    expect(q(el, "pring-structure")).toBeNull();
    expect(q(el, "pring-view-chain")?.getAttribute("aria-pressed")).toBe("true");
    expect(q(el, "pring-chain-daily")?.textContent).toBe("Chuỗi sự kiện chỉ có ở khung ngày.");
  });
```

**TÌM**

```ts
    expect(q(el, "pring-main-draw")).toBeNull();
```

**THAY BẰNG**

```ts
    expect(q(el, "pring-main-draw")).toBeNull();
    for (const name of ["pattern", "chain", "off"]) {
      expect((q(el, `pring-view-${name}`) as HTMLButtonElement).disabled).toBe(true);
    }
    expect(q(el, "pring-structure")).toBeNull();
```

Không bỏ hoặc nới lỏng assertion cũ nào. `pring-insight-show` ở nhánh v2 được chuyển sang `fieldset` có thuộc tính `disabled` và `title`, nên hai assertion cũ kiểm tra khóa nút ở khung phút vẫn đạt. Nhánh PI-1 tiếp tục đặt `pring-insight-show` trên chính `button`.

### TỆP MỚI: src/components/MainTabs/TaVnIndex/smartnote/PringInsightSource.test.ts

```ts
import { describe, expect, it } from "vitest";
import tvSrc from "../TVChartPanel.tsx?raw";

describe("TVChartPanel — Pring Insight", () => {
  it("v2 chỉ cấp tài liệu cho chuỗi D, PI-1 vẫn dùng tài liệu cũ", () => {
    expect(tvSrc).toMatch(/const pringMarkDoc = pringInsightV2 === true\s*\? \(insightView\.mode === "chain" \? activeInsightDoc : null\)\s*: pi1MarkDoc;/);
    expect(tvSrc.match(/\bpringChainMarkers\s*\(/g)).toHaveLength(1);
    expect(tvSrc).toContain('if (pringMarkDoc && timeframe === "D") markers.push(...pringChainMarkers(pringMarkDoc,');
    expect(tvSrc).toContain("onMarkers={pringInsightV2 === true ? setInsightDoc : setPringMarkDoc}");
    expect(tvSrc).toContain("const [pi1MarkDoc, setPringMarkDoc]");
    expect(tvSrc).toContain("structureMode, pringMarkDoc]");
  });

  it("đổi mã tắt, đổi khung chỉ bỏ khoá đang chọn", () => {
    expect(tvSrc).toMatch(/setInsightDoc\(null\);\s*setInsightView\(\{ mode: "off" \}\);\s*\}, \[ticker, pringInsightV2\]\);/);
    expect(tvSrc).toContain('setInsightView((v) => v.mode === "pattern" ? { mode: "pattern", key: null } : v)');
    expect(tvSrc).toContain("}, [timeframe, pringInsightV2]);");
  });

  it("chỉ vẽ trong pattern, tạm ẩn đúng nguồn và giữ cảnh báo", () => {
    expect(tvSrc).toContain('if (pringInsightV2 !== true || insightView.mode !== "pattern" || !activeInsightDoc) return null;');
    expect(tvSrc).toContain('const drawingInsight = pringInsightScene?.items.some((item) => item.kind !== "text") === true;');
    expect(tvSrc).toContain('const hideScanner = drawingInsight && noteDrawn?.source === "patterns";');
    expect(tvSrc).toContain("const visiblePring = drawingInsight ? null : pringScene;");
    expect(tvSrc).toContain("const visibleNoteItems = hideScanner ? null : noteItems;");
    expect(tvSrc).toContain("pring: visiblePring,");
    expect(tvSrc).toContain("noteOverlay: visibleNoteItems, alertOverlay,");
    expect(tvSrc).toContain('if (pringInsightV2 === true && m?.source === "patterns") setInsightView({ mode: "off" });');
    expect(tvSrc).toContain("drawnId={hideScanner ? null : noteDrawn?.id ?? null}");
  });
});
```

## Danh sách kiểm

### 1. Phạm vi thay đổi

| Tệp | Thao tác |
|---|---|
| `src/lib/ta-command-center/chart/pringInsightFocus.ts` | Tạo mới |
| `src/lib/ta-command-center/chart/pringInsightFocus.test.ts` | Tạo mới |
| `src/components/MainTabs/TaVnIndex/TVChartPanel.tsx` | Sửa |
| `src/components/MainTabs/TaVnIndex/smartnote/PringInsightBlock.tsx` | Sửa |
| `src/components/MainTabs/TaVnIndex/smartnote/PringInsightV2.test.tsx` | Bổ sung test |
| `src/components/MainTabs/TaVnIndex/smartnote/PringInsightSource.test.ts` | Tạo mới |

- [ ] Giữ CRLF khi áp mã.
- [ ] Không sửa `pringScene.ts`, `scene.ts`, `buildScene.ts`, `OverlayPrimitive.ts`, `patternFullScene.ts`.
- [ ] Không sửa `usePringInsight.ts`, engine Pring, backend hoặc công thức bộ lọc.
- [ ] Không sửa `PringInsightBlock.test.tsx`, `pringInsightScene.test.ts`, `FlowCenter.test.tsx`.
- [ ] Không sửa các dòng hàng rào Dòng tiền trong `TVChartPanel.tsx`.
- [ ] Không ghi thay đổi vào `layerState` hoặc lớp đã lưu.

### 2. Lệnh kiểm tra

Từ gốc repo, chạy lần lượt.

```powershell
Set-Location global-quanta

npx tsc --noEmit

npx vitest run src/lib/ta-command-center/chart/pringInsightFocus.test.ts

npx vitest run src/lib/ta-command-center/chart/pringInsightScene.test.ts

npx vitest run src/components/MainTabs/TaVnIndex/smartnote/PringInsightBlock.test.tsx

npx vitest run src/components/MainTabs/TaVnIndex/smartnote/PringInsightV2.test.tsx

npx vitest run src/components/MainTabs/TaVnIndex/smartnote/PringInsightSource.test.ts

npx vitest run src/components/MainTabs/TaVnIndex/flowCenter/FlowCenter.test.tsx

git diff --check
```

Chạy thêm nhóm hồi quy liên quan.

```powershell
npx vitest run src/lib/ta-command-center/chart src/components/MainTabs/TaVnIndex/smartnote
```

### 3. Kết quả test bắt buộc

| Tệp test | Số ca dự kiến | Điều kiện đạt |
|---|---:|---|
| `pringInsightFocus.test.ts` | 8 | Đủ thứ tự ưu tiên, kẹp ngày, một chi tiết, nền tuần, khung không hỗ trợ |
| `pringInsightScene.test.ts` | 7 | Giữ toàn bộ hành vi dựng hình T-060, kể cả `drawn === 2` khi gọi hàm cũ với hai hình |
| `PringInsightBlock.test.tsx` | 8 | PI-1 giữ nguyên, kể cả bật/tắt, unmount và marker |
| `PringInsightV2.test.tsx` | 12 | Giữ 10 ca cũ, thêm 2 ca mới, kiểm chip và chế độ |
| `PringInsightSource.test.ts` | 3 | Hàng rào nguồn marker, đổi mã/khung, ẩn nguồn trùng |
| `FlowCenter.test.tsx` | Toàn bộ | Các assertion `tvSrc` giữ nguyên |

Đã kiểm tra trên checkout `4e54285d` bằng bản ghép trong bộ nhớ, không ghi tệp repo.

- Các khối TÌM đã được đối chiếu với mã hiện tại và kiểm tra tính duy nhất.
- TypeScript Compiler API không báo lỗi cú pháp hoặc ngữ nghĩa trong sáu tệp đề xuất.
- 38/38 ca thuộc năm tệp test Pring ở bảng trên đạt khi chạy bằng bộ kiểm tra trong bộ nhớ sử dụng TypeScript, React, happy-dom và bộ assertion của Vitest.
- Chưa chạy Vitest CLI nguyên bản, `FlowCenter.test.tsx`, `npx tsc --noEmit` toàn dự án hoặc kiểm ảnh trình duyệt. Các bước này cần thực hiện sau khi Claude áp mã.

### 4. Nghiệm thu thủ công trên VIC

Dùng dữ liệu VIC đã ghi nhận trong `docs/pring/t061/KIEM_LAI.md` nếu Gateway vẫn trả cùng bộ hình.

| Thao tác | Kết quả cần thấy |
|---|---|
| Tắt cờ v2, bật PI-1 | Nút Hiện/Tắt cũ, marker chuỗi ngày như main |
| Bật v2, mở Smart Note | Ba nút chế độ, mặc định Tắt |
| Bấm Mô hình trên D | Một mô hình chi tiết, tối đa một cấu trúc tuần mờ, không có marker chuỗi Insight |
| Bấm chip Nêm tăng | Thay chi tiết hiện tại bằng Nêm tăng, thẻ và mức giá đổi cùng lúc |
| Bấm Mô hình lần nữa | Trở về mô hình mặc định theo thứ tự ưu tiên |
| Bấm Chuỗi sự kiện trên D | Mốc chuỗi hiện, hình chi tiết và nền tuần biến mất |
| Chuyển sang W khi đang xem chuỗi | Không có marker Insight, hiện thông báo chuỗi chỉ có ở khung ngày |
| Bấm Mô hình trên W | Một mô hình tuần chi tiết, không có nền tuần thứ hai |
| Chuyển W về D | Giữ chế độ Mô hình, chọn lại mặc định ngày |
| Chuyển sang 15 phút | Không vẽ Insight, khóa nhóm nút và chip |
| Đổi mã | Insight chuyển Tắt |
| Đóng sheet Thêm | Chế độ và hình đang vẽ vẫn giữ |
| Mở inspector hoặc bố cục cổ điển | Trạng thái khớp với sheet Thêm |
| Bật P5 rồi bật Mô hình | P5 tạm ẩn nếu Insight có hình vẽ được |
| Vẽ Scanner rồi bật Mô hình | Scanner tạm ẩn, nút Scanner cho phép bấm Vẽ lại |
| Bấm Vẽ của Scanner | Insight chuyển Tắt, Scanner hiện lại |
| Tắt Insight sau khi tạm ẩn | P5 và Smart Note được khôi phục theo trạng thái trước đó |
| Bật SEPA, CAMSLIM hoặc Base Breakout | Các nguồn này không bị cơ chế ẩn Scanner tác động |
| Có cảnh báo và hình vẽ tay | Cảnh báo và hình vẽ tay vẫn còn |
| Mô hình nằm ngoài vùng nến | Báo `dropped` cho đúng mô hình đang chọn, không tự thay bằng mô hình khác |

## Điều chưa chắc

1. **Trường hợp D không có mô hình nhưng W có cấu trúc.** Bản đề xuất vẫn vẽ nền tuần và hiển thị dòng cấu trúc. Bộ đếm chi tiết là `drawn: 0`. Khi nền tuần có biên vẽ được, P5 và Scanner cũng tạm ẩn. Đây là quyết định triển khai theo yêu cầu C và E.

2. **Vai trò hoặc ngày xác nhận bị thiếu.** DTO hiện cho phép `role: null` và `confirmDate` không có. Hàm chọn dùng `breakout.date`, sau đó `endDate` để so độ mới khi thiếu `confirmDate`. Thẻ không tự nhận ngày phá vỡ là ngày xác nhận. Nhãn nền bỏ phần vai trò nếu Gateway không cung cấp vai trò đã biết.

3. **Cột cờ.** Đã xác minh `backend/src/market/strategies/pring/patterns.js` dùng tên `"Cột cờ"`. Hàm nền bỏ đường này và giữ các biên, viền cổ, đường miệng hoặc đường phá vỡ hữu hạn thuộc `shape.lines`. Nếu sau này Gateway đổi tên đường, cần kiểm lại bộ lọc này.

4. **Nhãn nền tuần.** Hàm sinh đúng một `SceneItem` loại `text` khi có biên. `placeLabels` hiện tại vẫn có quyền loại nhãn khi chồng lấn hoặc vượt ngân sách. PR 1 chưa bảo đảm nhãn luôn xuất hiện ở mọi mức zoom.

5. **Hiệu năng dựng nền.** `structureSceneItems` tái sử dụng `pringInsightSceneItems` để giữ chính xác phép `snap` và nội suy, sau đó chỉ lấy `segment`. Cách này tạo một số item trung gian rồi loại bỏ. Với tối đa một cấu trúc tuần, phạm vi xử lý được giới hạn. Có thể tách hàm dựng biên dùng chung khi làm PR 2.

6. **Ngày kết cục tuần.** Giữ nguyên giới hạn đã xác nhận ở T-061. `toChartWeekly` chưa chuyển `outcome.date` và `confirmDate` sang khóa thứ Hai. Việc sửa thuộc PR 2.

7. **Nguồn Scanner đã phân biệt được.** `TVChartPanel.tsx` kiểm tra `noteDrawn.source === "patterns"` tại phần dựng `noteItems` và `alertOverlay`. Bản đề xuất chỉ chặn `noteOverlay` của nguồn này và giữ nguyên `alertOverlay` theo yêu cầu.

8. **Kiểm chứng tích hợp.** Chưa có ảnh đối chiếu trực tiếp của VIC trên chart thật. Test nguồn chỉ xác nhận cách nối các nhánh trong `TVChartPanel.tsx`. Cần nghiệm thu chuyển chế độ, đổi mã, đổi khung và khôi phục lớp trên trình duyệt trước khi kết luận PR 1 đạt.
