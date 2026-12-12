// Cycle3D v1.3 — bảng 3D trung thực với giá (bản sửa theo mẫu giao diện v1.3): X = tuần đã đóng, Y = % giá so MA30 tuần, Z = độ dốc MA30 (%/tuần).
// Vẽ bằng SVG chiếu phối cảnh (không cần WebGL, chạy được trên mọi máy và trong test). Kéo chuột để xoay; phím ← → chọn tuần.
// Mỗi điểm chỉ là ba con số đọc lại được trên biểu đồ giá; màu theo góc phần tư (giá trên / dưới MA30 × MA30 đi lên / xuống).
import { useMemo, useRef, useState } from "react";
import type { Trajectory, TrajPoint } from "../../../lib/quant-core/cycle3d";

const Q_COLOR: Record<TrajPoint["q"], string> = { TREN_LEN: "#34d399", TREN_XUONG: "#fbbf24", DUOI_LEN: "#60a5fa", DUOI_XUONG: "#f87171" };
export const Q_VI: Record<TrajPoint["q"], string> = { TREN_LEN: "giá trên MA30, MA30 đi lên", TREN_XUONG: "giá trên MA30, MA30 đi xuống", DUOI_LEN: "giá dưới MA30, MA30 đi lên", DUOI_XUONG: "giá dưới MA30, MA30 đi xuống" };
const W = 560, H = 360;
const fmt = (x: number, d: number) => `${x >= 0 ? "+" : ""}${x.toFixed(d).replace(".", ",")}`;

export function project(p: [number, number, number], yaw: number, pitch: number): [number, number, number] {
  const [x, y, z] = p;
  const cx = Math.cos(yaw) * x + Math.sin(yaw) * z, cz = -Math.sin(yaw) * x + Math.cos(yaw) * z;
  const cy = Math.cos(pitch) * y - Math.sin(pitch) * cz, dz = Math.sin(pitch) * y + Math.cos(pitch) * cz;
  const k = 3.2 / (3.2 + dz);
  return [W / 2 + cx * k * 190, H / 2 - cy * k * 150, dz];
}

export default function Cycle3DCube({ trajectory }: { trajectory: Trajectory }) {
  const pts = trajectory.points;
  const [yaw, setYaw] = useState(-0.6), [pitch, setPitch] = useState(0.35);
  const [sel, setSel] = useState<number>(Math.max(0, pts.length - 1));
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const scale = useMemo(() => {
    const ym = Math.max(5, ...pts.map((p) => Math.abs(p.y))), zm = Math.max(0.2, ...pts.map((p) => Math.abs(p.z)));
    return { ym, zm };
  }, [pts]);
  if (!pts.length) return <p className="text-[11px] text-slate-500" data-testid="c3d-cube-empty">Chưa đủ 40 tuần đã đóng để vẽ quỹ đạo.</p>;
  const n = pts.length, s = Math.min(sel, n - 1);
  const toN = (p: TrajPoint, i: number): [number, number, number] => [n > 1 ? (i / (n - 1)) * 2 - 1 : 0, p.y / scale.ym, p.z / scale.zm];
  const P = pts.map((p, i) => project(toN(p, i), yaw, pitch));
  const axis = (a: [number, number, number], b: [number, number, number]) => { const A = project(a, yaw, pitch), B = project(b, yaw, pitch); return `M${A[0].toFixed(1)},${A[1].toFixed(1)}L${B[0].toFixed(1)},${B[1].toFixed(1)}`; };
  const lab = (q: [number, number, number]) => project(q, yaw, pitch);
  const cur = pts[s];
  const onKey = (e: React.KeyboardEvent) => { if (e.key === "ArrowLeft") setSel(Math.max(0, s - 1)); else if (e.key === "ArrowRight") setSel(Math.min(n - 1, s + 1)); };
  return (
    <div className="space-y-1" data-testid="c3d-cube">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[640px] touch-none select-none rounded border border-slate-800/60 bg-q-surface" tabIndex={0} onKeyDown={onKey}
        role="img" aria-label={`Quỹ đạo 3D ${n} tuần: X tuần, Y phần trăm giá so MA30, Z độ dốc MA30. Tuần chọn ${cur.date}, Y ${fmt(cur.y, 1)}%, Z ${fmt(cur.z, 2)}%/tuần.`}
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, yaw, pitch }; (e.target as Element).setPointerCapture?.(e.pointerId); }}
        onPointerMove={(e) => { const d = drag.current; if (!d) return; setYaw(d.yaw + (e.clientX - d.x) / 150); setPitch(Math.max(-1.2, Math.min(1.2, d.pitch + (e.clientY - d.y) / 150))); }}
        onPointerUp={() => { drag.current = null; }}>
        <path d={axis([-1, 0, 0], [1, 0, 0])} stroke="#475569" strokeWidth={1} />
        <path d={axis([-1, -1, 0], [-1, 1, 0])} stroke="#475569" strokeWidth={1} />
        <path d={axis([-1, 0, -1], [-1, 0, 1])} stroke="#475569" strokeWidth={1} />
        {(() => { const a = lab([1.05, 0, 0]), b = lab([-1, 1.08, 0]), c = lab([-1, 0, 1.1]); return (<g fill="#94a3b8" fontSize={11}>
          <text x={a[0]} y={a[1]}>Tuần</text><text x={b[0]} y={b[1]}>Y % so MA30 (±{scale.ym.toFixed(0)})</text><text x={c[0]} y={c[1]}>Z dốc MA30 %/tuần (±{scale.zm.toFixed(2).replace(".", ",")})</text></g>); })()}
        {P.slice(1).map((b, i) => { const a = P[i]; return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={Q_COLOR[pts[i + 1].q]} strokeWidth={1.6} opacity={0.85} />; })}
        {P.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === s ? 5 : 2} fill={Q_COLOR[pts[i].q]} stroke={i === s ? "#fff" : "none"} onClick={() => setSel(i)} data-testid={i === s ? "c3d-cube-sel" : undefined} />)}
      </svg>
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
        <button type="button" className="px-1.5 rounded border border-slate-700/60" onClick={() => setSel(Math.max(0, s - 1))} aria-label="Tuần trước">‹</button>
        <span className="font-mono" data-testid="c3d-cube-readout">{cur.date} · giá {cur.close.toLocaleString("vi-VN")} · Y {fmt(cur.y, 1)}% · Z {fmt(cur.z, 2)}%/tuần</span>
        <button type="button" className="px-1.5 rounded border border-slate-700/60" onClick={() => setSel(Math.min(n - 1, s + 1))} aria-label="Tuần sau">›</button>
        <button type="button" className="px-1.5 rounded border border-slate-700/60" onClick={() => setSel(n - 1)}>Tuần mới nhất</button>
        <span style={{ color: Q_COLOR[cur.q] }}>{Q_VI[cur.q]}</span>
      </div>
    </div>
  );
}
