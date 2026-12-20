// T-093 — ba biểu đồ SVG nhỏ cho Cấu trúc MTF v2. Chữ ≥ 11px, chỉ token --q-*, có <title> + chú giải bằng chữ (không chỉ dựa màu).
import type { FrameDraw, Stage4 } from "../../../../hooks/useStructure3";
import type { BookTemplateResult } from "../../../../lib/mtf3-vn";
import { dateVi } from "../shared/analysisUi";

const STAGE_FILL: Record<Stage4, string> = { S1: "var(--q-text-3)", S2: "var(--q-up)", S3: "var(--q-warn)", S4: "var(--q-down)", NA: "var(--q-line-3)" };
const STAGE_NAME: Record<Stage4, string> = { S1: "GĐ1 Tích lũy", S2: "GĐ2 Tăng giá", S3: "GĐ3 Phân phối", S4: "GĐ4 Giảm giá", NA: "Chưa đủ dữ liệu" };

/** Thanh 8 ô: #1–#7 giá (đạt / chưa đạt / chưa đo) + #8 RS luôn "chưa đo". */
export function TrendTemplateBarSvg({ book }: { book: BookTemplateResult }) {
  const W = 640, H = 64, cell = 76, gap = 4;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Trend Template theo sách: ${book.pricePassed}/${book.priceEvaluated < 7 ? 7 : book.priceEvaluated} tiêu chí giá đạt, tiêu chí 8 RS chưa đo`} data-testid="svg-tt">
      <title>Trend Template theo sách (8 tiêu chí)</title>
      {book.items.map((it, i) => {
        const x = i * (cell + gap);
        const fill = it.ok === true ? "var(--q-up)" : it.ok === false ? "var(--q-down)" : "none";
        return (
          <g key={it.key}>
            <title>{`#${i + 1} ${it.label}: ${it.ok === true ? "đạt" : it.ok === false ? "chưa đạt" : "chưa đo"}`}</title>
            <rect x={x} y={4} width={cell} height={34} rx={5} fill={fill} fillOpacity={it.ok == null ? 0 : 0.28} stroke={it.ok === true ? "var(--q-up)" : it.ok === false ? "var(--q-down)" : "var(--q-line-3)"} strokeDasharray={it.ok == null ? "4 3" : undefined} />
            <text x={x + cell / 2} y={26} textAnchor="middle" fontSize={13} fontWeight={700} fill="var(--q-text)">#{i + 1}</text>
            <text x={x + cell / 2} y={54} textAnchor="middle" fontSize={11} fill="var(--q-text-2)">{it.ok === true ? "✓ đạt" : it.ok === false ? "✗ chưa" : "— chưa đo"}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Dải giai đoạn lịch sử khung Ngày (tối đa 252 phiên gần nhất), có mốc đầu / cuối. */
export function StageRibbonSvg({ frame, asOf }: { frame: FrameDraw; asOf: string }) {
  const segs = frame.segments.filter((s) => s.stage);
  if (!segs.length) return <p className="qa-missing">Chưa có đoạn giai đoạn để vẽ.</p>;
  // lấy phần đuôi tới ~252 phiên
  let total = 0; const tail: typeof segs = [];
  for (let i = segs.length - 1; i >= 0 && total < 252; i--) { tail.unshift(segs[i]); total += segs[i].bars; }
  const W = 640, H = 64, y = 8, h = 26;
  let x = 0;
  const label = tail.map((s) => `${STAGE_NAME[s.stage]} ${s.bars} phiên`).join("; ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Dải giai đoạn khung Ngày: ${label}`} data-testid="svg-stage">
      <title>Dải giai đoạn khung Ngày</title>
      {tail.map((s, i) => {
        const w = Math.max(2, (s.bars / total) * W);
        const rect = (
          <g key={`${s.from}-${i}`}>
            <title>{`${STAGE_NAME[s.stage]} · ${dateVi(s.from)} → ${dateVi(s.to)} · ${s.bars} phiên`}</title>
            <rect x={x} y={y} width={w - 1} height={h} fill={STAGE_FILL[s.stage]} fillOpacity={0.55} stroke="var(--q-line-3)" />
            {w > 46 && <text x={x + 4} y={y + 17} fontSize={11} fill="var(--q-text)">{s.stage}</text>}
          </g>
        );
        x += w; return rect;
      })}
      <text x={0} y={52} fontSize={11} fill="var(--q-text-3)">{dateVi(tail[0].from)}</text>
      <text x={W} y={52} fontSize={11} textAnchor="end" fill="var(--q-text-3)">{dateVi(asOf)}</text>
    </svg>
  );
}

/** Thước độ sâu nền 0–70%: vùng sách 10–35% (tr. 255), vạch 50% (engine, nền đầu) và 60% (sách tr. 255). */
export function BaseDepthScaleSvg({ depths }: { depths: { label: string; depthPct: number }[] }) {
  const W = 640, H = 76, x0 = 8, x1 = W - 8, max = 70, sx = (p: number) => x0 + ((Math.min(p, max)) / max) * (x1 - x0);
  const desc = depths.map((d) => `${d.label} sâu ${d.depthPct.toFixed(1)}%`).join("; ") || "chưa có nền";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Thước độ sâu nền. Vùng sách 10–35%. ${desc}`} data-testid="svg-depth">
      <title>Thước độ sâu nền</title>
      <rect x={x0} y={22} width={x1 - x0} height={10} fill="var(--q-surface-3)" stroke="var(--q-line-3)" />
      <rect x={sx(10)} y={22} width={sx(35) - sx(10)} height={10} fill="var(--q-up)" fillOpacity={0.3} />
      {[0, 10, 35, 50, 60, 70].map((t) => (
        <g key={t}><line x1={sx(t)} x2={sx(t)} y1={18} y2={36} stroke="var(--q-line-3)" /><text x={sx(t)} y={50} fontSize={11} textAnchor="middle" fill="var(--q-text-3)">{t}%</text></g>
      ))}
      <line x1={sx(50)} x2={sx(50)} y1={14} y2={36} stroke="var(--q-warn)" strokeWidth={2} />
      <line x1={sx(60)} x2={sx(60)} y1={14} y2={36} stroke="var(--q-down)" strokeWidth={2} />
      <text x={(sx(10) + sx(35)) / 2} y={14} fontSize={11} textAnchor="middle" fill="var(--q-text-2)">vùng sách 10–35%</text>
      {depths.map((d, i) => (
        <g key={d.label}><title>{`${d.label}: sâu ${d.depthPct.toFixed(1)}%`}</title>
          <path d={`M ${sx(d.depthPct)} 20 l -6 -10 h 12 z`} fill="var(--q-text)" /><text x={sx(d.depthPct)} y={72 - (i % 2) * 0} fontSize={11} textAnchor="middle" fill="var(--q-text)">{d.label}</text></g>
      ))}
    </svg>
  );
}
