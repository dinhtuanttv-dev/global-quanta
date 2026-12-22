// T-190 R2 — Sơ đồ chu trình cổ phiếu kiểu "bộ định tuyến" (docs/hl-state-cycle/T-190-quyet-dinh.md, phương án A).
// Cùng dữ liệu và ý nghĩa với LifecycleGraph (14 trạng thái, một mã một trạng thái, chỉ lượt chuyển ĐÃ QUAN SÁT, MÔ TẢ), bố cục khác:
// thanh lọc → đĩa trung tâm (mã đang chọn) + Lộ trình / Bước kế → 4 thẻ giai đoạn (chỉ trạng thái có mã) → dải 20 phiên.
// Tối đa 7 đường vẽ cùng lúc (4 từ đĩa + ≤ 3 cung lượt chuyển phiên này). Màn hẹp / chưa đo được: không vẽ đường, có bản chữ. Chữ ≥ 11px.
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { transitionsFrom, type HistSessionLite, type WatchLogEntry } from "../../../lib/elite10/cockpit";
import { LC_META, LC_STAGE_VI, TR_TONE_VI, lifecycleEdges, type LcEdgeEnd, type LcStage, type Lifecycle, type TrTone } from "../../../lib/elite10/lifecycle";
import {
  RT_FILTERS, RT_STAGES, STAGE_BLURB, STAGE_STROKE, STAGE_TONE, buildCard, filterCounts, hubLines, stageOfEnd, stageTotals, todayArcs, toneTotals, type RtFilter,
} from "../../../lib/elite10/lifecycleRouter";
import { LC_TONE, TR_TONE_CLS, TransitionList } from "./CockpitLayers";

const dm = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");
const WIDE = 1024;
const EDGE_WINDOW = 20;
const TONE_BG: Record<TrTone, string> = { enter: "bg-emerald-400/70", good: "bg-emerald-300/60", hot: "bg-amber-300/70", cool: "bg-sky-300/70", neutral: "bg-slate-300/50", blocked: "bg-slate-500/60", bad: "bg-rose-300/70", exit: "bg-rose-400/70" };
const STROKE: Record<TrTone, string> = { enter: "#34d399", good: "#34d399", exit: "#fb7185", bad: "#fb7185", hot: "#fbbf24", cool: "#38bdf8", neutral: "#94a3b8", blocked: "#64748b" };
const PSEUDO_VI: Record<string, string> = { BASE: "Về nền / vùng mua (PZ)", ENDED: "Kết thúc đợt chờ nền", START: "Bắt đầu" };
const endVi = (e: LcEdgeEnd) => PSEUDO_VI[e] ?? LC_META[e as keyof typeof LC_META].vi;
/** Kim đĩa chỉ về thẻ giai đoạn (độ lệch so với hướng xuống, khớp thứ tự 4 thẻ trái → phải). */
const NEEDLE_DEG: Record<LcStage, number> = { SOURCE: 60, PREP: 20, HELD: -20, OUT: -60 };

interface Rect { x: number; y: number; w: number; h: number }

export default function LifecycleRouter({ lc, sessions, log, today, onOpenTicker }: {
  lc: Lifecycle; sessions: HistSessionLite[] | undefined; log: WatchLogEntry[] | undefined; today: Set<string>; onOpenTicker: (t: string) => void;
}) {
  const counts = useMemo(() => filterCounts(lc, today), [lc, today]);
  const [filter, setFilter] = useState<RtFilter>(() => (counts.TODAY > 0 ? "TODAY" : "ALL"));
  const [open, setOpen] = useState<string | null>(null);
  const [rowsOpen, setRowsOpen] = useState<Set<string>>(() => new Set());
  const wrap = useRef<HTMLDivElement>(null);
  const [geo, setGeo] = useState<{ w: number; h: number; disc: Rect; cards: Partial<Record<LcStage, Rect>> } | null>(null);

  const { edges, from, sessions: nSess } = useMemo(() => lifecycleEdges(sessions, log, lc.date, EDGE_WINDOW), [sessions, log, lc.date]);
  const sel = open ? lc.items.get(open) ?? null : null;
  const selStage: LcStage | null = sel ? LC_META[sel.node].stage : null;
  const selTr = useMemo(() => (open ? transitionsFrom(open, sessions, log, 6, lc.date) : []), [open, sessions, log, lc.date]);
  const totals = useMemo(() => stageTotals(lc), [lc]);
  const cards = useMemo(() => RT_STAGES.map((s) => buildCard(lc, s, filter, today)), [lc, filter, today]);
  const arcs = useMemo(() => todayArcs(edges, today), [edges, today]);
  const tones = useMemo(() => toneTotals(edges), [edges]);
  const toneSum = tones.reduce((a, x) => a + x.n, 0);
  const todayLines = useMemo(() => edges.filter((e) => e.tickers.some((t) => today.has(t))).slice(0, 6), [edges, today]);
  const lines = useMemo(() => hubLines(selStage), [selStage]);
  const sumTotal = RT_STAGES.reduce((a, s) => a + totals[s], 0) || 1;

  useLayoutEffect(() => {
    const el = wrap.current; if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      const q = (sel: string) => { const n = el.querySelector<HTMLElement>(sel); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height } as Rect; };
      const disc = q("[data-rt-disc]");
      const cs: Partial<Record<LcStage, Rect>> = {};
      for (const s of RT_STAGES) { const r = q(`[data-rt-card="${s}"]`); if (r) cs[s] = r; }
      const xs = new Set(Object.values(cs).map((r) => Math.round(r!.x)));
      // Chỉ vẽ khi đủ rộng, đĩa đã có chỗ và 4 thẻ nằm cạnh nhau trên một hàng.
      if (box.width < WIDE || !disc || xs.size < RT_STAGES.length) { setGeo((g) => (g === null ? g : null)); return; }
      setGeo({ w: box.width, h: box.height, disc, cards: cs });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el); el.querySelectorAll("[data-rt-card],[data-rt-disc]").forEach((n) => ro.observe(n));
    return () => ro.disconnect();
  }, [lc, filter, open, rowsOpen, edges]);

  const toggleRow = (node: string) => setRowsOpen((p) => { const n = new Set(p); if (n.has(node)) n.delete(node); else n.add(node); return n; });
  const rowIsOpen = (node: string) => filter !== "ALL" || rowsOpen.has(node) || sel?.node === node;
  const pick = (t: string) => setOpen((cur) => (cur === t ? null : t));

  // vòng cung quanh đĩa: tỷ lệ số mã 4 giai đoạn (đếm thật)
  const R = 92, C = 2 * Math.PI * R;
  let acc = 0;
  const ring = RT_STAGES.map((s) => { const len = (totals[s] / sumTotal) * C; const seg = { s, len, off: -acc }; acc += len; return seg; });

  return (
    <section className="rounded-lg border border-white/10 bg-q-surface p-3" data-hl-layer="cockpit" data-testid="router-map">
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-[12px] font-bold uppercase tracking-wide text-slate-100">Sơ đồ chu trình cổ phiếu</h4>
        <span className="text-[11px] text-slate-500">mỗi mã một trạng thái · lượt chuyển đã quan sát {nSess} phiên{from ? ` (từ ${dm(from)})` : ""} đến hết {dm(lc.date)} · MÔ TẢ</span>
      </div>
      {lc.frozen && <p className="mb-1.5 text-[11px] text-rose-300" data-testid="router-frozen">● Chốt dữ liệu phiên này: danh mục giữ nguyên, chưa dựng hàng chờ — {lc.frozenWhy.join(" · ")}</p>}

      <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="Lọc mã trong sơ đồ" data-testid="router-filters">
        {RT_FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} title={f.hint} onClick={() => setFilter(f.id)} data-testid={`router-filter-${f.id}`}
            className={`min-h-[28px] rounded-full border px-3 text-[11px] ${filter === f.id ? "border-q-accent/70 bg-q-accent/20 text-slate-50" : "border-white/15 text-slate-300 hover:text-slate-50"}`}>
            {f.vi} <b>{counts[f.id]}</b>
          </button>
        ))}
      </div>

      <div ref={wrap} className="relative">
        {geo && (
          <svg className="pointer-events-none absolute inset-0 z-0 overflow-visible" width={geo.w} height={geo.h} aria-hidden="true" data-testid="router-svg">
            <defs><filter id="rt-glow" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
            {lines.map((l) => {
              const c = geo.cards[l.stage]; if (!c) return null;
              const x0 = geo.disc.x + geo.disc.w / 2, y0 = geo.disc.y + geo.disc.h - 4, x1 = c.x + c.w / 2, y1 = c.y;
              const d = `M${x0} ${y0} C${x0} ${y0 + 46} ${x1} ${y1 - 46} ${x1} ${y1}`;
              return <path key={l.stage} data-rt-line="hub" data-bright={l.bright ? "1" : "0"} d={d} fill="none" stroke={STAGE_STROKE[l.stage]} strokeWidth={l.bright ? 3 : 1.5} strokeOpacity={l.bright ? 0.95 : 0.22} strokeLinecap="round" filter={l.bright ? "url(#rt-glow)" : undefined} />;
            })}
            {arcs.map((a) => {
              const ca = geo.cards[a.from], cb = geo.cards[a.to]; if (!ca || !cb) return null;
              const x0 = ca.x + ca.w / 2, x1 = cb.x + cb.w / 2, y = Math.min(ca.y, cb.y), lift = 26 + Math.abs(x1 - x0) * 0.05;
              return (
                <g key={a.key} data-rt-line="arc">
                  <path d={`M${x0} ${y} C${x0} ${y - lift} ${x1} ${y - lift} ${x1} ${y}`} fill="none" stroke={STROKE[a.tone]} strokeWidth={2.4} strokeOpacity={0.85} strokeLinecap="round" strokeDasharray="5 4" filter="url(#rt-glow)">
                    <title>{`${LC_STAGE_VI[a.from]} → ${LC_STAGE_VI[a.to]}: ${a.tickers.join(", ")}`}</title>
                  </path>
                  <text x={(x0 + x1) / 2} y={y - lift * 0.72 - 4} textAnchor="middle" fontSize="11" fill="#e2e8f0">{a.tickers.length} mã</text>
                </g>
              );
            })}
          </svg>
        )}

        <div className="relative z-[1] grid grid-cols-1 items-center gap-3 lg:grid-cols-[minmax(0,1fr)_240px_minmax(0,1fr)]">
          <div className="order-2 rounded-md border border-white/10 bg-q-surface/90 p-2 lg:order-1" data-testid="router-left">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">{sel ? "Lộ trình gần nhất" : "Chuyển trạng thái phiên này"}</p>
            {sel ? (
              <>
                <p className="mb-1 text-[11px] text-slate-300" data-testid="router-reason">{[sel.reason, ...sel.flags, sel.watchDays != null ? `theo dõi ${sel.watchDays} phiên` : null].filter(Boolean).join(" · ") || "—"}</p>
                <TransitionList tr={selTr} testId="router-detail-tr" />
              </>
            ) : todayLines.length ? (
              <ul className="space-y-0.5 text-[11px]" data-testid="router-today-lines">
                {todayLines.map((e) => <li key={e.key}><span className={TR_TONE_CLS[e.tone]}>{endVi(e.from)} → {endVi(e.to)}</span> <span className="text-slate-400">· {e.tickers.filter((t) => today.has(t)).slice(0, 5).join(", ")}</span></li>)}
              </ul>
            ) : <p className="text-[11px] text-slate-500" data-testid="router-today-none">Không có mã nào đổi trạng thái trong phiên đang xem.</p>}
          </div>

          <div className="order-1 mx-auto lg:order-2" data-rt-disc data-testid="router-disc" style={{ width: 240, height: 240 }}>
            <div className="relative h-full w-full">
              <svg viewBox="0 0 240 240" width="240" height="240" className="absolute inset-0" aria-hidden="true">
                <circle cx="120" cy="120" r={R} fill="rgba(15,23,42,.85)" stroke="rgba(148,163,184,.18)" strokeWidth="1" />
                {ring.map((g) => g.len > 0 && <circle key={g.s} cx="120" cy="120" r={R} fill="none" stroke={STAGE_STROKE[g.s]} strokeWidth="5" strokeDasharray={`${Math.max(0, g.len - 3)} ${C}`} strokeDashoffset={g.off} transform="rotate(-90 120 120)" strokeLinecap="round" opacity={selStage && selStage !== g.s ? 0.35 : 0.95} data-rt-ring={g.s} />)}
                {selStage && <g data-testid="router-needle" data-stage={selStage} transform={`rotate(${NEEDLE_DEG[selStage]} 120 120)`}><line x1="120" y1="120" x2="120" y2="206" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" /><circle cx="120" cy="120" r="5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" /></g>}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center px-12 text-center">
                {sel ? (
                  <>
                    <p className="text-[11px] text-slate-500">Đang chọn</p>
                    <p className="font-mono text-[22px] font-bold leading-6 text-slate-50" data-testid="router-disc-ticker">{sel.ticker}</p>
                    <p className={`mt-1 rounded border px-1.5 text-[11px] leading-4 ${LC_TONE[LC_META[sel.node].tone]}`}>{LC_META[sel.node].vi}</p>
                    {sel.rank != null && <p className="mt-0.5 text-[11px] text-slate-400">hạng #{sel.rank}</p>}
                  </>
                ) : (
                  <>
                    <p className="text-[24px] font-bold leading-7 text-slate-50" data-testid="router-disc-count">{counts.TODAY}</p>
                    <p className="text-[11px] leading-4 text-slate-300">mã đổi trạng thái phiên này</p>
                    <p className="mt-1 text-[11px] leading-4 text-slate-500">{lc.items.size} mã · bấm một mã để xem lộ trình</p>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="order-3 rounded-md border border-white/10 bg-q-surface/90 p-2" data-testid="router-right">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">{sel ? "Điều kiện bước kế" : "Cách đọc"}</p>
            {sel ? (
              <>
                <p className="text-[11px] text-slate-300" data-testid="router-next">{LC_META[sel.node].hint}</p>
                <button type="button" onClick={() => onOpenTicker(sel.ticker)} className="mt-1.5 min-h-[28px] rounded border border-white/15 px-2 text-[11px] text-slate-300 hover:text-q-text" data-testid="router-open-profile">Mở Hồ sơ 360° →</button>
              </>
            ) : <p className="text-[11px] text-slate-400">Chọn bộ lọc, mở một hàng trạng thái trong thẻ rồi bấm mã: đĩa chỉ về giai đoạn của mã, hai khung này hiện lộ trình đã quan sát và điều kiện để sang bước kế. Nét đứt phía trên các thẻ = lượt chuyển trong phiên đang xem.</p>}
          </div>
        </div>

        <div className="relative z-[1] mt-12 grid grid-cols-1 items-start gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="router-cards">
          {cards.map((card) => {
            const tone = LC_TONE[STAGE_TONE[card.stage]];
            const isSel = selStage === card.stage;
            return (
              <section key={card.stage} data-rt-card={card.stage} data-testid={`router-card-${card.stage}`} aria-label={`Giai đoạn ${LC_STAGE_VI[card.stage]}`}
                className={`rounded-xl border bg-q-surface/95 p-2.5 ${tone.split(" ")[0]} ${isSel ? "shadow-[0_0_0_1px_rgba(79,142,247,.65),0_0_18px_rgba(79,142,247,.25)]" : ""}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <h5 className={`text-[15px] font-bold ${tone.split(" ")[1]}`}>{LC_STAGE_VI[card.stage]}</h5>
                  <span className="text-[18px] font-bold text-slate-50" data-testid={`router-count-${card.stage}`}>{card.count}</span>
                </div>
                <p className="mb-1.5 text-[11px] text-slate-400">{STAGE_BLURB[card.stage]}</p>
                <ul className="space-y-1">
                  {card.rows.map((r) => (
                    <li key={r.node}>
                      <button type="button" aria-expanded={rowIsOpen(r.node)} onClick={() => toggleRow(r.node)} title={r.hint} data-testid={`router-row-${r.node}`}
                        className={`flex min-h-[28px] w-full items-center justify-between gap-2 rounded border px-2 text-left text-[11px] ${LC_TONE[r.tone]} ${sel?.node === r.node ? "bg-q-accent/15" : "bg-white/[0.02]"}`}>
                        <span>{r.vi}</span>
                        <span><b>{r.items.length}</b>{r.hidden > 0 && <span className="font-normal text-slate-400" data-testid={`router-hidden-${r.node}`}> (+{r.hidden} chưa hiện)</span>}</span>
                      </button>
                      {rowIsOpen(r.node) && r.items.length > 0 && (
                        <ul className="mt-1 flex flex-wrap gap-1 pl-1" data-testid={`router-chips-${r.node}`}>
                          {r.items.map((x) => (
                            <li key={x.ticker}>
                              <button type="button" aria-pressed={open === x.ticker} onClick={() => pick(x.ticker)} data-testid={`router-cell-${x.ticker}`} title={[x.reason, ...x.flags].filter(Boolean).join(" · ")}
                                className={`min-h-[28px] rounded border px-1.5 text-[11px] ${LC_TONE[r.tone]} ${open === x.ticker ? "bg-q-accent/25 ring-1 ring-q-accent/70" : ""} ${today.has(x.ticker) ? "border-dashed" : ""}`}>
                                <b className="font-mono">{x.ticker}</b>{x.rank != null && <span className="ml-1 text-slate-500">#{x.rank}</span>}{today.has(x.ticker) && <span className="ml-1 text-q-text" title="Có chuyển trạng thái trong phiên đang xem">●</span>}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
                {card.rows.length === 0 && <p className="text-[11px] text-slate-500" data-testid={`router-empty-${card.stage}`}>Không có mã với bộ lọc này.</p>}
                {card.emptyNodes > 0 && card.rows.length > 0 && <p className="mt-1 text-[11px] text-slate-500">+{card.emptyNodes} trạng thái chưa có mã</p>}
                {card.stage === "OUT" && filter === "ALL" && (
                  <div className="mt-1.5 rounded border border-white/10 p-1.5 text-[11px]" data-testid="router-ended">
                    <p className="font-semibold text-slate-200">Kết thúc đợt chờ nền (≤ 5 phiên) · <b>{lc.ended.length}</b></p>
                    {lc.ended.length > 0 ? <ul className="mt-0.5 space-y-0.5">{lc.ended.map((e) => <li key={`${e.ticker}-${e.date}`}><b className="font-mono text-slate-100">{e.ticker}</b> <span className={e.to === "FAILED" ? "text-rose-300" : "text-emerald-300"}>{e.kindVi}</span> <span className="text-slate-500">{dm(e.date)}</span></li>)}</ul> : <p className="text-slate-500">—</p>}
                    {lc.gaps.length > 0 && <p className="mt-0.5 text-slate-500" data-testid="router-gaps">Gián đoạn dữ liệu vị trí giá: {lc.gaps.join(", ")}</p>}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>

      {arcs.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-[11px] text-slate-300" data-testid="router-arcs-text" aria-label="Lượt chuyển giữa các giai đoạn trong phiên đang xem">
          {arcs.map((a) => <li key={a.key}><span className={TR_TONE_CLS[a.tone]}>{LC_STAGE_VI[a.from]} → {LC_STAGE_VI[a.to]}</span> <b>{a.tickers.length}</b> mã <span className="text-slate-500">· {a.tickers.slice(0, 6).join(", ")}{a.tickers.length > 6 ? "…" : ""}</span></li>)}
        </ul>
      )}

      <div className="mt-2" data-testid="router-strip">
        <p className="mb-1 text-[11px] text-slate-500">Lượt chuyển đã quan sát {nSess} phiên: <b className="text-slate-200">{toneSum}</b> lượt trên {edges.length} cạnh</p>
        {toneSum > 0 ? (
          <>
            <div className="flex h-2.5 overflow-hidden rounded-full bg-white/5" role="img" aria-label={tones.map((t) => `${TR_TONE_VI[t.tone]} ${t.n}`).join(", ")}>
              {tones.map((t) => <span key={t.tone} className={TONE_BG[t.tone]} style={{ flexGrow: t.n }} title={`${TR_TONE_VI[t.tone]}: ${t.n}`} />)}
            </div>
            <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">{tones.map((t) => <span key={t.tone} className={TR_TONE_CLS[t.tone]}>{TR_TONE_VI[t.tone]} {t.n}</span>)}</p>
          </>
        ) : <p className="text-[11px] text-slate-500">Chưa có lượt chuyển trong các phiên đã lưu.</p>}
      </div>

      <details className="mt-2 text-[11px] text-slate-400" data-testid="router-edge-list">
        <summary className="cursor-pointer select-none">Danh sách lượt chuyển ({edges.length} cạnh, {toneSum} lượt)</summary>
        {edges.length ? <ul className="mt-1 space-y-0.5">{edges.map((e) => (
          <li key={e.key}><span className={TR_TONE_CLS[e.tone]}>{endVi(e.from)} → {endVi(e.to)}</span> <b className="text-slate-100">{e.n}</b> lượt<span className="text-slate-500"> · {e.tickers.slice(0, 6).join(", ")}{e.tickers.length > 6 ? "…" : ""}{stageOfEnd(e.from) !== stageOfEnd(e.to) ? "" : " · trong cùng giai đoạn"}</span></li>
        ))}</ul> : <p className="mt-1">Chưa có lượt chuyển trong các phiên đã lưu.</p>}
        <p className="mt-1 text-slate-500">Nguồn: nhật ký vị trí giá đã khoá + lịch sử danh mục theo phiên; chỉ lượt đã quan sát, không suy đoán.</p>
      </details>
    </section>
  );
}
