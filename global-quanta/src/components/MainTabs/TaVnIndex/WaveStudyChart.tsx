import { useEffect, useRef, useState } from "react";
import type { Period } from "../../../lib/quant-core/elliott/v51/series";
import type { Pt } from "../../../lib/quant-core/elliott/v5";
export const fmt51 = (x?: number | null) =>
  x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: 4 });
type Rail = { lo: number; hi: number; q: number } | null;
interface Props {
  rows: Period[];
  points: Pt[];
  labels: string[];
  rails: Rail[];
  target?: number;
  zone?: [number, number];
  a: number;
  b: number;
  pick: (i: number) => void;
  picking: string;
}
const palette = { wave: "#f5c46c", channel: "#76b4ff", zone: "#42dab0", target: "#c0a3ff" };
const names = { wave: "Sóng", channel: "Kênh", zone: "Vùng", target: "Đích" };
export function WaveStudyChart({ rows, points, labels, rails, target, zone, a, b, pick, picking }: Props) {
  const [log, setLog] = useState(false),
    [span, setSpan] = useState(120),
    [hover, setHover] = useState<number | null>(null);
  const [show, setShow] = useState({ wave: true, channel: true, zone: true, target: true });
  const start = Math.max(0, rows.length - span),
    visible = rows.slice(start);
  const [width, setWidth] = useState(900);
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth) setWidth(Math.max(300, el.clientWidth));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const right = width - 84,
    edge = right - Math.min(110, right * 0.15),
    step = (edge - 12) / visible.length;
  const x = (i: number) => 12 + (i - start + 0.5) * step;
  const g = log ? Math.log : (p: number) => p,
    inv = log ? Math.exp : (p: number) => p;
  const prices = visible.flatMap((c) => [g(c.high), g(c.low)]);
  const bottom = Math.min(...prices),
    top = Math.max(...prices),
    pad = Math.max((top - bottom) * 0.13, 0.000001);
  const y = (p: number) => 306 - (268 * (g(p) - bottom + pad)) / (top - bottom + 2 * pad);
  const last = rows[rows.length - 1],
    i = hover == null ? rows.length - 1 : Math.max(start, Math.min(rows.length - 1, hover)),
    bar = rows[i];
  const pos = points
    .map((p, j) => ({ p, j, i: rows.findIndex((r) => r.first <= p.time && p.time <= r.date) }))
    .filter((v) => v.i >= 0);
  const targetY = target ? Math.max(20, Math.min(315, y(target))) : 0;
  const badgeY =
    Math.abs(targetY - y(last.close)) < 23 ? y(last.close) + (targetY < y(last.close) ? -24 : 24) : targetY;
  const stride = Math.max(1, Math.ceil(visible.length / Math.max(2, Math.floor(edge / 105))));
  const path = (key: "lo" | "hi") =>
    rails
      .slice(start)
      .map((r, j, arr) => (r ? (j && arr[j - 1] ? "L" : "M") + x(j + start) + " " + y(r[key]) : ""))
      .join(" ");
  return (
    <div className="w51-plot">
      <div className="w51-line">
        <strong>
          {bar.date} · {fmt51(bar.close)}
        </strong>
        <span>
          O {fmt51(bar.open)}　H {fmt51(bar.high)}　L {fmt51(bar.low)}
        </span>
        <select aria-label="Số nến hiển thị" value={span} onChange={(e) => setSpan(+e.target.value)}>
          {[60, 120, 360, 10000].map((n) => (
            <option key={n} value={n}>
              {n === 10000 ? "Tất cả" : n + " nến"}
            </option>
          ))}
        </select>
        <button type="button" aria-pressed={log} onClick={() => setLog(!log)}>
          Trục log
        </button>
      </div>
      <svg
        role="group"
        tabIndex={0}
        aria-label="Nến lịch sử. Dùng phím mũi tên và Enter để chọn neo"
        viewBox={`0 0 ${width} 345`}
        ref={ref}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setHover(start + Math.floor((((e.clientX - rect.left) * width) / rect.width - 12) / step));
        }}
        onPointerLeave={() => setHover(null)}
        onClick={() => pick(i)}
        onKeyDown={(e) => {
          if (e.key === "Enter") pick(i);
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            setHover(i + (e.key === "ArrowLeft" ? -1 : 1));
          }
        }}
      >
        {[0, 1, 2, 3, 4].map((j) => (
          <g key={j}>
            <line x1={12} x2={right} y1={38 + j * 67} y2={38 + j * 67} stroke="#273745" strokeDasharray="4 5" />
            {Math.abs(y(last.close) - 38 - j * 67) > 18 &&
              (!show.target || !target || Math.abs(badgeY - 38 - j * 67) > 18) && (
                <text x={right + 6} y={42 + j * 67}>
                  {fmt51(inv(top + pad - (j * (top - bottom + pad * 2)) / 4))}
                </text>
              )}
          </g>
        ))}
        <svg x={0} y={0} width={right} height={324} overflow="hidden">
          {show.zone && zone && (
            <rect
              x={10}
              y={y(zone[1])}
              width={right}
              height={Math.max(1, y(zone[0]) - y(zone[1]))}
              fill="#43dfaa22"
              stroke="#43dfaa"
              strokeDasharray="4 4"
            />
          )}
          {show.channel &&
            (["lo", "hi"] as const).map((key) => (
              <path key={key} d={path(key)} fill="none" stroke={palette.channel} strokeWidth={1.4} />
            ))}
          {visible.map((r, j) => {
            const color = r.closeOnly ? "#a7b8c8" : r.close >= r.open ? "#42d8ad" : "#ff7786";
            return (
              <g key={r.date} stroke={color}>
                <line x1={x(start + j)} x2={x(start + j)} y1={y(r.high)} y2={y(r.low)} />
                <line
                  x1={x(start + j)}
                  x2={x(start + j)}
                  y1={y(r.open)}
                  y2={y(r.close) + (r.open === r.close ? 1 : 0)}
                  strokeWidth={Math.max(1, Math.min(10, step * 0.65))}
                />
              </g>
            );
          })}
          {show.wave && (
            <>
              <polyline
                points={pos.map((t) => x(t.i) + "," + y(t.p.price)).join(" ")}
                fill="none"
                stroke={palette.wave}
                strokeWidth="2"
              />
              {pos.map((t) => (
                <text
                  key={t.j}
                  x={x(t.i)}
                  y={Math.max(30, Math.min(313, y(t.p.price) + (t.j % 2 ? -10 : 17)))}
                  textAnchor="middle"
                  style={{ fill: palette.wave, fontWeight: 700 }}
                >
                  {labels[t.j] || t.j}
                </text>
              ))}
            </>
          )}
          {a < b && b >= start && (
            <g>
              <path d={`M${Math.max(10, x(a))} 15 v6 H${x(b)} v-6`} stroke="#bacada" fill="none" />
              <text x={(Math.max(10, x(a)) + x(b)) / 2} y="13" textAnchor="middle">
                {a < start ? "… " : ""}
                {b - a} kỳ
              </text>
            </g>
          )}
          {hover != null && <line x1={x(i)} x2={x(i)} y1={20} y2={320} stroke="#ceebff" strokeDasharray="2 3" />}
          <line x1={12} x2={right} y1={y(last.close)} y2={y(last.close)} stroke="#41dcb4" strokeDasharray="3 4" />
          {show.target && target && (
            <line
              x1={x(rows.length - 1)}
              x2={right}
              y1={y(last.close)}
              y2={targetY}
              stroke={palette.target}
              strokeWidth={2}
              strokeDasharray="5 4"
            />
          )}
        </svg>
        {visible.map((r, j) =>
          j % stride === 0 ? (
            <text key={r.date} x={x(start + j)} y={339}>
              {r.date.slice(0, 7)}
            </text>
          ) : null,
        )}
        <text x={right + 4} y={y(last.close) + 4} style={{ fill: palette.zone, fontWeight: 700 }}>
          {fmt51(last.close)}
        </text>
        {show.target && target && (
          <text x={right + 4} y={badgeY + 4} style={{ fill: palette.target, fontWeight: 700 }}>
            {y(target) < 20 ? "↑" : y(target) > 315 ? "↓" : ""}
            {fmt51(target)}
          </text>
        )}
      </svg>
      <div className="w51-line">
        {(Object.keys(show) as (keyof typeof show)[]).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={show[key]}
            onClick={() => setShow({ ...show, [key]: !show[key] })}
          >
            <span style={{ color: palette[key] }}>━ </span>
            {names[key]}
          </button>
        ))}
        <span>{picking ? "Chọn neo " + picking : "Nét đứt là mô phỏng · Ẩn lớp không đổi kết luận"}</span>
      </div>
    </div>
  );
}
