// IH5 (16/12/2026): "Mẫu hình mô phỏng" Vai đầu vai ngược — vẽ theo mẫu Tech Charts (Kibar) trên nến thật, ghim theo ngày:
//   dải 3 giai đoạn (vai trái · đầu · vai phải), đường nối các cực trị, đường cổ qua các lần chạm (vòng tròn), mức phá vỡ (cổ +3%),
//   vùng mua, LAST FULL DAY, PHỦ NHẬN MẪU, mục tiêu chiều cao, mũi tên chiều cao mẫu, mũi tên MUA ở nến phá vỡ; khung KL.
// Mô tả, chưa kiểm định — không phải khuyến nghị.
import { useMemo, useState } from "react";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import type { IhsGeometry } from "../../../../lib/ta-command-center/ihs/ihsTypes";
import { ihsSketchModel } from "../../../../lib/ta-command-center/ihs/ihsSketchGeometry";

const UP = "#059669", DOWN = "#e11d48", GOLD = "#fbbf24", INK = "#cbd5e1", MUTED = "#94a3b8", AMBER = "#d97706", NECK = "#38bdf8";
const TONE = { ink: INK, up: UP, down: DOWN, warn: AMBER, muted: MUTED } as const;
const STAGE_FILL = ["", "rgba(56,189,248,0.07)", "rgba(167,139,250,0.08)", "rgba(52,211,153,0.07)"];
const STAGE_INK = ["", "#7dd3fc", "#c4b5fd", "#6ee7b7"];
const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");

export default function IhsSketch({ bars, ihs, ticker }: { bars: OhlcvBar[]; ihs: IhsGeometry; ticker: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const m = useMemo(() => ihsSketchModel(bars, ihs), [bars, ihs]);
  if (!m) return <div className="text-[10.5px] text-slate-500 py-6 text-center">Chưa đủ dữ liệu nến để dựng vai đầu vai ngược.</div>;
  const { view, levels, lo, hi, vmax, idx, neck, touches, stages } = m;
  const W = 720, R = 160, plotW = W - R, PH = 280, G = 14, VH = 64, H = PH + G + VH;
  const bw = plotW / view.length;
  const x = (i: number) => i * bw + bw / 2;
  const y = (v: number) => PH - ((v - lo) / (hi - lo || 1)) * PH;
  const vy = (v: number) => PH + G + VH - (v / vmax) * VH;
  const pts = (["ls", "pA", "hd", "pB", "rs"] as const).map((k) => idx[k]).filter((i): i is number => i != null);
  const priceOf = { ls: ihs.leftShoulder.price, pA: ihs.neckA.price, hd: ihs.head.price, pB: ihs.neckB.price, rs: ihs.rightShoulder.price } as const;
  const zig = (["ls", "pA", "hd", "pB", "rs"] as const)
    .map((k) => (idx[k] != null && priceOf[k] != null ? `${x(idx[k] as number)},${y(priceOf[k] as number)}` : null)).filter(Boolean)
    .concat(idx.bo != null ? [`${x(idx.bo)},${y(view[idx.bo].close)}`] : []).join(" ");
  const labels = levels.map((l) => ({ ...l, ly: y(l.price) })).sort((a, b) => a.ly - b.ly);
  for (let i = 1; i < labels.length; i++) if (labels[i].ly - labels[i - 1].ly < 11) labels[i].ly = labels[i - 1].ly + 11;
  const neckAtHead = neck && idx.hd != null ? neck.p0 + ((neck.p1 - neck.p0) * (idx.hd - neck.i0)) / ((neck.i1 - neck.i0) || 1) : null;
  const aid = `ihs-arr-${ticker}`;
  const hb = hover != null ? view[hover] : null;
  const tag = (i: number | null, price: number | null, text: string, below: boolean) =>
    i == null || price == null ? null : (
      <text x={x(i)} y={below ? Math.min(PH - 2, y(price) + 14) : Math.max(10, y(price) - 6)} textAnchor="middle" fontSize="9.5" fontWeight={700} fill={INK}>{text}</text>
    );

  return (
    <div className="space-y-1.5" data-testid="ihs-sketch">
      <p className="text-[11px] font-bold text-slate-200">{ihs.caption}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img"
        aria-label={`Vai đầu vai ngược ${ticker}: ${ihs.kindLabel}, ${ihs.statusLabel}`} onMouseLeave={() => setHover(null)}>
        <defs>
          <marker id={aid} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill={MUTED} /></marker>
        </defs>
        {stages.map((s) => (
          <g key={s.n}>
            <rect x={x(s.a) - bw / 2} y={0} width={Math.max(1, (s.b - s.a + 1) * bw)} height={PH} fill={STAGE_FILL[s.n] ?? "transparent"} />
            <text x={x(s.a) + 3} y={11} fontSize="9" fill={STAGE_INK[s.n] ?? MUTED} fontWeight={700}>{s.n} · {s.label}</text>
          </g>
        ))}
        {labels.filter((l) => l.band).map((l) => (
          <rect key={`b-${l.key}`} x={0} y={y(l.band![1])} width={plotW} height={Math.max(1, y(l.band![0]) - y(l.band![1]))} fill="rgba(5,150,105,0.10)" data-level={l.key} />
        ))}
        {labels.map((l) => (
          <g key={l.key} data-level={l.key}>
            <line x1={0} x2={plotW} y1={y(l.price)} y2={y(l.price)} stroke={TONE[l.tone]} strokeDasharray={l.dash} strokeWidth={1} opacity={0.85} />
            <text x={plotW + 4} y={l.ly + 3} fontSize="9" fill={TONE[l.tone]}>{l.label}</text>
          </g>
        ))}
        {view.map((b, i) => {
          const up = b.close >= b.open;
          return (
            <g key={b.date} onMouseEnter={() => setHover(i)}>
              <line x1={x(i)} x2={x(i)} y1={y(b.high)} y2={y(b.low)} stroke={up ? UP : DOWN} strokeWidth={0.8} />
              <rect x={x(i) - Math.max(0.6, bw * 0.3)} y={y(Math.max(b.open, b.close))} width={Math.max(1.2, bw * 0.6)} height={Math.max(0.8, Math.abs(y(b.open) - y(b.close)))} fill={up ? UP : DOWN} />
              <rect x={x(i) - Math.max(0.6, bw * 0.3)} y={vy(b.volume ?? 0)} width={Math.max(1.2, bw * 0.6)} height={PH + G + VH - vy(b.volume ?? 0)} fill={i === idx.bo ? GOLD : "rgba(148,163,184,0.35)"} />
            </g>
          );
        })}
        {neck && <line x1={x(neck.i0)} y1={y(neck.p0)} x2={x(neck.i1)} y2={y(neck.p1)} stroke={NECK} strokeWidth={1.6} data-testid="ihs-neckline" />}
        {neck && <text x={x(neck.i0)} y={y(neck.p0) - 5} fontSize="9" fill={NECK} fontWeight={700}>ĐƯỜNG CỔ{ihs.neckline.flat ? " (ngang)" : ""}</text>}
        {zig && <polyline points={zig} fill="none" stroke={INK} strokeWidth={1.2} strokeDasharray="4 2" opacity={0.9} data-testid="ihs-zigzag" />}
        {touches.map((i) => {
          const p = neck ? neck.p0 + ((neck.p1 - neck.p0) * (i - neck.i0)) / ((neck.i1 - neck.i0) || 1) : view[i].high;
          return <circle key={`t-${i}`} cx={x(i)} cy={y(p)} r={4.5} fill="none" stroke={NECK} strokeWidth={1.3} data-testid="ihs-touch" />;
        })}
        {tag(idx.ls, ihs.leftShoulder.price, "VAI TRÁI", true)}
        {tag(idx.hd, ihs.head.price, "ĐẦU", true)}
        {tag(idx.rs, ihs.rightShoulder.price, "VAI PHẢI", true)}
        {idx.hd != null && neckAtHead != null && ihs.head.price != null && (
          <g data-testid="ihs-height">
            <line x1={x(idx.hd)} x2={x(idx.hd)} y1={y(neckAtHead)} y2={y(ihs.head.price) - 2} stroke={MUTED} strokeWidth={1} markerStart={`url(#${aid})`} markerEnd={`url(#${aid})`} />
            <text x={x(idx.hd) + 4} y={(y(neckAtHead) + y(ihs.head.price)) / 2} fontSize="9" fill={MUTED}>chiều cao {ihs.headDepthPct != null ? `${ihs.headDepthPct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%` : ""}</text>
          </g>
        )}
        {idx.lfd != null && ihs.stops?.type3 != null && !ihs.stops.type3Fallback && (
          <text x={x(idx.lfd)} y={Math.min(PH - 2, y(ihs.stops.type3) + 12)} textAnchor="middle" fontSize="8.5" fill={DOWN}>LAST FULL DAY</text>
        )}
        {idx.bo != null && (
          <g data-testid="ihs-buy">
            <line x1={x(idx.bo)} x2={x(idx.bo)} y1={y(view[idx.bo].low) + 22} y2={y(view[idx.bo].low) + 4} stroke={UP} strokeWidth={1.6} markerEnd={`url(#${aid})`} />
            <text x={x(idx.bo)} y={Math.min(PH - 2, y(view[idx.bo].low) + 32)} textAnchor="middle" fontSize="9" fontWeight={700} fill={UP}>MUA</text>
          </g>
        )}
        {pts.length === 0 && <text x={8} y={PH / 2} fontSize="10" fill={MUTED}>Mẫu nằm ngoài khung nến hiện có.</text>}
        {hb && (
          <text x={6} y={PH - 6} fontSize="9" fill={INK}>{hb.date} · O {fmt(hb.open)} H {fmt(hb.high)} L {fmt(hb.low)} C {fmt(hb.close)}</text>
        )}
      </svg>
      <p className="text-[10.5px] text-slate-500">
        Quy tắc Tech Charts: mua khi đóng cửa ≥ đường cổ × 1,03 (vùng mua +5%); dừng lỗ dưới đáy LAST FULL DAY hoặc đáy vai phải (phủ nhận mẫu);
        mục tiêu = chiều cao mẫu cộng vào đường cổ, thời gian ước bằng độ dài mẫu ({ihs.patternBars} phiên). {ihs.label}.
      </p>
    </div>
  );
}
