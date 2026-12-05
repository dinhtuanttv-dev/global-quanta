// Vòng cung kính (T-011 P3, chuẩn "kính tối" — docs/quanta-ui-v2/01 §7): đồng hồ nửa vòng kiểu ảnh tham chiếu "Answer sources".
//   • cung nền ấm mờ + cung trong mảnh lạnh; cung giá trị TRẮNG phát sáng (lọc SVG), nút tròn có quầng ở đầu cung;
//   • số nét mảnh (300, ≥ 20px — hàng rào 2), chú thích ≥ 11px;
//   • kiểu "fill" (0 → 1, từ trái) cho điểm 0–100; kiểu "diverge" (−1 → +1, từ đỉnh sang hai phía) cho điểm −100…+100.
// Chỉ là hình vẽ của MỘT con số đã có — không thêm dữ liệu, không lời lẽ dự báo.
import { useId } from "react";

export interface GlassArcProps {
  /** fill: 0–1 · diverge: −1…+1. Ngoài khoảng bị kẹp. */
  value: number;
  mode?: "fill" | "diverge";
  /** Chữ lớn ở giữa (vd. "72", "+35"). */
  display: string;
  /** Chú thích dưới số (vd. "hạng A"). */
  caption?: string;
  /** Màu chữ số (mặc định trắng; dùng màu có nghĩa khi cần, vd. tăng / giảm). */
  tone?: string;
  ariaLabel: string;
  width?: number;
  testId?: string;
}

const WARM = "rgba(155, 108, 94, 0.42)";
const COOL = "rgba(120, 160, 196, 0.32)";

export default function GlassArc({ value, mode = "fill", display, caption, tone = "#f2f5f7", ariaLabel, width = 96, testId }: GlassArcProps) {
  const id = useId().replace(/:/g, "");
  const W = 120, H = 74, cx = 60, cy = 62, R = 50, r2 = 38;
  const v = mode === "fill" ? Math.max(0, Math.min(1, value)) : Math.max(-1, Math.min(1, value));
  // Góc theo toạ độ SVG: π (trái) → 0 (phải), đỉnh = π/2.
  const pt = (rad: number, a: number) => [cx + rad * Math.cos(a), cy - rad * Math.sin(a)] as const;
  const arc = (rad: number, a0: number, a1: number) => {
    const [x0, y0] = pt(rad, a0), [x1, y1] = pt(rad, a1);
    const sweep = a1 < a0 ? 1 : 0;
    return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${rad} ${rad} 0 ${Math.abs(a1 - a0) > Math.PI ? 1 : 0} ${sweep} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };
  const a0 = mode === "fill" ? Math.PI : Math.PI / 2;
  const a1 = mode === "fill" ? Math.PI * (1 - v) : Math.PI / 2 - (Math.PI / 2) * v;
  const [nx, ny] = pt(R, a1);
  const hasValue = Math.abs(a1 - a0) > 0.01;
  const h = (width * H) / W;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={width} height={h} role="img" aria-label={ariaLabel} data-testid={testId} className="shrink-0" style={{ overflow: "visible" }}>
      <defs>
        <filter id={`g${id}`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.4" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      {/* Nền: cung ngoài ấm, cung trong lạnh, ba cung trang trí bên trái (như ảnh). */}
      <path d={arc(R, Math.PI, 0)} fill="none" stroke={WARM} strokeWidth={1.4} strokeLinecap="round" />
      <path d={arc(r2, Math.PI, 0)} fill="none" stroke={COOL} strokeWidth={1.2} strokeLinecap="round" />
      {[0.55, 0.32, 0.18].map((o, i) => (
        <path key={i} d={arc(R - 5 - i * 4, Math.PI * 0.98, Math.PI * (0.8 + i * 0.04))} fill="none" stroke={`rgba(255,255,255,${o})`} strokeWidth={1.2} strokeLinecap="round" />
      ))}
      {mode === "diverge" && <line x1={cx} y1={cy - R - 4} x2={cx} y2={cy - R + 4} stroke="rgba(255,255,255,0.35)" strokeWidth={1} />}
      {/* Giá trị: cung trắng phát sáng + nút có quầng. */}
      {hasValue && <path d={arc(R, a0, a1)} fill="none" stroke="#f5f8fa" strokeWidth={2.6} strokeLinecap="round" filter={`url(#g${id})`} data-part="value" />}
      <circle cx={nx} cy={ny} r={8} fill="rgba(255,255,255,0.16)" />
      <circle cx={nx} cy={ny} r={3.6} fill="#10161b" stroke="#ffffff" strokeWidth={1.8} />
      <text x={cx} y={cy - 8} textAnchor="middle" fontSize={24} fontWeight={300} fill={tone} style={{ fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>{display}</text>
      {caption && <text x={cx} y={cy + 8} textAnchor="middle" fontSize={11} fill="#9aa5ae">{caption}</text>}
    </svg>
  );
}
