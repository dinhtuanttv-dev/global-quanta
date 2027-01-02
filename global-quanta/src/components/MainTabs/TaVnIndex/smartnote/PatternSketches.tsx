// Smart Note v2 (N2) — hai hình nhỏ của một mô hình: "Mô hình mẫu" (sơ đồ chuẩn) và "Trên mã" (số liệu thật của bộ lọc).
// SVG thuần, co giãn theo bề rộng bảng (viewBox); màu theo chuẩn dự án (xanh lá tăng / đỏ giảm, xám trung tính).
import type { PatternTemplate } from "../../../../lib/ta-command-center/patternNotes/templates";
import { LEVEL_COLOR, type Sketch } from "../../../../lib/ta-command-center/patternNotes/noteScene";
import { spreadLabels, svgFont, vnDay } from "../../../../lib/ta-command-center/patternNotes/noteFormat";
import { useSvgWidth } from "./useSvgWidth";

const W = 300;
const UP = "#34d399", DOWN = "#fb7185", GRID = "rgba(148,163,184,0.18)", TEXT = "#cbd5e1";
/** G4: viền nền quanh chữ để đường giá / đường mức không gạch ngang nhãn. */
const HALO = { paintOrder: "stroke", stroke: "#0b0f17", strokeWidth: 2.5, strokeLinejoin: "round" } as const;
/** G4: cỡ chữ thật (px) trong hình, không đổi theo bề rộng bảng. */
const PX = 11;

/** Nhãn sát mép trái / phải neo vào trong khung (không bị cắt). */
const anchor = (x: number) => (x < 0.08 ? "start" : x > 0.92 ? "end" : "middle");
/** Nhãn điểm: trên đỉnh (điểm cao hơn điểm kề) / dưới đáy, như cách vẽ trên chart. */
function labelY(pts: { y: number }[], i: number, toPx: (y: number) => number, fs: number, H: number): number {
  const y = pts[i].y, ref = pts[i - 1]?.y ?? pts[i + 1]?.y ?? y;
  const at = y >= ref ? toPx(y) - 5 : toPx(y) + fs + 2;
  return Math.min(H - 2, Math.max(fs, at)); // không cắt ở mép trên / dưới
}

export function TemplateSvg({ t, dir }: { t: PatternTemplate; dir: "bull" | "bear" }) {
  const H = 96, pad = 10;
  const X = (x: number) => pad + x * (W - 2 * pad), Y = (y: number) => H - pad - y * (H - 2 * pad - 6);
  const c = dir === "bear" ? DOWN : UP;
  const pts = t.path.map(([x, y, label]) => ({ x, y, label }));
  const last = pts[pts.length - 1], prev = pts[pts.length - 2];
  const [ref, width] = useSvgWidth();
  const fs = svgFont(PX, width, W);
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Mô hình mẫu: ${t.name}`} data-testid="note-template-svg">
      {t.box && <rect x={X(t.box[0])} y={Y(t.box[3])} width={X(t.box[2]) - X(t.box[0])} height={Y(t.box[1]) - Y(t.box[3])} fill="rgba(148,163,184,0.08)" stroke={GRID} strokeDasharray="3 3" />}
      {t.guides?.map(([a, b, c2, d], i) => <line key={i} x1={X(a)} y1={Y(b)} x2={X(c2)} y2={Y(d)} stroke="#64748b" strokeDasharray="4 3" strokeWidth={1} />)}
      {t.pivot != null && <line x1={X(0)} y1={Y(t.pivot)} x2={X(1)} y2={Y(t.pivot)} stroke="#e2e8f0" strokeOpacity={0.5} strokeDasharray="2 3" />}
      <polyline points={pts.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} fill="none" stroke={c} strokeWidth={2} strokeLinejoin="round" />
      {t.breakout && prev && (() => {
        const ang = Math.atan2(Y(last.y) - Y(prev.y), X(last.x) - X(prev.x)), L = 7, x = X(last.x), y = Y(last.y);
        return <path d={`M${x},${y} L${x - L * Math.cos(ang - 0.5)},${y - L * Math.sin(ang - 0.5)} L${x - L * Math.cos(ang + 0.5)},${y - L * Math.sin(ang + 0.5)} Z`} fill={c} />;
      })()}
      {pts.map((p, i) => p.label ? <text key={i} x={X(p.x)} y={labelY(pts, i, Y, fs, H)} fontSize={fs} fill={TEXT} textAnchor={anchor(p.x)} {...HALO}>{p.label}</text> : null)}
    </svg>
  );
}

export function ActualSvg({ s, dir, ticker, shortPivot = false }: { s: Sketch; dir: "bull" | "bear"; ticker: string; shortPivot?: boolean }) {
  const [ref, width] = useSvgWidth();
  const fs = svgFont(PX, width, W);
  const H = 132, padL = 6, padR = 6, padT = 10, padB = Math.max(14, fs + 5);
  const X = (x: number) => padL + x * (W - padL - padR), Y = (y: number) => padT + (1 - y) * (H - padT - padB);
  const c = dir === "bear" ? DOWN : UP;
  const levelY = spreadLabels(s.levels.map((l) => Y(l.y) - 2), fs + 1, fs, H - padB);
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Mô hình trên ${ticker}`} data-testid="note-actual-svg">
      {s.zones.map((z, i) => <rect key={i} x={X(Math.min(z.x0, z.x1))} y={Y(z.y1)} width={Math.max(2, Math.abs(X(z.x1) - X(z.x0)))} height={Math.max(2, Y(z.y0) - Y(z.y1))} fill={c} fillOpacity={0.1} stroke={c} strokeOpacity={0.5} strokeDasharray="3 2" />)}
      <polyline points={s.closes.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")} fill="none" stroke="#64748b" strokeWidth={1} />
      {s.levels.map((l, i) => (
        <g key={i}>
          {/* T8: biên dốc — mức phá vỡ chỉ đúng tại hiện tại, không kẻ ngược về quá khứ. */}
          <line x1={X(shortPivot && l.kind === "pivot" ? 0.75 : 0)} y1={Y(l.y)} x2={X(1)} y2={Y(l.y)} stroke={LEVEL_COLOR[l.kind]} strokeOpacity={0.7} strokeDasharray={l.kind === "pivot" ? undefined : "3 3"} />
        </g>
      ))}
      {s.lines.map(([a, b, c2, d, extended], i) => <line key={i} x1={X(a)} y1={Y(b)} x2={X(c2)} y2={Y(d)} stroke="#2962FF" strokeWidth={extended ? 1 : 1.5} strokeDasharray={extended ? "3 3" : undefined} />)}
      {s.connect && s.points.length >= 2 && <polyline points={s.points.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} fill="none" stroke={c} strokeWidth={1.8} strokeLinejoin="round" />}
      {s.points.map((p, i) => (
        <g key={i}>
          <circle cx={X(p.x)} cy={Y(p.y)} r={p.inner ? 1.6 : 2.2} fill={p.inner ? "none" : c} stroke={p.inner ? c : undefined} />
          <text x={X(p.x)} y={labelY(s.points, i, Y, fs, H - padB)} fontSize={fs} fill={TEXT} textAnchor={anchor(p.x)} {...HALO}>{p.label}</text>
        </g>
      ))}
      {/* Nhãn mức vẽ sau cùng để không bị đường giá che. */}
      {s.levels.map((l, i) => <text key={i} x={X(1) - 2} y={levelY[i]} fontSize={fs} fill={LEVEL_COLOR[l.kind]} textAnchor="end" {...HALO}><title>{l.label}</title>{/[\d.,]+$/.exec(l.label)?.[0] ?? l.label}</text>)}
      <text x={padL} y={H - 3} fontSize={fs} fill="#94a3b8">{vnDay(s.from)}</text>
      <text x={W - padR} y={H - 3} fontSize={fs} fill="#94a3b8" textAnchor="end">{vnDay(s.to)}</text>
    </svg>
  );
}
