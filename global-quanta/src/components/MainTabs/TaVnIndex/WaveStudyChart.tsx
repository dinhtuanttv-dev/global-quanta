import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { Period } from "../../../lib/quant-core/elliott/v51/series";
import type { Pt } from "../../../lib/quant-core/elliott/v5";
export const fmt51 = (x?: number | null) =>
  x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: Math.abs(x) >= 1000 ? 0 : 2 });
const ratioFmt = (x: number) => x.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
export { ratioFmt as ratio51 };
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
const palette = { wave: "var(--ws-gold)", channel: "var(--ws-accent)", zone: "var(--ws-up)", target: "var(--ws-target)" };
const Candles = memo(function Candles({ d }: { d: Record<"up" | "down" | "flat", [string, string]>; }) {
  return (
    <>
      {(["up", "down", "flat"] as const).map((k) => (
        <g key={k} className={"w51-" + k}>
          <path d={d[k][0]} />
          <path d={d[k][1]} className="w51-body" />
        </g>
      ))}
    </>
  );
});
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
  const least = Math.min(...prices),
    top = Math.max(...prices),
    pad = Math.max((top - least) * 0.13, 0.000001);
  // Trục tuyến tính không xuống dưới 0: giá không thể âm.
  const bottom = !log && least - pad <= 0 ? pad + least * 0.02 : least;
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
  const stride = Math.max(1, Math.ceil(visible.length / Math.max(2, Math.floor(edge / 74))));
  const candles = useMemo(() => {
    const w = Math.max(0.6, Math.min(10, step * 0.65)) / 2, d = { up: ["", ""], down: ["", ""], flat: ["", ""] } as Record<"up" | "down" | "flat", [string, string]>;
    const n = (v: number) => v.toFixed(1);
    visible.forEach((r, j) => {
      const k = r.closeOnly ? "flat" : r.close >= r.open ? "up" : "down", cx = x(start + j), o = y(r.open), c = y(r.close), t = Math.min(o, c), h = Math.max(1, Math.abs(o - c));
      d[k][0] += `M${n(cx)} ${n(y(r.high))}V${n(y(r.low))}`;
      d[k][1] += `M${n(cx - w)} ${n(t)}h${n(2 * w)}v${n(h)}h${n(-2 * w)}z`;
    });
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, span, width, log]);
  // Nhãn sóng: bỏ nhãn đè lên nhãn đã đặt.
  const placed: { x: number; y: number }[] = [];
  const path = (key: "lo" | "hi") =>
    rails
      .slice(start)
      .map((r, j, arr) => (r ? (j && arr[j - 1] ? "L" : "M") + x(j + start) + " " + y(r[key]) : ""))
      .join(" ");
  return (
    <div className="w51-plot">
      <div className="w51-line">
        <strong aria-live="polite">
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
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch") setHover(null);
        }}
        onClick={(e) => {
          // Tính từ chính điểm chạm: trên điện thoại con trỏ đã rời trước khi có click.
          const rect = e.currentTarget.getBoundingClientRect();
          const at = start + Math.floor((((e.clientX - rect.left) * width) / rect.width - 12) / step);
          pick(Math.max(start, Math.min(rows.length - 1, at)));
        }}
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
            <line x1={12} x2={right} y1={38 + j * 67} y2={38 + j * 67} stroke="var(--ws-line)" strokeDasharray="4 5" />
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
              fill="var(--ws-up)"
              fillOpacity={0.13}
              stroke="var(--ws-up)"
              strokeDasharray="4 4"
            />
          )}
          {show.channel &&
            (["lo", "hi"] as const).map((key) => (
              <path key={key} d={path(key)} fill="none" stroke={palette.channel} strokeWidth={1.4} />
            ))}
          <Candles d={candles} />
          {show.wave && (
            <>
              <polyline
                points={pos.map((t) => x(t.i) + "," + y(t.p.price)).join(" ")}
                fill="none"
                stroke={palette.wave}
                strokeWidth="2"
              />
              {pos.map((t, n) => {
                const near = pos[n ? n - 1 : 1]?.p.price ?? t.p.price;
                const at = { x: x(t.i), y: Math.max(30, Math.min(313, y(t.p.price) + (t.p.price >= near ? -10 : 17))) };
                if (placed.some((q) => Math.abs(q.x - at.x) < 16 && Math.abs(q.y - at.y) < 13)) return null;
                placed.push(at);
                return (
                  <text key={t.j} {...at} textAnchor="middle" className="w51-label" style={{ fill: palette.wave, fontWeight: 700 }}>
                    {labels[t.j] || t.j}
                  </text>
                );
              })}
            </>
          )}
          {a < b && b >= start && (
            <g>
              <path d={`M${Math.max(10, x(a))} 15 v6 H${x(b)} v-6`} stroke="var(--ws-gray)" fill="none" />
              <text x={(Math.max(10, x(a)) + x(b)) / 2} y="13" textAnchor="middle">
                {a < start ? "… " : ""}
                {b - a} kỳ
              </text>
            </g>
          )}
          {hover != null && <line x1={x(i)} x2={x(i)} y1={20} y2={320} stroke="var(--ws-text)" strokeDasharray="2 3" />}
          <line x1={12} x2={right} y1={y(last.close)} y2={y(last.close)} stroke="var(--ws-up)" strokeDasharray="3 4" />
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
              {visible.length > 90 || r.closeOnly ? r.date.slice(0, 7) : r.date.slice(8, 10) + "/" + r.date.slice(5, 7)}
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
