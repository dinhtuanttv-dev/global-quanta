// CH2 (05/12/2026): SƠ ĐỒ SÁCH cốc tay cầm O'Neil, đánh số 1–5 (giá + khối lượng), tô giai đoạn hiện tại của mã.
// Chỉ minh hoạ hình dạng chuẩn — số liệu thật nằm ở CupHandleSketch.
import type { CupStatus } from "../../../../lib/ta-command-center/cupHandle/cupGeometry";

const INK = "#cbd5e1", MUTED = "#94a3b8", ACCENT = "#38bdf8", GOLD = "#fbbf24", UP = "#34d399";

export const BOOK_STEPS: { n: number; title: string; rule: string }[] = [
  { n: 1, title: "Đà tăng trước", rule: "Tăng ≥ 30% trước khi tạo cốc, KL tăng theo giá." },
  { n: 2, title: "Cạnh trái + đáy chữ U", rule: "Giảm 15–35% (tối đa 40%), đáy tròn kéo dài, KL cạn dần ở đáy." },
  { n: 3, title: "Cạnh phải", rule: "Hồi về sát môi trái (≥ 95%), KL tăng dần." },
  { n: 4, title: "Tay cầm", rule: "1–5 tuần ở nửa trên của cốc, trôi ngang / xuống, sâu ≤ 12%, KL cạn kiệt." },
  { n: 5, title: "Phá vỡ pivot", rule: "Đóng cửa vượt đỉnh tay cầm + 1 bước giá, KL ≥ 1,5× TB50; mua trong pivot → +5%." },
];

/** Giai đoạn hiện tại của mã theo trạng thái. */
export function stageOfStatus(s: CupStatus): number {
  return s === "FORMING" ? 3 : s === "SETUP" || s === "WEAK_BREAKOUT" ? 4 : 5;
}

// Đường giá mẫu (x 0..1, y 0..1 từ dưới lên) + vị trí số giai đoạn.
const PATH: [number, number][] = [
  [0, 0.12], [0.08, 0.34], [0.15, 0.62], [0.2, 0.86], [0.25, 0.72], [0.3, 0.52], [0.35, 0.4], [0.41, 0.34], [0.47, 0.33], [0.53, 0.36],
  [0.58, 0.46], [0.63, 0.62], [0.68, 0.8], [0.71, 0.85], [0.74, 0.78], [0.78, 0.72], [0.81, 0.74], [0.84, 0.7], [0.87, 0.76], [0.9, 0.84], [0.95, 0.95], [1, 1],
];
const MARK: [number, number, number][] = [[1, 0.09, 0.5], [2, 0.42, 0.22], [3, 0.63, 0.5], [4, 0.8, 0.6], [5, 0.92, 0.98]];
// Khối lượng mẫu theo giai đoạn (0..1).
const VOL = [0.45, 0.5, 0.55, 0.6, 0.62, 0.55, 0.45, 0.35, 0.28, 0.25, 0.24, 0.27, 0.35, 0.45, 0.55, 0.6, 0.3, 0.24, 0.22, 0.2, 0.95, 0.7];

export default function CupBookSchematic({ status, compact = false }: { status?: CupStatus; compact?: boolean }) {
  const W = 340, PH = 130, VH = 34, G = 8, H = PH + G + VH;
  const X = (x: number) => 10 + x * (W - 20), Y = (y: number) => 8 + (1 - y) * (PH - 16);
  const cur = status ? stageOfStatus(status) : null;
  const pivotY = Y(0.85);
  return (
    <figure className="space-y-1" data-testid="cup-book-schematic">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Sơ đồ chuẩn cốc tay cầm O'Neil, giai đoạn 1 đến 5">
        <line x1={X(0.2)} x2={X(1)} y1={pivotY} y2={pivotY} stroke={MUTED} strokeDasharray="4 3" strokeWidth={1} />
        <text x={X(0.995)} y={pivotY - 3} fontSize={8} fill={MUTED} textAnchor="end">pivot</text>
        <line x1={X(0.2)} x2={X(0.71)} y1={Y(0.6)} y2={Y(0.6)} stroke="rgba(148,163,184,0.35)" strokeDasharray="2 3" />
        <text x={X(0.46)} y={Y(0.6) - 2} fontSize={7.5} fill={MUTED} textAnchor="middle">giữa nền — tay cầm phải ở trên</text>
        <polyline points={PATH.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")} fill="none" stroke={ACCENT} strokeWidth={2} strokeLinejoin="round" />
        <path d={`M${X(0.92)},${Y(0.62)} l0,-14 m-4,4 l4,-4 l4,4`} stroke={UP} strokeWidth={1.6} fill="none" />
        {MARK.map(([n, x, y]) => {
          const on = cur === n;
          return (
            <g key={n}>
              <circle cx={X(x)} cy={Y(y)} r={on ? 8.5 : 7} fill={on ? GOLD : "#0b1220"} stroke={on ? GOLD : INK} strokeWidth={1.2} />
              <text x={X(x)} y={Y(y) + 3} fontSize={9} fontWeight={700} textAnchor="middle" fill={on ? "#0b0f17" : INK}>{n}</text>
            </g>
          );
        })}
        {VOL.map((v, i) => {
          const bw = (W - 20) / VOL.length;
          return <rect key={i} x={10 + i * bw + 1} width={bw - 2} y={PH + G + VH - v * VH} height={v * VH} fill={i === 20 ? GOLD : "rgba(148,163,184,0.45)"} />;
        })}
        <text x={10} y={PH + G + 8} fontSize={7.5} fill={MUTED}>KL: cạn ở đáy và tay cầm, bùng nổ khi phá vỡ</text>
      </svg>
      {!compact && (
        <ol className="space-y-0.5 text-[10.5px] leading-snug">
          {BOOK_STEPS.map((s) => (
            <li key={s.n} className={`flex gap-1.5 ${cur === s.n ? "text-amber-200" : "text-slate-300"}`} data-step={s.n} aria-current={cur === s.n ? "step" : undefined}>
              <span className="font-bold tabular-nums w-3 shrink-0">{s.n}</span>
              <span><b className="font-semibold">{s.title}:</b> {s.rule}</span>
            </li>
          ))}
        </ol>
      )}
    </figure>
  );
}
