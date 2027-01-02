// CH2 (05/12/2026): "Mẫu hình mô phỏng" CAN SLIM — cốc tay cầm v2 vẽ ĐÚNG sơ đồ O'Neil trên nến thật, ghim theo ngày:
//   ① đà tăng trước (+%) · ② cạnh trái + đáy chữ U · ③ cạnh phải · ④ tay cầm · ⑤ phá vỡ (dải giai đoạn đánh số),
//   đường cốc U qua môi trái → đáy → môi phải, giữa nền / giữa tay cầm, mũi tên độ sâu cốc + tay cầm, % môi phải so môi trái,
//   kênh tay cầm, pivot (= đỉnh tay cầm + 1 bước giá), vùng mua, mũi tên MUA tại nến phá vỡ, "Hôm nay";
//   khung KL: cột KL (nến phá vỡ tô vàng), TB50, đường xu hướng KL qua từng giai đoạn.
// Kèm sơ đồ sách 1–5 + checklist độ chuẩn mẫu. Mô tả, EXPERIMENTAL — không phải khuyến nghị.
import { useEffect, useMemo, useRef, useState } from "react";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import type { CupGeometry } from "../../../../lib/ta-command-center/cupHandle/cupGeometry";
import { referenceHandle, uCurve } from "../../../../lib/ta-command-center/cupHandle/cupDrawV2";
import CupBookSchematic from "./CupBookSchematic";
import CupChecklist from "./CupChecklist";

const UP = "#059669", DOWN = "#e11d48", ACCENT = "#38bdf8", AMBER = "#d97706", GOLD = "#fbbf24", INK = "#cbd5e1", MUTED = "#94a3b8";
const GRID = "rgba(148,163,184,0.12)";
const STAGE_FILL = ["", "rgba(52,211,153,0.07)", "rgba(56,189,248,0.07)", "rgba(167,139,250,0.08)", "rgba(251,191,36,0.08)"];
const STAGE_INK = ["", "#6ee7b7", "#7dd3fc", "#c4b5fd", "#fcd34d"];
const SEG_COLOR: Record<string, string> = { prior: "#6ee7b7", left: "#7dd3fc", bottom: "#94a3b8", right: "#c4b5fd", handle: "#fcd34d" };
const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");
const pct = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${v > 0 ? "+" : ""}${v.toLocaleString("vi-VN", { maximumFractionDigits: d })}%`);

export interface CupPlan { entry: number; stop: number; target: number; buyZoneTop?: number; provisional?: boolean }
interface Level { price: number; label: string; color: string; dash?: string; band?: [number, number]; x0?: number }

/** `drawV2` (cờ cupDrawV2, T-342): vẽ giống chart — chữ U trơn, tay cầm nét đứt khi bộ lọc báo đang hình thành. Tắt: như cũ. */
export default function CupHandleSketch({ bars, cup, ticker, plan, drawV2 = false }: { bars: OhlcvBar[]; cup: CupGeometry; ticker: string; plan: CupPlan | null; drawV2?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setCompact(el.clientWidth < 520));
    ro.observe(el);
    setCompact(el.clientWidth < 520);
    return () => ro.disconnect();
  }, []);

  const ref = useMemo(() => {
    if (!drawV2) return null;
    const closed = bars.filter((b) => !(b as { partial?: boolean }).partial);
    const h = referenceHandle(cup, closed);
    return h ? { ...h, from: closed[h.r].date, lowDate: closed[h.low].date, to: closed[closed.length - 1].date } : null;
  }, [bars, cup, drawV2]);

  const m = useMemo(() => {
    const i0 = bars.findIndex((b) => b.date >= cup.priorLow.date);
    if (i0 < 0 || bars.length < 30) return null;
    // Mô hình đã xong từ lâu (VD xem lại phá vỡ cũ) -> cắt khung sau mốc cuối ~25% độ dài mô hình, để cốc không bị ép bởi diễn biến sau đó.
    const endDate = cup.breakout?.date ?? cup.stages[cup.stages.length - 1]?.to ?? cup.rightLip.date;
    const iEnd = bars.findIndex((b) => b.date >= endDate);
    const to = iEnd < 0 ? bars.length - 1 : Math.min(bars.length - 1, iEnd + Math.max(20, Math.round((iEnd - i0) * 0.25)));
    const from = Math.max(0, i0 - 5), view = bars.slice(from, to + 1);
    const cropped = to < bars.length - 1;
    const forming = cup.status === "FORMING";
    const buyTop = plan?.buyZoneTop ?? cup.pivot * 1.05;
    const levels: Level[] = [
      { price: cup.pivot, label: `${ref ? "Pivot của bộ lọc" : forming ? "Pivot dự kiến" : "Pivot"} ${fmt(cup.pivot)}`, color: ref ? MUTED : INK, dash: "5 3" },
      ...(ref ? [{ price: ref.buy, label: `Mua ${fmt(ref.buy)} · bộ lọc chưa nhận`, color: ACCENT, dash: "5 4" }] : []),
      ...(!forming ? [{ price: buyTop, label: "Vùng mua (pivot → +5%)", color: UP, band: [cup.pivot, buyTop] as [number, number] }] : []),
      ...(!forming && plan ? [
        { price: plan.stop, label: `Cắt lỗ ${fmt(plan.stop)}`, color: DOWN, dash: "2 3" },
        { price: plan.target, label: `Mục tiêu +20% ${fmt(plan.target)}`, color: UP, dash: "7 3" },
      ] : []),
      { price: cup.baseMid, label: `Giữa nền ${fmt(cup.baseMid)}`, color: MUTED, dash: "1 3" },
    ];
    const prices = [...view.flatMap((b) => [b.high, b.low]), ...levels.flatMap((l) => (l.band ? l.band : [l.price]))].filter(Number.isFinite);
    let lo = Math.min(...prices), hi = Math.max(...prices);
    const pad = (hi - lo) * 0.07; lo -= pad; hi += pad;
    const vmax = Math.max(1, ...view.map((b) => b.volume ?? 0));
    return { from, view, levels, lo, hi, vmax, forming, cropped };
  }, [bars, cup, plan, ref]);

  if (!m) return <div className="text-[10px] text-slate-500 py-6 text-center">Chưa đủ dữ liệu nến để dựng cốc tay cầm.</div>;
  const { view, levels, lo, hi, vmax, forming, cropped } = m;
  const W = compact ? 400 : 720, R = compact ? 0 : 150, plotW = W - R, PH = compact ? 230 : 280, G = 16, VH = compact ? 54 : 70, H = PH + G + VH;
  const bw = plotW / view.length;
  const x = (i: number) => i * bw + bw / 2;
  const y = (v: number) => PH - ((v - lo) / (hi - lo || 1)) * PH;
  const vy = (v: number) => PH + G + VH - (v / vmax) * VH;
  const iOf = (d: string | null | undefined) => {
    if (!d) return null;
    const i = view.findIndex((b) => b.date >= d);
    return i >= 0 ? i : null;
  };
  const xd = (d: string | null | undefined) => { const i = iOf(d); return i == null ? null : x(i); };
  const last = view.length - 1;
  const iL = iOf(cup.leftLip.date), iB = iOf(cup.cupLow.date), iR = iOf(ref ? ref.from : cup.rightLip.date), iH = iOf(cup.handleLow?.date), iP = iOf(cup.priorLow.date);
  const iBo = iOf(cup.breakout?.date);
  const rightPrice = ref ? ref.peak : cup.rightLip.price;
  const uPoints = drawV2 && iL != null && iB != null && iR != null ? uCurve(view, iL, iB, iR, cup.leftLip.price, cup.cupLow.price, rightPrice) : [];
  const curve = (uPoints.length ? uPoints.map((p) => ({ date: p.t, price: p.price })) : cup.curve).map((p) => { const i = iOf(p.date); return i == null ? null : `${x(i)},${y(p.price)}`; }).filter(Boolean).join(" ");
  const aid = `cup-arr-${ticker}`;

  // Nhãn mức giá bên phải: giãn để không chồng.
  const labels = levels.map((l) => ({ ...l, ly: y(l.price) })).sort((a, b) => a.ly - b.ly);
  for (let i = 1; i < labels.length; i++) if (labels[i].ly - labels[i - 1].ly < 11) labels[i].ly = labels[i - 1].ly + 11;

  const stageBands = cup.stages.map((s) => ({ ...s, a: iOf(s.from), b: iOf(s.to) })).filter((s) => s.a != null && s.b != null) as (CupGeometry["stages"][number] & { a: number; b: number })[];
  const segs = cup.volume.segments.map((s) => ({ ...s, a: iOf(s.from), b: iOf(s.to) })).filter((s) => s.a != null && s.b != null && s.avgVolume != null) as (CupGeometry["volume"]["segments"][number] & { a: number; b: number; avgVolume: number })[];
  const trend = [...segs.map((s) => `${x((s.a + s.b) / 2)},${vy(s.avgVolume)}`), ...(iBo != null ? [`${x(iBo)},${vy(view[iBo].volume ?? 0)}`] : [])].join(" ");
  const hb = hover != null ? view[hover] : null;
  const yTop = 4;

  return (
    <div className="space-y-2" data-testid="cup-sketch" data-status={cup.status}>
      <div className="relative" ref={boxRef}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" onMouseLeave={() => setHover(null)}
          aria-label={`Cốc tay cầm ${ticker}: ${cup.statusLabel}; sâu ${cup.depthPct}%, cốc ${cup.cupWeeks} tuần, pivot ${fmt(cup.pivot)}`}>
          <defs>
            <marker id={aid} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill={INK} /></marker>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={plotW} y1={PH * f} y2={PH * f} stroke={GRID} />)}
          {/* dải giai đoạn 1–4 (+5 = nến phá vỡ) */}
          {stageBands.map((s) => (
            <rect key={s.key} x={x(s.a) - bw / 2} width={Math.max(1, x(s.b) - x(s.a) + bw)} y={0} height={PH} fill={STAGE_FILL[s.n]} data-stage={s.n} />
          ))}
          {iBo != null && <rect x={x(iBo) - bw / 2 - 1} width={bw + 2} y={0} height={H} fill="rgba(251,191,36,0.14)" data-stage={5} />}
          {/* vùng mua */}
          {levels.filter((l) => l.band).map((l) => (
            <rect key={l.label} x={iR != null ? x(iR) : 0} width={plotW - (iR != null ? x(iR) : 0)} y={y(l.band![1])} height={Math.max(2, y(l.band![0]) - y(l.band![1]))} fill={l.color} opacity={0.1} />
          ))}
          {/* nến */}
          {view.map((b, i) => {
            const up = b.close >= b.open, c = up ? UP : DOWN;
            const top = y(Math.max(b.open, b.close)), bot = y(Math.min(b.open, b.close));
            return (
              <g key={b.date}>
                <line x1={x(i)} x2={x(i)} y1={y(b.high)} y2={y(b.low)} stroke={c} strokeWidth={1} opacity={0.85} />
                <rect x={x(i) - Math.max(0.5, bw * 0.32)} width={Math.max(1, bw * 0.64)} y={top} height={Math.max(1, bot - top)} fill={up ? c : "#02060f"} stroke={c} strokeWidth={up ? 0 : 1} opacity={0.85} />
              </g>
            );
          })}
          {/* mức giá */}
          {levels.filter((l) => !l.band).map((l) => (
            <line key={`l${l.label}`} x1={l.color === MUTED && iL != null ? x(iL) : iR != null && l.color !== MUTED ? x(iR) : 0} x2={l.color === MUTED && iR != null ? x(iR) : plotW}
              y1={y(l.price)} y2={y(l.price)} stroke={l.color} strokeWidth={l.color === INK ? 1.5 : 1} strokeDasharray={l.dash} />
          ))}
          {/* ① đà tăng trước */}
          {iP != null && iL != null && (
            <g data-testid="cup-prior">
              <line x1={x(iP)} y1={y(cup.priorLow.price)} x2={x(iL)} y2={y(cup.leftLip.price)} stroke={STAGE_INK[1]} strokeWidth={1.4} strokeDasharray="4 3" markerEnd={`url(#${aid})`} />
              <text x={(x(iP) + x(iL)) / 2 - 6} y={(y(cup.priorLow.price) + y(cup.leftLip.price)) / 2} fontSize={10} fontWeight={700} fill={STAGE_INK[1]} textAnchor="end">{pct(cup.setupGainPct, 0)}</text>
            </g>
          )}
          {/* đường cốc U */}
          {curve && <polyline points={curve} fill="none" stroke={ACCENT} strokeWidth={2.2} opacity={0.95} data-testid="cup-curve" />}
          {/* môi trái kéo ngang + % môi phải so môi trái */}
          {iL != null && iR != null && (
            <g>
              <line x1={x(iL)} x2={x(iR)} y1={y(cup.leftLip.price)} y2={y(cup.leftLip.price)} stroke={MUTED} strokeDasharray="1 3" />
              <text x={iB != null ? (x(iB) + x(iR)) / 2 : x(iR)} y={Math.max(y(cup.leftLip.price) + 13, 46)} fontSize={9.5} fill={INK} textAnchor="middle" data-testid="cup-offleft">
                {ref ? `môi phải ${pct((ref.peak / cup.leftLip.price - 1) * 100)} so môi trái` : forming ? `hiện tại ${pct(cup.offLeftPct)} so môi trái` : `môi phải ${pct(cup.offLeftPct)} so môi trái`}
              </text>
            </g>
          )}
          {/* độ sâu cốc */}
          {iB != null && (
            <g data-testid="cup-depth">
              <line x1={x(iB)} x2={x(iB)} y1={y(cup.leftLip.price) + 2} y2={y(cup.cupLow.price) - 2} stroke={INK} strokeWidth={1} markerStart={`url(#${aid})`} markerEnd={`url(#${aid})`} />
              <text x={x(iB) + 5} y={(y(cup.leftLip.price) + y(cup.cupLow.price)) / 2} fontSize={10} fontWeight={700} fill={INK}>sâu {cup.depthPct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</text>
              <text x={x(iB) + 5} y={(y(cup.leftLip.price) + y(cup.cupLow.price)) / 2 + 11} fontSize={8.5} fill={MUTED}>{cup.cupWeeks.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tuần</text>
            </g>
          )}
          {/* tay cầm: kênh + độ sâu + giữa tay cầm */}
          {cup.handleLines && (
            <g data-testid="cup-handle">
              {[cup.handleLines.top, cup.handleLines.bottom].map((ln, k) => {
                const a = xd(ln.a.date), b = xd(ln.b.date);
                return a != null && b != null ? <line key={k} x1={a} y1={y(ln.a.price)} x2={b} y2={y(ln.b.price)} stroke={GOLD} strokeWidth={1.4} /> : null;
              })}
              {iH != null && cup.handleLow && (
                <>
                  <line x1={x(iH)} x2={x(iH)} y1={y(cup.rightLip.price) + 2} y2={y(cup.handleLow.price) - 2} stroke={GOLD} strokeWidth={1} markerStart={`url(#${aid})`} markerEnd={`url(#${aid})`} />
                  <text x={x(iH) + 5} y={(y(cup.rightLip.price) + y(cup.handleLow.price)) / 2 + 3} fontSize={9.5} fill={GOLD}>{cup.handleDepthPct?.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</text>
                </>
              )}
              {cup.handleMid != null && iR != null && (
                <line x1={x(iR)} x2={x(Math.min(last, (iH ?? iR) + 3))} y1={y(cup.handleMid)} y2={y(cup.handleMid)} stroke={GOLD} strokeDasharray="1 2" opacity={0.8} />
              )}
            </g>
          )}
          {/* tay cầm khi bộ lọc chưa nhận: nét đứt */}
          {ref && iR != null && (
            <g data-testid="cup-ref-handle">
              {[ref.top, ref.bottom].map(([a, z], k) => <line key={k} x1={x(iR)} y1={y(a)} x2={x(iOf(ref.to) ?? last)} y2={y(z)} stroke={ACCENT} strokeWidth={1.3} strokeDasharray="4 3" />)}
              <text x={x(last)} y={Math.min(PH - 2, y(ref.trough) + 22)} fontSize={9.5} fill={ACCENT} textAnchor="end">tay cầm {ref.bars} phiên{ref.tooLong ? " (quá 25)" : ""} · −{ref.depth.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</text>
            </g>
          )}
          {/* điểm mô hình */}
          {([[iP, cup.priorLow.price, "Đáy trước"], [iL, cup.leftLip.price, "Môi trái"], [iB, cup.cupLow.price, "Đáy cốc"], [iR, rightPrice, forming && !ref ? "Hiện tại" : "Môi phải"], [ref ? iOf(ref.lowDate) : iH, ref ? ref.trough : cup.handleLow?.price ?? null, "Đáy tay cầm"]] as [number | null, number | null, string][])
            .filter(([i, p]) => i != null && p != null).map(([i, p, name]) => {
              const below = name.startsWith("Đáy");
              return (
                <g key={name}>
                  <circle cx={x(i!)} cy={y(p!)} r={3.5} fill="#02060f" stroke={INK} strokeWidth={1.6} />
                  <text x={x(i!)} y={Math.max(9, Math.min(PH - 2, y(p!) + (below ? 13 : -7)))} fontSize={9} fill={INK} textAnchor="middle">{name}</text>
                </g>
              );
            })}
          {/* ⑤ phá vỡ: mũi tên mua */}
          {iBo != null && cup.breakout && (
            <g data-testid="cup-breakout">
              <circle cx={x(iBo)} cy={y(cup.breakout.close)} r={5} fill="none" stroke={GOLD} strokeWidth={2} />
              <path d={`M${x(iBo)},${y(view[iBo].low) + 6} l-5,9 l3.5,0 l0,9 l3,0 l0,-9 l3.5,0 z`} fill={UP} />
              <text x={x(iBo)} y={Math.min(PH - 2, y(view[iBo].low) + 34)} fontSize={9.5} fontWeight={700} fill={UP} textAnchor="middle">MUA</text>
            </g>
          )}
          {/* số giai đoạn */}
          {[...stageBands.map((s) => ({ n: s.n, cx: (x(s.a) + x(s.b)) / 2, w: x(s.b) - x(s.a), label: s.label })), ...(iBo != null ? [{ n: 5, cx: x(iBo), w: 0, label: "Phá vỡ" }] : [])].map((s) => (
            <g key={`n${s.n}`} data-stage-badge={s.n}>
              <circle cx={s.cx} cy={yTop + 8} r={7.5} fill="#0b1220" stroke={s.n === 5 ? GOLD : STAGE_INK[s.n]} strokeWidth={1.3} />
              <text x={s.cx} y={yTop + 11} fontSize={9} fontWeight={700} fill={s.n === 5 ? GOLD : STAGE_INK[s.n]} textAnchor="middle">{s.n}</text>
              {!compact && s.w > 70 && <text x={s.cx} y={yTop + 26} fontSize={8.5} fill={STAGE_INK[s.n]} textAnchor="middle">{s.label}</text>}
            </g>
          ))}
          {/* hôm nay (hoặc mốc cắt khung khi xem lại mô hình cũ) */}
          <g data-testid="cup-today" display={iR === last ? "none" : undefined}>
            <path d={`M${x(last)},${Math.max(12, y(view[last].high) - 4)} l-4,-6 l8,0 z`} fill={INK} />
            <text x={x(last) - 6} y={Math.max(16, y(view[last].high) - 13)} fontSize={8.5} fill={INK} textAnchor="end">{cropped ? `${view[last].date} →` : "Hôm nay"}</text>
          </g>
          {/* nhãn mức giá bên phải */}
          {!compact && labels.map((l) => (
            <g key={`t${l.label}`}>
              <line x1={plotW + 2} x2={plotW + 12} y1={l.ly} y2={l.ly} stroke={l.color} strokeWidth={2} strokeDasharray={l.dash} />
              <text x={plotW + 15} y={l.ly + 3} fontSize={9} fill={INK}>{l.label}</text>
            </g>
          ))}
          {/* khung khối lượng */}
          <line x1={0} x2={plotW} y1={PH + G - 2} y2={PH + G - 2} stroke={GRID} />
          {view.map((b, i) => (
            <rect key={`v${b.date}`} x={x(i) - Math.max(0.5, bw * 0.35)} width={Math.max(1, bw * 0.7)} y={vy(b.volume ?? 0)} height={PH + G + VH - vy(b.volume ?? 0)}
              fill={i === iBo ? GOLD : b.close >= b.open ? "rgba(5,150,105,0.45)" : "rgba(225,29,72,0.4)"} />
          ))}
          {cup.volume.v50 != null && (cup.volume.v50 <= vmax) && (
            <line x1={iR != null ? x(iR) : 0} x2={plotW} y1={vy(cup.volume.v50)} y2={vy(cup.volume.v50)} stroke={MUTED} strokeDasharray="3 3" />
          )}
          {segs.map((s) => <line key={`s${s.key}`} x1={x(s.a)} x2={x(s.b)} y1={vy(s.avgVolume)} y2={vy(s.avgVolume)} stroke={SEG_COLOR[s.key]} strokeWidth={2} />)}
          {trend && <polyline points={trend} fill="none" stroke={GOLD} strokeWidth={1.2} strokeDasharray="4 3" data-testid="cup-vol-trend" />}
          {!compact && (
            <>
              <text x={plotW + 15} y={PH + G + 10} fontSize={9} fill={INK}>Khối lượng</text>
              <text x={plotW + 15} y={PH + G + 22} fontSize={8.5} fill={MUTED}>— TB từng giai đoạn</text>
              <text x={plotW + 15} y={PH + G + 33} fontSize={8.5} fill={GOLD}>-- xu hướng KL</text>
              {cup.breakout && <text x={plotW + 15} y={PH + G + 44} fontSize={8.5} fill={GOLD}>phá vỡ {cup.breakout.volRatio.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}× TB50</text>}
            </>
          )}
          {/* lớp hover */}
          {hb && <line x1={x(hover!)} x2={x(hover!)} y1={0} y2={H} stroke={MUTED} strokeWidth={1} strokeDasharray="2 2" />}
          {view.map((b, i) => <rect key={`h${b.date}`} x={i * bw} y={0} width={bw} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />)}
        </svg>
        {hb && (
          <div className="absolute top-1 left-1 rounded-md px-2 py-1 text-[10px] font-mono text-slate-200 pointer-events-none"
            style={{ background: "rgba(2,6,15,0.92)", border: "1px solid rgba(148,163,184,0.25)" }} data-testid="sketch-tooltip">
            {hb.date} · O {fmt(hb.open)} H {fmt(hb.high)} L {fmt(hb.low)} C {fmt(hb.close)} · KL {fmt(hb.volume ?? 0)}
          </div>
        )}
      </div>
      {compact && (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px]" data-testid="sketch-levels">
          {[...levels].sort((a, b) => b.price - a.price).map((l) => (
            <li key={l.label} className="flex items-center gap-1.5 min-w-0">
              <svg width="14" height="6" aria-hidden="true" className="shrink-0"><line x1="0" x2="14" y1="3" y2="3" stroke={l.color} strokeWidth="2" strokeDasharray={l.dash} /></svg>
              <span className="text-slate-300 truncate">{l.label}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[10.5px] text-slate-300" data-testid="cup-status-line">
        <b className="text-slate-100">{cup.statusLabel}</b>
        {cup.tier && <> · <span data-testid="cup-tier-line" className={cup.tier === "extended" ? "text-amber-200" : "text-sky-200"}>bậc {cup.tierLabel ?? cup.tier}</span>
          {cup.tier === "extended" && cup.midFracPct != null && <> (đáy tròn nới: {cup.midFracPct.toLocaleString("vi-VN", { maximumFractionDigits: 0 })}% phiên dưới giữa nền; chỉ hiển thị, không vào sổ)</>}</>}
        {forming && cup.recoveryPct != null && <> · đã hồi {cup.recoveryPct.toLocaleString("vi-VN", { maximumFractionDigits: 0 })}% chiều sâu, chờ tay cầm</>}
        {cup.daysSinceBreakout != null && <> · phá vỡ {cup.daysSinceBreakout} phiên trước</>}
        <span className="text-slate-500"> · pivot = {forming ? "môi trái" : "đỉnh tay cầm"} + {fmt(cup.tick)} (1 bước giá) · engine {cup.engine} · EXPERIMENTAL</span>
      </p>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-3 items-start">
        <CupBookSchematic status={cup.status} />
        <CupChecklist items={cup.checklist} std={cup.std} />
      </div>
    </div>
  );
}
