// Wyckoff Pro · WP0 (04/12/2026): trang DUYỆT NHÃN CHUẨN Wyckoff (docs/wyckoff-pro/02 §2.2).
//   Mở bằng ?tab=phan-tich-ky-thuat&wyckoffGold=1 — không vào menu, không đổi chart / panel đang có.
//   Chart nến + khối lượng (lịch sử dài Gateway, khung Ngày / Tuần) + biên range, sự kiện, mốc pha của từng cấu trúc;
//   bảng sửa cấu trúc / pha / sự kiện (lưu trên máy này), kiểm bảng tiêu chí trực tiếp, xuất JSON để khoá bản duyệt.
//   Engine KHÔNG đọc bản sửa trên máy.
import { useEffect, useMemo, useRef, useState } from "react";
import { CandlestickSeries, HistogramSeries, LineSeries, createChart, createSeriesMarkers, type IChartApi, type ISeriesApi, type SeriesMarker, type Time, type LineData } from "lightweight-charts-v5";
import goldDraft from "../../../../lib/quant-core/wyckoffPro/gold/wp0.gold.json";
import { goldViolations, WY_EVENTS, WY_PHASES, type GoldFrame, type GoldStructure, type GoldSymbol, type WyEventType, type WyGoldSet, type WyKind, type WyPhase } from "../../../../lib/quant-core/wyckoffPro/eval/gold";
import { useElliottHistory } from "../../../../hooks/useElliottHistory";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";

const STORE_KEY = "gq.wyckoff.goldReview.v1";
const DRAFT = goldDraft as unknown as WyGoldSet;
const KINDS: { k: WyKind; vi: string }[] = [
  { k: "accumulation", vi: "Tích luỹ" }, { k: "re-accumulation", vi: "Tái tích luỹ" },
  { k: "distribution", vi: "Phân phối" }, { k: "re-distribution", vi: "Tái phân phối" }, { k: "undetermined", vi: "Chưa rõ" },
];
const OUTCOME_VI = { up: "phá lên", down: "phá xuống", failed: "thất bại", open: "còn mở" } as const;
const CONF_VI = { high: "cao", medium: "vừa", low: "thấp" } as const;
const SLOPE_VI = { flat: "ngang", up: "hướng lên", down: "hướng xuống" } as const;
const INPUT = "rounded px-1 py-0.5 text-[11px] text-slate-200 bg-[var(--q-surface-2)] border border-[var(--q-line-2)]";
const fmt = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
const isLong = (k: WyKind) => k === "accumulation" || k === "re-accumulation";
const LONG_C = "#34d399", SHORT_C = "#fb7185", NEUTRAL_C = "#94a3b8";
const colorOf = (s: GoldStructure) => (s.kind === "undetermined" ? NEUTRAL_C : isLong(s.kind) ? LONG_C : SHORT_C);

type Symbols = GoldSymbol[];
function loadSymbols(): Symbols {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (v?.base === DRAFT.version && Array.isArray(v.symbols) && v.symbols.length === DRAFT.symbols.length) return v.symbols as Symbols;
  } catch { /* bỏ qua */ }
  return structuredClone(DRAFT.symbols);
}

/** Nến gần nhất có ngày ≤ d (khung Tuần gắn ngày phiên cuối tuần). */
function barOn(bars: OhlcvBar[], d: string): OhlcvBar | null {
  let lo = 0, hi = bars.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].date <= d) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans >= 0 ? bars[ans] : null;
}

function GoldChart({ symbol, tf, frame, focus }: { symbol: string; tf: "D" | "W"; frame: GoldFrame; focus: GoldStructure | null }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const candles = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const vol = useRef<ISeriesApi<"Histogram"> | null>(null);
  /** Mỗi cấu trúc một cặp đường hỗ trợ / kháng cự riêng (đường liền không nối qua khoảng trống giữa hai cấu trúc). */
  const lines = useRef<ISeriesApi<"Line">[]>([]);
  const markers = useRef<ReturnType<typeof createSeriesMarkers<Time>> | null>(null);
  const { data, error, isLoading } = useElliottHistory(symbol, tf);
  const bars = useMemo(() => (data?.bars ?? []).filter((b) => b.date >= (tf === "W" ? "2012-06-01" : "2020-09-01")), [data, tf]);

  useEffect(() => {
    if (!box.current) return;
    const c = createChart(box.current, {
      height: 440, layout: { background: { color: "transparent" }, textColor: "#94a3b8", fontSize: 11 },
      grid: { vertLines: { color: "rgba(255,255,255,0.04)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.1)", scaleMargins: { top: 0.05, bottom: 0.25 } }, timeScale: { borderColor: "rgba(255,255,255,0.1)" },
      localization: { priceFormatter: fmt },
    });
    candles.current = c.addSeries(CandlestickSeries, { upColor: "#34d399", downColor: "#fb7185", borderVisible: false, wickUpColor: "#34d399", wickDownColor: "#fb7185" });
    vol.current = c.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, color: "rgba(148,163,184,0.35)" });
    c.priceScale("vol").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    markers.current = createSeriesMarkers(candles.current, []);
    chart.current = c;
    const ro = new ResizeObserver(() => c.applyOptions({ width: box.current?.clientWidth ?? 600 }));
    ro.observe(box.current);
    return () => { ro.disconnect(); c.remove(); chart.current = null; candles.current = null; vol.current = null; lines.current = []; markers.current = null; };
  }, []);

  useEffect(() => {
    if (!candles.current || !vol.current || !chart.current) return;
    candles.current.setData(bars.map((b) => ({ time: b.date as Time, open: b.open, high: b.high, low: b.low, close: b.close })));
    vol.current.setData(bars.map((b) => ({ time: b.date as Time, value: b.volume, color: b.close >= b.open ? "rgba(52,211,153,0.35)" : "rgba(251,113,133,0.35)" })));
    chart.current.timeScale().fitContent();
  }, [bars]);

  // Biên range (đường hỗ trợ / kháng cự theo từng cấu trúc) + dấu sự kiện + mốc pha.
  useEffect(() => {
    const c = chart.current;
    if (!c || !markers.current || !bars.length) return;
    const ss = [...frame.structures].sort((a, b) => a.start.localeCompare(b.start));
    // Range chỉ vẽ qua Phase A–D (Phase E là lúc giá đã rời range); giữa hai cấu trúc là khoảng trống, không nối nét.
    const rangeEnd = (s: GoldStructure) => s.phases.find((p) => p.phase === "E")?.from ?? s.end ?? "9999";
    for (const l of lines.current) c.removeSeries(l);
    lines.current = [];
    for (const s of ss) {
      const inRange = bars.filter((b) => b.date >= s.start && b.date < rangeEnd(s));
      if (inRange.length < 2) continue;
      for (const [v, color] of [[s.support, "#79a8ff"], [s.resistance, "#f8fafc"]] as const) {
        const l = c.addSeries(LineSeries, { color, lineWidth: 1, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false });
        l.setData(inRange.map((b): LineData<Time> => ({ time: b.date as Time, value: v })));
        lines.current.push(l);
      }
    }
    const m: SeriesMarker<Time>[] = [];
    for (const s of ss) {
      for (const p of s.phases) { const b = barOn(bars, p.from); if (b) m.push({ time: b.date as Time, position: "aboveBar", shape: "square", size: 0.4, color: colorOf(s), text: p.phase }); }
      for (const e of s.events) {
        const b = barOn(bars, e.date);
        if (!b) continue;
        const low = ["PS", "SC", "ST", "Spring", "Shakeout", "Test", "LPS", "BU", "Spring-fail", "SOW", "SOW-minor", "ICE-break"].includes(e.type) || (e.type === "AR" && !isLong(s.kind));
        m.push({ time: b.date as Time, position: low ? "belowBar" : "aboveBar", shape: "circle", size: 0.5, color: colorOf(s), text: e.type });
      }
    }
    markers.current.setMarkers(m.sort((a, b) => String(a.time).localeCompare(String(b.time))));
  }, [frame, bars]);

  useEffect(() => {
    if (!focus || !chart.current || !bars.length) return;
    const pad = tf === "W" ? 20 : 40;
    const i0 = Math.max(0, bars.findIndex((b) => b.date >= focus.start) - pad);
    const endI = focus.end ? bars.findIndex((b) => b.date >= focus.end!) : bars.length - 1;
    const i1 = Math.min(bars.length - 1, (endI < 0 ? bars.length - 1 : endI) + pad);
    chart.current.timeScale().setVisibleRange({ from: bars[i0].date as Time, to: bars[i1].date as Time });
  }, [focus, bars, tf]);

  return (
    <div>
      <div ref={box} data-testid="wyckoff-gold-chart" style={{ width: "100%", minHeight: 440 }} />
      {isLoading && <p className="text-[11px] text-slate-400">Đang tải lịch sử dài từ Gateway…</p>}
      {error && <p role="alert" className="text-[11px] text-rose-300">{error.message}</p>}
      {data && (
        <p className="text-[11px] text-slate-400" data-testid="wyckoff-gold-provenance">
          Nguồn: {data.sources.map((s) => `${s.source.startsWith("VNDIRECT") ? "VNDirect" : s.source} ${s.from} → ${s.to}`).join(" · ")}{data.stale && " · ⚠ đang dùng bản đã lưu (nguồn lỗi)"}
        </p>
      )}
    </div>
  );
}

function StructureEditor({ s, onChange, onDelete, onFocus, focused }: { s: GoldStructure; onChange: (fn: (x: GoldStructure) => void) => void; onDelete: () => void; onFocus: () => void; focused: boolean }) {
  return (
    <div className="rounded-md p-2 space-y-1" style={{ background: "var(--q-surface-2)", outline: focused ? `1px solid ${colorOf(s)}` : "none" }} data-testid="wyckoff-gold-structure">
      <div className="flex flex-wrap items-center gap-1 text-[11px]">
        <button type="button" className="font-semibold hover:underline" style={{ color: colorOf(s) }} onClick={onFocus} title="Xem trên chart">{s.id}</button>
        <select aria-label="Kiểu" className={INPUT} value={s.kind} onChange={(e) => onChange((x) => { x.kind = e.target.value as WyKind; })}>{KINDS.map((k) => <option key={k.k} value={k.k}>{k.vi}</option>)}</select>
        <select aria-label="Sơ đồ" className={INPUT} value={String(s.schematic)} onChange={(e) => onChange((x) => { x.schematic = e.target.value === "null" ? null : (Number(e.target.value) as 1 | 2); })}>
          <option value="1">sơ đồ #1</option><option value="2">sơ đồ #2</option><option value="null">sơ đồ ?</option>
        </select>
        <select aria-label="Độ dốc" className={INPUT} value={s.slope} onChange={(e) => onChange((x) => { x.slope = e.target.value as GoldStructure["slope"]; })}>{Object.entries(SLOPE_VI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input aria-label="Bắt đầu" className={`${INPUT} w-24`} value={s.start} onChange={(e) => onChange((x) => { x.start = e.target.value.trim(); if (x.phases[0]) x.phases[0].from = x.start; })} />→
        <input aria-label="Kết thúc" className={`${INPUT} w-24`} placeholder="còn chạy" value={s.end ?? ""} onChange={(e) => onChange((x) => { x.end = e.target.value.trim() || null; })} />
        HT <input aria-label="Hỗ trợ" className={`${INPUT} w-20`} type="number" value={s.support} onChange={(e) => onChange((x) => { x.support = Number(e.target.value); })} />
        KC <input aria-label="Kháng cự" className={`${INPUT} w-20`} type="number" value={s.resistance} onChange={(e) => onChange((x) => { x.resistance = Number(e.target.value); })} />
        <select aria-label="Kết cục" className={INPUT} value={s.outcome} onChange={(e) => onChange((x) => { x.outcome = e.target.value as GoldStructure["outcome"]; if (x.outcome === "open") x.end = null; })}>{Object.entries(OUTCOME_VI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select aria-label="Tin cậy" className={INPUT} value={s.confidence} onChange={(e) => onChange((x) => { x.confidence = e.target.value as GoldStructure["confidence"]; })}>{Object.entries(CONF_VI).map(([k, v]) => <option key={k} value={k}>tin cậy {v}</option>)}</select>
        <button type="button" className="ml-auto text-slate-500 hover:text-rose-300" onClick={onDelete} aria-label={`Xoá cấu trúc ${s.id}`}>Xoá</button>
      </div>
      <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-400">
        Pha:
        {s.phases.map((p, j) => (
          <span key={j} className="inline-flex items-center gap-0.5">
            <select aria-label="Pha" className={INPUT} value={p.phase} onChange={(e) => onChange((x) => { x.phases[j].phase = e.target.value as WyPhase; })}>{WY_PHASES.map((q) => <option key={q} value={q}>{q}</option>)}</select>
            <input aria-label={`Ngày bắt đầu pha ${p.phase}`} className={`${INPUT} w-24`} value={p.from} onChange={(e) => onChange((x) => { x.phases[j].from = e.target.value.trim(); })} />
            {j > 0 && <button type="button" className="text-slate-500 hover:text-rose-300" aria-label="Xoá pha" onClick={() => onChange((x) => { x.phases.splice(j, 1); })}>✕</button>}
          </span>
        ))}
        <button type="button" className="hover:text-slate-100" onClick={() => onChange((x) => { const last = x.phases[x.phases.length - 1]; const nx = WY_PHASES[Math.min(4, WY_PHASES.indexOf(last.phase) + 1)]; x.phases.push({ phase: nx, from: last.from }); })}>+ pha</button>
      </div>
      <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-400">
        Sự kiện:
        {s.events.map((e, j) => (
          <span key={j} className="inline-flex items-center gap-0.5">
            <select aria-label="Loại sự kiện" className={INPUT} value={e.type} onChange={(ev) => onChange((x) => { x.events[j].type = ev.target.value as WyEventType; })}>{WY_EVENTS.map((q) => <option key={q} value={q}>{q}</option>)}</select>
            <input aria-label={`Ngày ${e.type}`} className={`${INPUT} w-24`} value={e.date} onChange={(ev) => onChange((x) => { x.events[j].date = ev.target.value.trim(); })} />
            <button type="button" className="text-slate-500 hover:text-rose-300" aria-label={`Xoá ${e.type}`} onClick={() => onChange((x) => { x.events.splice(j, 1); })}>✕</button>
          </span>
        ))}
        <button type="button" className="hover:text-slate-100" onClick={() => onChange((x) => { x.events.push({ type: "ST", date: x.phases[x.phases.length - 1].from, price: x.support }); })}>+ sự kiện</button>
      </div>
      <input aria-label="Ghi chú" className={`${INPUT} w-full`} placeholder="ghi chú / lý do" value={s.note ?? ""} onChange={(e) => onChange((x) => { x.note = e.target.value || undefined; })} />
    </div>
  );
}

export default function WyckoffGoldReview() {
  const [symbols, setSymbols] = useState<Symbols>(loadSymbols);
  const [sym, setSym] = useState(DRAFT.symbols[0]?.symbol ?? "VNINDEX");
  const [tf, setTf] = useState<"D" | "W">("W");
  const [focusId, setFocusId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { data } = useElliottHistory(sym, tf);
  const si = symbols.findIndex((s) => s.symbol === sym);
  const frame = symbols[si]?.frames[tf];
  const violations = useMemo(() => (frame ? goldViolations(frame) : []), [frame]);
  const totalViolations = useMemo(() => symbols.reduce((a, s) => a + goldViolations(s.frames.D).length + goldViolations(s.frames.W).length, 0), [symbols]);
  const edited = JSON.stringify(symbols) !== JSON.stringify(DRAFT.symbols);
  const focus = frame?.structures.find((s) => s.id === focusId) ?? null;

  useEffect(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify({ base: DRAFT.version, symbols })); } catch { /* đầy bộ nhớ */ } }, [symbols]);

  const update = (fn: (f: GoldFrame) => void) => setSymbols((all) => { const next = structuredClone(all); fn(next[si].frames[tf]); return next; });
  const json = () => JSON.stringify({ ...DRAFT, version: edited ? `${DRAFT.version}-review` : DRAFT.version, symbols }, null, 1);
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([json()], { type: "application/json" }));
    a.download = "wyckoff.gold.review.json"; a.click(); URL.revokeObjectURL(a.href);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(json()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); } };
  const addStructure = () => {
    const last = data?.bars[data.bars.length - 1];
    if (!last) return;
    update((f) => {
      const id = `${tf}-${last.date}-${f.structures.length + 1}`;
      f.structures.push({ id, kind: "accumulation", schematic: null, slope: "flat", start: last.date, end: null, support: last.low, resistance: last.high, phases: [{ phase: "A", from: last.date }], events: [], outcome: "open", confidence: "medium" });
    });
  };

  if (!frame) return null;
  return (
    <section className="q-card p-3 space-y-2 mb-3" aria-label="Duyệt nhãn chuẩn Wyckoff" data-testid="wyckoff-gold-review">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-slate-100">
          Duyệt nhãn chuẩn Wyckoff · giai đoạn {DRAFT.stage} <span className="text-[11px] font-normal text-slate-400">({DRAFT.status === "draft" ? "bản nháp chờ duyệt" : "đã duyệt"} · {DRAFT.version})</span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Mã" className={INPUT} value={sym} onChange={(e) => { setSym(e.target.value); setFocusId(null); }} data-testid="wyckoff-gold-symbol">
            {symbols.map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol} ({s.frames.D.structures.length} D · {s.frames.W.structures.length} W)</option>)}
          </select>
          <div className="q-subtabs" role="tablist" aria-label="Khung">
            {(["W", "D"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tf === k} className="q-subtab" onClick={() => { setTf(k); setFocusId(null); }} data-testid={`wyckoff-gold-tf-${k}`}>{k === "W" ? "Tuần (2013 → nay)" : "Ngày (2021 → nay)"}</button>
            ))}
          </div>
        </div>
      </header>
      <p className="text-[11px] text-slate-400 leading-relaxed">
        {DRAFT.status === "approved"
          ? <>Bộ nhãn <b className="text-slate-200">đã khoá</b> (mã băm {DRAFT.sha256?.slice(0, 8)}…, {DRAFT.approvedAt}): {DRAFT.approvedBy}. Sửa trên trang này chỉ để đề xuất bản sau, không đổi bộ nhãn đang dùng để chấm.</>
          : <>Bản nháp do quy tắc đơn giản dựng ({DRAFT.draftMethod.split(":")[0]}), <b className="text-slate-200">khác engine sẽ được chấm</b>; mọi cấu trúc để tin cậy "thấp" tới khi anh duyệt.</>}
        Biên range theo SC/BC và AR (không theo râu climax). Đường xanh dương = hỗ trợ, trắng = kháng cự (vẽ qua Phase A–D); chữ A–E = mốc pha; màu xanh lá = phía mua, đỏ = phía bán.
        Bản sửa chỉ lưu trên máy này; bấm <b className="text-slate-200">Tải JSON</b> hoặc <b className="text-slate-200">Sao chép JSON</b> rồi gửi lại để khoá bản duyệt (mã băm).
        Trong mẫu: {tf === "W" ? "tới hết 2021" : "tới hết 2023"} · ngoài mẫu: sau đó.
      </p>
      <GoldChart symbol={sym} tf={tf} frame={frame} focus={focus} />
      <div className={`rounded-md px-2 py-1 text-[11px] ${violations.length ? "text-rose-300" : "text-emerald-300"}`} style={{ background: "var(--q-surface-2)" }} data-testid="wyckoff-gold-rules">
        {violations.length ? <>Vi phạm tiêu chí ({violations.length}): {violations.join(" · ")}</> : `✓ ${sym} khung ${tf === "W" ? "Tuần" : "Ngày"} không vi phạm tiêu chí.`}
        {totalViolations > violations.length && <span className="text-amber-300"> · Toàn bộ: {totalViolations} vi phạm ở mã / khung khác.</span>}
      </div>
      <div className="space-y-1 overflow-y-auto" style={{ maxHeight: 420 }}>
        {[...frame.structures].sort((a, b) => a.start.localeCompare(b.start)).map((s) => (
          <StructureEditor key={s.id} s={s} focused={focusId === s.id} onFocus={() => setFocusId(s.id)}
            onChange={(fn) => update((f) => { const x = f.structures.find((y) => y.id === s.id); if (x) fn(x); })}
            onDelete={() => update((f) => { f.structures = f.structures.filter((y) => y.id !== s.id); })} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="ws-btn" onClick={addStructure} disabled={!data} data-testid="wyckoff-gold-add">+ Cấu trúc</button>
        <button type="button" className="ws-btn" onClick={download} data-testid="wyckoff-gold-download">Tải JSON</button>
        <button type="button" className="ws-btn" onClick={() => void copy()} data-testid="wyckoff-gold-copy">{copied ? "Đã sao chép" : "Sao chép JSON"}</button>
        <button type="button" className="ws-btn" disabled={!edited} onClick={() => setSymbols(structuredClone(DRAFT.symbols))} data-testid="wyckoff-gold-reset">Khôi phục bản nháp gốc</button>
        <span className="text-[11px] text-slate-400">{edited ? "Có chỉnh sửa chưa gửi." : "Chưa chỉnh sửa."}</span>
      </div>
    </section>
  );
}
