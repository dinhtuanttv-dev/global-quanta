// SƠ ĐỒ CHU TRÌNH CỔ PHIẾU — đồ thị (HL-C1 PR3, 06/12/2026, docs/hl-state-cycle/01 Phương án 1) theo ngôn ngữ Evidence Brain:
// cột theo giai đoạn, khối = trạng thái (chứa chip mã), đường cong phát sáng = LƯỢT CHUYỂN ĐÃ QUAN SÁT trong 20 phiên đến hết phiên đang xem
// (lib/elite10/lifecycle.lifecycleEdges — không suy đoán, không nhìn trước). Màu theo nghĩa, luôn kèm chữ.
// Khác Evidence Brain: KHÔNG thu nhỏ cả khung vẽ (chữ luôn ≥ 11px). Khối đặt bằng CSS grid; lớp SVG đo vị trí thật của từng khối rồi vẽ.
// Màn hẹp (< 1024px) hoặc chưa đo được: bỏ đường, mỗi giai đoạn liệt kê lượt chuyển đi ra dạng chữ. Có danh sách đầy đủ cho bàn phím.
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { transitionsFrom, type HistSessionLite, type WatchLogEntry } from "../../../lib/elite10/cockpit";
import {
  LC_META, LC_NODES, LC_STAGE_VI, TR_TONE_VI, lifecycleEdges, transitionTone,
  type LcEdge, type LcEdgeEnd, type LcNode, type LcStage, type Lifecycle, type TrTone,
} from "../../../lib/elite10/lifecycle";
import { LC_TONE, TR_TONE_CLS, TransitionList } from "./CockpitLayers";

const dm = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");
const STAGES: LcStage[] = ["SOURCE", "PREP", "HELD", "OUT"];
const WIDE = 1024;
export const EDGE_WINDOW = 20;
/** Đầu cạnh không phải nút trạng thái của mã: về nền / vùng mua (PZ, chưa giữ) và kết thúc đợt. */
const PSEUDO: Record<"BASE" | "ENDED", { stage: LcStage; vi: string }> = {
  BASE: { stage: "PREP", vi: "Về nền / vùng mua (PZ)" },
  ENDED: { stage: "OUT", vi: "Kết thúc đợt chờ nền" },
};
const endVi = (e: LcEdgeEnd) => (e === "BASE" || e === "ENDED" ? PSEUDO[e].vi : e === "START" ? "Bắt đầu" : LC_META[e].vi);
const STROKE: Record<TrTone, string> = {
  enter: "#34d399", good: "#34d399", exit: "#fb7185", bad: "#fb7185", hot: "#fbbf24", cool: "#38bdf8", neutral: "#94a3b8", blocked: "#64748b",
};
const hiddenOf = (lc: Lifecycle, n: LcNode): number => {
  const h = lc.hidden; if (!h) return 0;
  return n === "QUEUE" ? h.queue : n === "ILLIQUID" ? h.illiquid : n === "CANDIDATE" ? h.candidates : n === "SECTOR_NA" ? h.sectorNa : 0;
};
const stageOf = (e: LcEdgeEnd): LcStage | null => (e === "BASE" || e === "ENDED" ? PSEUDO[e].stage : e === "START" ? null : LC_META[e].stage);

interface Rect { x: number; y: number; w: number; h: number }
function edgePath(a: Rect, b: Rect, sameCol: boolean, lane: number) {
  if (sameCol) {
    // Cùng cột: cung vòng ra bên phải hai khối.
    const x = Math.max(a.x + a.w, b.x + b.w), y0 = a.y + a.h / 2 + lane, y1 = b.y + b.h / 2 + lane, bulge = 20 + Math.abs(y1 - y0) * 0.12 + (y1 < y0 ? 22 : 0); // chiều lên vòng rộng hơn -> hai cung ngược chiều không trùng
    return { d: `M${x} ${y0} C${x + bulge} ${y0} ${x + bulge} ${y1} ${x} ${y1}`, mx: x + bulge * 0.75, my: (y0 + y1) / 2 };
  }
  const fwd = a.x < b.x;
  const x0 = fwd ? a.x + a.w : a.x, x1 = fwd ? b.x : b.x + b.w;
  const y0 = a.y + a.h / 2 + lane, y1 = b.y + b.h / 2 + lane;
  const bend = Math.max(28, Math.min(90, Math.abs(x1 - x0) * 0.55)) * (fwd ? 1 : -1);
  // Nhãn số lượt: cạnh nối hai cột kề nhau -> giữa đường; cạnh vượt qua cột khác -> gần đầu đi (nằm trong khe giữa hai cột, không đè lên khối).
  const t = Math.abs(x1 - x0) > 260 ? 0.12 : 0.5, u = 1 - t;
  const mx = u ** 3 * x0 + 3 * u * u * t * (x0 + bend) + 3 * u * t * t * (x1 - bend) + t ** 3 * x1;
  const my = u ** 3 * y0 + 3 * u * u * t * y0 + 3 * u * t * t * y1 + t ** 3 * y1;
  return { d: `M${x0} ${y0} C${x0 + bend} ${y0} ${x1 - bend} ${y1} ${x1} ${y1}`, mx, my };
}

export default function LifecycleGraph({ lc, sessions, log, highlight, today, onOpenTicker }: {
  lc: Lifecycle; sessions: HistSessionLite[] | undefined; log: WatchLogEntry[] | undefined; highlight: Set<string>; today: Set<string>; onOpenTicker: (t: string) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [hoverNode, setHoverNode] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [geo, setGeo] = useState<{ w: number; h: number; rects: Record<string, Rect> } | null>(null);
  const { edges, from, sessions: nSess } = useMemo(() => lifecycleEdges(sessions, log, lc.date, EDGE_WINDOW), [sessions, log, lc.date]);
  const edgeEnds = useMemo(() => new Set<string>(edges.flatMap((e) => [e.from, e.to])), [edges]);
  const usedPseudo = useMemo(() => new Set([...edgeEnds].filter((x) => x === "BASE")), [edgeEnds]);
  const sel = open ? lc.items.get(open) ?? null : null;
  const selTr = useMemo(() => (open ? transitionsFrom(open, sessions, log, 6, lc.date) : []), [open, sessions, log, lc.date]);
  const todayEdge = (e: LcEdge) => e.tickers.some((t) => today.has(t));
  // Cạnh "sáng": đi qua mã đang chọn, hoặc chạm khối đang rê / lấy tiêu điểm.
  const lit = (e: LcEdge) => (open ? e.tickers.includes(open) : hoverNode ? e.from === hoverNode || e.to === hoverNode : false);
  const anyLit = Boolean(open || hoverNode);
  const nodeLit = (id: string) => (open ? lc.items.get(open)?.node === id || edges.some((e) => e.tickers.includes(open) && (e.from === id || e.to === id)) : hoverNode === id);

  useLayoutEffect(() => {
    const el = wrap.current; if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      // Chỉ vẽ đường khi 4 giai đoạn nằm cạnh nhau (lưới 4 cột) và khung đủ rộng; còn lại: danh sách lượt chuyển dạng chữ.
      const xs = new Set([...el.querySelectorAll<HTMLElement>("[data-lc-stage]")].map((n) => Math.round(n.getBoundingClientRect().left)));
      if (box.width < WIDE || xs.size < STAGES.length) { setGeo((g) => (g === null ? g : null)); return; }
      const rects: Record<string, Rect> = {};
      el.querySelectorAll<HTMLElement>("[data-lc-node]").forEach((n) => {
        const r = n.getBoundingClientRect();
        rects[n.dataset.lcNode!] = { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
      });
      setGeo({ w: box.width, h: box.height, rects });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el); el.querySelectorAll("[data-lc-node]").forEach((n) => ro.observe(n));
    return () => ro.disconnect();
  }, [lc, edges, open]);

  const nodeBlock = (id: LcNode) => {
    const n = LC_META[id], items = lc.byNode[id], hid = hiddenOf(lc, id);
    if (!items.length && !hid && n.stage !== "PREP" && n.stage !== "HELD" && !edgeEnds.has(id)) return null;
    const dim = anyLit && !nodeLit(id);
    return (
      <div key={id} data-lc-node={id} data-testid={`cockpit-node-${id}`} tabIndex={0} title={n.hint}
        onMouseEnter={() => setHoverNode(id)} onMouseLeave={() => setHoverNode(null)} onFocus={() => setHoverNode(id)} onBlur={() => setHoverNode(null)}
        className={`relative z-[1] rounded-md border bg-q-surface/95 p-1.5 transition-opacity ${LC_TONE[n.tone].split(" ")[0]} ${dim ? "opacity-45" : ""} ${nodeLit(id) ? "shadow-[0_0_0_1px_rgba(79,142,247,.55)]" : ""}`}>
        <p className={`text-[11px] font-semibold ${LC_TONE[n.tone].split(" ")[1]}`}>{n.vi} · <b>{items.length}</b>{hid > 0 && <span className="font-normal text-slate-400" data-testid={`cockpit-hidden-${id}`}> (+{hid} chưa hiện)</span>}</p>
        {items.length > 0 ? (
          <ul className="mt-1 flex flex-wrap gap-1">
            {items.map((x) => (
              <li key={x.ticker}>
                <button type="button" aria-expanded={open === x.ticker} aria-pressed={open === x.ticker} onClick={() => setOpen(open === x.ticker ? null : x.ticker)} data-testid={`cockpit-cell-${x.ticker}`}
                  title={[x.reason, ...x.flags].filter(Boolean).join(" · ")}
                  className={`min-h-[28px] rounded border px-1.5 text-left text-[11px] ${LC_TONE[n.tone]} ${highlight.has(x.ticker) || open === x.ticker ? "bg-q-accent/20 ring-1 ring-q-accent/70" : ""} ${today.has(x.ticker) ? "border-dashed" : ""}`}>
                  <b className="font-mono">{x.ticker}</b>{x.rank != null && <span className="ml-1 text-slate-500">#{x.rank}</span>}
                  {x.flags.length > 0 && <span className="ml-1 text-slate-400">· {x.flags[0]}{x.flags.length > 1 ? ` +${x.flags.length - 1}` : ""}</span>}
                  {today.has(x.ticker) && <span className="ml-1 text-q-text" title="Có chuyển trạng thái trong phiên đang xem">· đổi phiên này</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="mt-0.5 text-[11px] text-slate-500">—</p>}
      </div>
    );
  };
  const pseudoBlock = (id: "BASE" | "ENDED") => {
    const dim = anyLit && !nodeLit(id);
    if (id === "BASE") return usedPseudo.has("BASE") ? (
      <div key={id} data-lc-node={id} data-testid="cockpit-node-BASE" className={`relative z-[1] rounded-md border border-dashed border-emerald-400/35 bg-q-surface/95 px-1.5 py-1 text-[11px] text-emerald-200/90 ${dim ? "opacity-45" : ""}`}
        title="Mã chưa giữ có vị trí giá Trong nền / Vùng mua / Chưa có nền — điểm vào và ra của nhánh Chờ nền">{PSEUDO.BASE.vi}</div>
    ) : null;
    return (
      <div key={id} data-lc-node={id} data-testid="cockpit-node-ENDED" className={`relative z-[1] rounded-md border border-white/10 bg-q-surface/95 p-1.5 ${dim ? "opacity-45" : ""}`}>
        <p className="text-[11px] font-semibold text-slate-200">{PSEUDO.ENDED.vi} (≤ 5 phiên) · <b>{lc.ended.length}</b></p>
        {lc.ended.length > 0 ? (
          <ul className="mt-0.5 space-y-0.5 text-[11px]">
            {lc.ended.map((e) => <li key={`${e.ticker}-${e.date}`}><b className="font-mono text-slate-100">{e.ticker}</b> <span className={e.to === "FAILED" ? "text-rose-300" : "text-emerald-300"}>{e.kindVi}</span> <span className="text-slate-500">{dm(e.date)}</span></li>)}
          </ul>
        ) : <p className="mt-0.5 text-[11px] text-slate-500">—</p>}
        {lc.gaps.length > 0 && <p className="mt-0.5 text-[11px] text-slate-500" data-testid="cockpit-gaps">Gián đoạn dữ liệu vị trí giá: {lc.gaps.join(", ")}</p>}
      </div>
    );
  };
  const edgeLine = (e: LcEdge, where: "stage" | "all") => (
    <li key={e.key} data-testid={`cockpit-${where === "all" ? "edge" : "sedge"}-${e.key}`} className={anyLit && !lit(e) ? "opacity-50" : ""}>
      <span className={TR_TONE_CLS[e.tone]}>{endVi(e.from)} → {endVi(e.to)}</span> <b className="text-slate-100">{e.n}</b> lượt
      <span className="text-slate-500"> · {e.tickers.slice(0, 6).join(", ")}{e.tickers.length > 6 ? "…" : ""}</span>{todayEdge(e) && <span className="text-q-text"> · có phiên này</span>}
    </li>
  );

  return (
    <section className="rounded-lg border border-white/10 bg-q-surface p-3" data-hl-layer="cockpit" data-testid="cockpit-map">
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-[12px] font-bold uppercase tracking-wide text-slate-100">Sơ đồ chu trình cổ phiếu</h4>
        <span className="text-[11px] text-slate-500">mỗi mã một trạng thái · đường = lượt chuyển đã quan sát {nSess} phiên{from ? ` (từ ${dm(from)})` : ""} đến hết {dm(lc.date)} · MÔ TẢ</span>
      </div>
      <p className="mb-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]" data-testid="cockpit-legend">
        {(["enter", "good", "hot", "cool", "neutral", "exit", "bad"] as TrTone[]).map((t) => <span key={t} className={TR_TONE_CLS[t]}><span aria-hidden="true">━</span> {TR_TONE_VI[t]}</span>)}
        <span className="text-slate-500">· nét đứt quanh mã = đổi trong phiên này · bấm mã để sáng lộ trình</span>
      </p>
      {lc.frozen && <p className="mb-1.5 text-[11px] text-rose-300" data-testid="cockpit-map-frozen">● Chốt dữ liệu phiên này: danh mục giữ nguyên, chưa dựng hàng chờ — {lc.frozenWhy.join(" · ")}</p>}
      <div ref={wrap} className="relative">
        {geo && (
          <svg className="pointer-events-none absolute inset-0 z-0 overflow-visible" width={geo.w} height={geo.h} aria-hidden="true" data-testid="cockpit-svg">
            <defs>
              <filter id="lc-glow" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            </defs>
            {edges.map((e, i) => {
              const a = geo.rects[e.from], b = geo.rects[e.to];
              if (!a || !b) return null;
              const lane = ((i % 3) - 1) * 4;
              const p = edgePath(a, b, Math.abs(a.x - b.x) < 4, lane);
              const on = lit(e), dim = anyLit && !on, w = Math.min(4.5, 1.2 + Math.log2(1 + e.n));
              return (
                <g key={e.key} data-edge={e.key} opacity={dim ? 0.12 : on ? 1 : 0.6}>
                  <path d={p.d} fill="none" stroke={STROKE[e.tone]} strokeOpacity={0.18} strokeWidth={w + 5} strokeLinecap="round" className={todayEdge(e) ? "motion-safe:animate-pulse" : ""} />
                  <path d={p.d} fill="none" stroke={STROKE[e.tone]} strokeWidth={on ? w + 0.8 : w} strokeLinecap="round" filter="url(#lc-glow)"><title>{`${endVi(e.from)} → ${endVi(e.to)}: ${e.n} lượt (${e.tickers.join(", ")})`}</title></path>
                </g>
              );
            })}
          </svg>
        )}
        {geo && edges.map((e, i) => {
          const a = geo.rects[e.from], b = geo.rects[e.to];
          if (!a || !b) return null;
          const p = edgePath(a, b, Math.abs(a.x - b.x) < 4, ((i % 3) - 1) * 4);
          if (anyLit && !lit(e)) return null;
          return <span key={`l-${e.key}`} className="pointer-events-none absolute z-[2] -translate-x-1/2 -translate-y-1/2 rounded border border-white/15 bg-q-surface px-1 text-[11px] leading-4 text-slate-100" style={{ left: p.mx, top: p.my }}>{e.n}</span>;
        })}
        <div className="relative grid grid-cols-1 gap-x-14 gap-y-2 xl:grid-cols-4">
          {STAGES.map((stage) => {
            const outs = edges.filter((e) => stageOf(e.from) === stage);
            return (
              <div key={stage} className="space-y-2" data-lc-stage={stage} data-testid={`cockpit-stage-${stage}`}>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{LC_STAGE_VI[stage]}</p>
                {stage === "PREP" && pseudoBlock("BASE")}
                {LC_NODES.filter((n) => n.stage === stage).map((n) => nodeBlock(n.id))}
                {stage === "SOURCE" && (lc.hidden?.against ?? 0) > 0 && <p className="text-[11px] text-slate-500" data-testid="cockpit-hidden-against">+{lc.hidden!.against} mã đạt tầng 1 nhưng ngành phản đối chưa hiện</p>}
                {stage === "OUT" && pseudoBlock("ENDED")}
                {!geo && outs.length > 0 && (
                  <ul className="space-y-0.5 border-l border-white/10 pl-2 text-[11px] text-slate-300" data-testid={`cockpit-stage-edges-${stage}`} aria-label={`Lượt chuyển đi từ giai đoạn ${LC_STAGE_VI[stage]}`}>
                    {outs.map((e) => edgeLine(e, "stage"))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {sel && (
        <div className="mt-2 rounded-md border border-white/10 bg-white/[0.02] p-2" data-testid="cockpit-detail">
          <p className="flex flex-wrap items-center gap-2 text-[12px]"><b className="font-mono text-slate-100">{sel.ticker}</b>
            <span className={`rounded border px-1 text-[11px] ${LC_TONE[LC_META[sel.node].tone]}`}>{LC_META[sel.node].vi}</span>
            {sel.reason && <span className="text-slate-300">{sel.reason}</span>}
            {sel.flags.length > 0 && <span className="text-slate-400">· {sel.flags.join(" · ")}</span>}
            <button type="button" onClick={() => onOpenTicker(sel.ticker)} className="ml-auto min-h-[28px] rounded border border-white/15 px-2 text-[11px] text-slate-300 hover:text-q-text">Mở Hồ sơ 360° →</button>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400" data-testid="cockpit-detail-next"><span className="text-slate-500">Điều kiện bước kế:</span> {LC_META[sel.node].hint}</p>
          <div className="mt-1"><TransitionList tr={selTr} testId="cockpit-detail-tr" /></div>
          {selTr.length > 0 && <p className="mt-0.5 text-[11px] text-slate-500">Lộ trình gần nhất: {selTr.map((t, i) => <span key={i}>{i ? " → " : ""}<span className={TR_TONE_CLS[transitionTone(t)]}>{t.label}</span></span>)}</p>}
        </div>
      )}
      <details className="mt-2 text-[11px] text-slate-400" data-testid="cockpit-edge-list">
        <summary className="cursor-pointer select-none">Danh sách lượt chuyển ({edges.length} cạnh, {edges.reduce((a, e) => a + e.n, 0)} lượt)</summary>
        {edges.length ? <ul className="mt-1 space-y-0.5">{edges.map((e) => edgeLine(e, "all"))}</ul> : <p className="mt-1">Chưa có lượt chuyển trong các phiên đã lưu.</p>}
        <p className="mt-1 text-slate-500">Nguồn: nhật ký vị trí giá đã khoá + lịch sử danh mục theo phiên; chỉ lượt đã quan sát, không suy đoán. Lượt ra danh mục tính từ khối Lõi (lịch sử không lưu nhánh PZ của mã lúc bán).</p>
      </details>
    </section>
  );
}
