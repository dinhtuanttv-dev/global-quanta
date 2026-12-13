// Cycle3D · lớp cấu trúc (lõi v1.2): mặt phẳng Y–Z có bốn góc phần tư và vệt 26 tuần, bảng điều kiện pha con của tuần đã đóng cuối,
// và kịch bản ba nhánh có giá kích hoạt, giá vô hiệu. Tất cả là MÔ TẢ, chưa kiểm định: không hiện xác suất, không phải khuyến nghị.
// Chỉ hiện khi Gateway gửi `structure` (FEATURE_CYCLE3D_PHA).
import type { StructureView, StructureWeek } from "../../../lib/quant-core/cycle3d";
import { CYCLE_NEUTRAL, QUAD_VI, STAGE_VI, SUB_VI, TONE_COLOR, dmy, fmtPrice, sgnVi, stageRuns, stageTone, type StageTone } from "./cycle3dGeometry";

export const TRAIL_WEEKS = 26;
const W = 320, H = 320, PAD = 34;
const QUAD_FILL: Record<1 | 2 | 3 | 4, string> = { 1: "rgba(96,165,250,0.07)", 2: "rgba(52,211,153,0.07)", 3: "rgba(251,191,36,0.07)", 4: "rgba(248,113,113,0.07)" };
const QUAD_NAME: Record<1 | 2 | 3 | 4, string> = { 1: "Cải thiện", 2: "Dẫn dắt", 3: "Suy yếu", 4: "Tụt hậu" };

/** Vệt Y–Z: tối đa `n` tuần kết thúc ở tuần đang chọn, bỏ tuần thiếu Y hoặc Z. Thuần, để test. */
export function trailPoints(weeks: readonly (StructureWeek | undefined)[], sel: number, n = TRAIL_WEEKS): { j: number; y: number; z: number; w: StructureWeek }[] {
  const out: { j: number; y: number; z: number; w: StructureWeek }[] = [];
  for (let j = Math.max(0, sel - n + 1); j <= sel && j < weeks.length; j++) { const w = weeks[j]; if (w && w.y != null && w.z != null) out.push({ j, y: w.y, z: w.z, w }); }
  return out;
}

export function YZPlane({ weeks, sel }: { weeks: readonly (StructureWeek | undefined)[]; sel: number }) {
  const tr = trailPoints(weeks, sel);
  const sx = (v: number) => PAD + ((Math.max(-1, Math.min(1, v)) + 1) / 2) * (W - 2 * PAD);
  const sy = (v: number) => H - PAD - ((Math.max(-1, Math.min(1, v)) + 1) / 2) * (H - 2 * PAD);
  const mx = sx(0), my = sy(0), a = CYCLE_NEUTRAL, last = tr[tr.length - 1];
  const quads: { q: 1 | 2 | 3 | 4; x: number; y: number; w: number; h: number; lx: number; ly: number; anchor: "start" | "end" }[] = [
    { q: 1, x: PAD, y: PAD, w: mx - PAD, h: my - PAD, lx: PAD + 4, ly: PAD + 14, anchor: "start" },
    { q: 2, x: mx, y: PAD, w: W - PAD - mx, h: my - PAD, lx: W - PAD - 4, ly: PAD + 14, anchor: "end" },
    { q: 3, x: mx, y: my, w: W - PAD - mx, h: H - PAD - my, lx: W - PAD - 4, ly: H - PAD - 6, anchor: "end" },
    { q: 4, x: PAD, y: my, w: mx - PAD, h: H - PAD - my, lx: PAD + 4, ly: H - PAD - 6, anchor: "start" },
  ];
  return (
    <figure className="m-0 space-y-1.5 rounded-lg border border-slate-800/60 bg-q-surface p-2 text-[11px]" data-testid="c3d-yz">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-1">
        <span className="font-semibold text-slate-200">Mặt phẳng cấu trúc và động lượng</span>
        <span className="text-slate-500">vệt {tr.length} tuần tới {last ? dmy(last.w.date) : "—"}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full max-w-[360px] rounded-md border border-slate-800/40" role="img"
        aria-label={`Mặt phẳng Y cấu trúc, Z động lượng, ${tr.length} tuần.${last ? ` Tuần cuối: cấu trúc ${sgnVi(last.y, 2)}, động lượng ${sgnVi(last.z, 2)}.` : ""}`}>
        {quads.map((q) => <g key={q.q}><rect x={q.x} y={q.y} width={q.w} height={q.h} fill={QUAD_FILL[q.q]} /><text x={q.lx} y={q.ly} fill="#9aa5ae" fontSize={11} textAnchor={q.anchor}>{q.q} · {QUAD_NAME[q.q]}</text></g>)}
        <line x1={PAD} y1={my} x2={W - PAD} y2={my} stroke="rgba(255,255,255,0.22)" strokeWidth={1} />
        <line x1={mx} y1={PAD} x2={mx} y2={H - PAD} stroke="rgba(255,255,255,0.22)" strokeWidth={1} />
        <rect x={sx(-a)} y={sy(a)} width={sx(a) - sx(-a)} height={sy(-a) - sy(a)} fill="none" stroke="rgba(184,196,255,0.55)" strokeDasharray="3 3" data-testid="c3d-yz-neutral" />
        <text x={W / 2} y={H - 8} fill="#c9d1d8" fontSize={11} textAnchor="middle">Y · cấu trúc →</text>
        <text x={12} y={H / 2} fill="#c9d1d8" fontSize={11} textAnchor="middle" transform={`rotate(-90 12 ${H / 2})`}>Z · động lượng →</text>
        {[-1, 1].map((v) => <text key={`x${v}`} x={sx(v)} y={H - PAD + 13} fill="#84909a" fontSize={11} textAnchor="middle">{sgnVi(v, 0)}</text>)}
        {tr.slice(1).map((p, k) => <line key={`l${k}`} x1={sx(tr[k].y)} y1={sy(tr[k].z)} x2={sx(p.y)} y2={sy(p.z)} stroke={TONE_COLOR[stageTone(p.w)]} strokeWidth={1.6} opacity={0.35 + (0.65 * (k + 1)) / tr.length} />)}
        {tr.map((p, k) => <circle key={`p${k}`} cx={sx(p.y)} cy={sy(p.z)} r={p === last ? 5.5 : 2.4} fill={TONE_COLOR[stageTone(p.w)]} stroke={p === last ? "#f2f5f7" : "none"} strokeWidth={1.5} data-testid="c3d-yz-pt"><title>{`${dmy(p.w.date)}: ${STAGE_VI[stageTone(p.w)]}, cấu trúc ${sgnVi(p.y, 2)}, động lượng ${sgnVi(p.z, 2)}`}</title></circle>)}
      </svg>
      <p className="leading-snug text-slate-500">Bốn góc kiểu RRG. Điểm trong ô trung tính ±0,15 giữ góc cũ; đổi góc cần 2 tuần liền. Vệt đậm dần về tuần gần nhất, màu theo giai đoạn.{last && last.w.quad >= 1 ? ` Góc đã xác nhận: ${QUAD_VI[last.w.quad as 1 | 2 | 3 | 4]}.` : ""}</p>
    </figure>
  );
}

export function SubPhasePanel({ structure }: { structure: StructureView }) {
  const l = structure.latest;
  if (!l) return null;
  const ok = l.checks.filter((c) => c.ok).length;
  const stage = l.stage === 1 || l.stage === 2 || l.stage === 3 || l.stage === 4 ? (`GD${l.stage}` as const) : "GD0";
  return (
    <section className="space-y-1.5 rounded-lg border border-slate-800/60 bg-q-surface p-2 text-[11px]" aria-label="Pha con và điều kiện" data-testid="c3d-sub">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <span className="font-semibold text-slate-200">Pha con tuần {dmy(l.date)}</span>
        <span className="rounded-full border border-slate-700/60 px-1.5 py-0.5 text-slate-400">Mô tả, chưa kiểm định</span>
      </div>
      <p className="text-slate-200"><span style={{ color: TONE_COLOR[stage] }}>{STAGE_VI[stage]}</span>
        {l.sub ? <> · <span className="font-semibold" style={{ color: TONE_COLOR[l.sub] }}>{l.sub} {SUB_VI[l.sub]}</span></> : null}
        {l.age > 0 ? <span className="text-slate-400"> · tuần thứ {l.age} trong giai đoạn</span> : null}</p>
      {l.sub && l.checks.length > 0 && (
        <>
          <p className="text-slate-400" data-testid="c3d-sub-score">Đạt {ok}/{l.checks.length} điều kiện của {l.sub}{ok < l.checks.length ? ", nên đây là pha con gần nhất chứ chưa khớp đủ" : ""}.</p>
          <ul className="space-y-0.5">
            {l.checks.map((c) => (
              <li key={c.name} className="flex items-start gap-1.5" data-testid="c3d-sub-check">
                <span aria-hidden="true" className={c.ok ? "text-emerald-300" : "text-rose-300"}>{c.ok ? "✓" : "✗"}</span>
                <span className={c.ok ? "text-slate-300" : "text-slate-400"}>{c.name}<span className="sr-only">{c.ok ? ": đạt" : ": chưa đạt"}</span></span>
              </li>
            ))}
          </ul>
        </>
      )}
      {!l.sub && <p className="text-slate-400">Chưa đủ dữ liệu để chọn pha con.</p>}
      <p className="leading-snug text-slate-500">Điều kiện không đánh giá được (ví dụ thiếu RS khi chưa có VN-Index) được bỏ khỏi cả tử và mẫu. Giai đoạn đổi sau 2 tuần liền; giai đoạn 4 không nhảy thẳng sang 2.</p>
    </section>
  );
}

const KIND_VI = { forward: "Đi tiếp", extend: "Kéo dài", reverse: "Đảo chiều" } as const;

export function ScenarioPanel({ structure }: { structure: StructureView }) {
  const sc = structure.scenario;
  return (
    <section className="space-y-1.5 rounded-lg border border-slate-800/60 bg-q-surface p-2 text-[11px]" aria-label="Kịch bản" data-testid="c3d-scenario">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <span className="font-semibold text-slate-200">Kịch bản ba nhánh</span>
        <span className="rounded-full border border-slate-700/60 px-1.5 py-0.5 text-slate-400">Mô tả, chưa kiểm định</span>
      </div>
      {!sc ? <p className="text-slate-400" data-testid="c3d-scenario-none">Tuần đã đóng cuối không ở trong vùng củng cố nào đang mở, nên chưa có kịch bản.</p> : (
        <>
          <p className="text-slate-300">Mốc: {sc.checkpoint}</p>
          <ol className="space-y-1.5">
            {sc.branches.map((b) => (
              <li key={b.name} className="rounded-md border border-slate-800/60 p-1.5" data-testid="c3d-branch">
                <p className="text-slate-200"><span className="text-slate-500">{KIND_VI[b.kind]} · </span><span className="font-semibold">{b.name}</span> <span className="text-slate-500">({b.transition})</span></p>
                {b.trigger.length > 0 && <p className="text-slate-400">Kích hoạt khi: {b.trigger.join("; ")}{b.triggerPrice != null && Number.isFinite(b.triggerPrice) ? ` · mức ${fmtPrice(b.triggerPrice)}` : ""}</p>}
                {b.invalidation.length > 0 && <p className="text-slate-400">Vô hiệu khi: {b.invalidation.join("; ")}{b.invalidationPrice != null && Number.isFinite(b.invalidationPrice) ? ` · mức ${fmtPrice(b.invalidationPrice)}` : ""}</p>}
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="leading-snug text-slate-500">Ba nhánh là các khả năng theo cấu trúc, không có xác suất cho tới khi mô hình kết cục được kiểm định. Không phải khuyến nghị mua bán, không phải thời điểm chính xác.</p>
    </section>
  );
}


export interface StageSpan { tone: StageTone; weeks: number; from: string | null; to: string; ongoing: boolean; beforeWindow: boolean }

/** Thời gian từng giai đoạn trong cửa sổ, mới nhất trước. Số tuần lấy từ tuổi giai đoạn của lõi (tính trên toàn bộ lịch sử đã nạp),
 *  nên một giai đoạn bắt đầu trước cửa sổ vẫn có độ dài thật. Bỏ đoạn khởi động (GĐ0). */
export function stageSpans(weeks: readonly (StructureWeek | undefined)[], dates: readonly string[], max = 6): StageSpan[] {
  const runs = stageRuns(weeks).filter((r) => r.tone !== "GD0");
  return runs.slice(-max).reverse().map((r) => {
    const age = weeks[r.i1]?.age ?? r.i1 - r.i0 + 1, start = r.i1 - age + 1;
    return { tone: r.tone, weeks: age, from: start >= 0 ? dates[start] ?? null : null, to: dates[r.i1], ongoing: r.i1 === weeks.length - 1, beforeWindow: start < 0 };
  });
}

export function StageTimeline({ weeks, dates }: { weeks: readonly (StructureWeek | undefined)[]; dates: readonly string[] }) {
  const spans = stageSpans(weeks, dates);
  if (!spans.length) return null;
  return (
    <section className="space-y-1.5 rounded-lg border border-slate-800/60 bg-q-surface p-2 text-[11px]" aria-label="Thời gian các giai đoạn" data-testid="c3d-timeline">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <span className="font-semibold text-slate-200">Thời gian các giai đoạn</span>
        <span className="rounded-full border border-slate-700/60 px-1.5 py-0.5 text-slate-400">Mô tả, chưa kiểm định</span>
      </div>
      <ul className="space-y-0.5">
        {spans.map((sp) => (
          <li key={`${sp.tone}-${sp.to}`} className="flex flex-wrap items-baseline gap-x-1.5" data-testid="c3d-span">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: TONE_COLOR[sp.tone] }} aria-hidden="true" />
            <span className="text-slate-200">{STAGE_VI[sp.tone]}</span>
            <span className="font-mono text-slate-300">{sp.weeks} tuần</span>
            <span className="text-slate-500">{sp.beforeWindow ? `bắt đầu trước ${dmy(dates[0])}` : sp.from ? `từ ${dmy(sp.from)}` : ""}{sp.ongoing ? ", đang diễn ra" : ` đến ${dmy(sp.to)}`}</span>
          </li>
        ))}
      </ul>
      <p className="leading-snug text-slate-500">Độ dài tính bằng tuần đã đóng, kể cả phần trước cửa sổ 104 tuần. Đây là thời gian đã qua; cửa sổ thời gian dự kiến chỉ hiện khi giả thuyết thời gian đã kiểm định.</p>
    </section>
  );
}
