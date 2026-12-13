// Cycle3D v1.3 — bảng 3D theo trang giao diện mẫu v1.3: quỹ đạo 3D dựng từ chuỗi giá + biểu đồ nến tuần đồng bộ + ô "Tuần đang chọn".
//   X = tuần đã đóng, Y = % giá đóng cửa so MA30 tuần, Z = độ dốc MA30 (%/tuần trên 10 tuần). Mỗi điểm 3D là một nến tuần ở biểu đồ bên cạnh.
//   Tô màu theo đồng thuận hoặc từng trường phái (lịch sử tuần nhân quả của Gateway), hoặc theo vị trí giá khi Gateway chưa gửi lịch sử.
//   Mặt phẳng "giá = MA30", khung hộp có vạch số, bóng trên vách sau (= đường % so MA30), đường gióng từ điểm chọn, đỉnh đáy swing, lần đầu đồng thuận.
// SVG chiếu trực giao (không cần WebGL). Kéo để xoay (điện thoại: vuốt ngang xoay, vuốt dọc vẫn cuộn trang); bấm điểm hoặc nến để chọn tuần;
// phím ← → chọn tuần, Home / End về tuần đầu / mới nhất, [ ] xoay. Mọi trạng thái chỉ MÔ TẢ, không phải tín hiệu mua bán.
import { useEffect, useMemo, useRef, useState } from "react";
import { consensusEvents, swingPivots, type Cycle3DSummaryRow, type StructureView, type Trajectory, type WeekState } from "../../../lib/quant-core/cycle3d";
import { ScenarioPanel, StageTimeline, SubPhasePanel, YZPlane } from "./Cycle3dStructurePanels";
import { C3D_LABEL_VI, C3D_SCHOOL_VI, C3D_STATE_VI, ballotVi } from "./Cycle3dCells";
import {
  COLOR_BY_VI, CYCLE_NEUTRAL, WYCKOFF_VI, ZONE_COLOR, ZONE_VI, wyckoffEvents, QUAD_VI, STAGE_VI, cyclePoints, fmtVi, SUB_VI, TONE_COLOR, TONE_VI, VIEW_H, VIEW_W, defaultColorBy, hasStage, stageTone, dmy, fmtPrice, geometry2d, geometry3d, legendOf, priceChecks, sgnVi, toneAt, toneCoverage,
  type AxisMode, type ColorBy, type ViewMode,
} from "./cycle3dGeometry";

const VOTER_IDS = ["weinstein", "cong0", "wyckoff", "timeCycle"] as const;
const VIEWS: { id: ViewMode; vi: string }[] = [{ id: "3d", vi: "Ba chiều" }, { id: "xy", vi: "Thời gian và vị trí" }, { id: "yz", vi: "Vị trí và động lượng" }];
const AXES: { id: AxisMode; vi: string }[] = [{ id: "gia", vi: "Giá" }, { id: "chuky", vi: "Chu kỳ" }];
const AZ0 = 35, EL0 = 20;
const f = (n: number) => n.toFixed(1);
/** Cỡ chữ thật tối thiểu (px) trên hai hình. SVG co theo bề ngang (khung vẽ 640 đơn vị), nên trên điện thoại chữ 11 đơn vị chỉ còn ~5–6 px:
 *  đo bề ngang thật rồi phóng cỡ chữ lên cho đủ đọc. Máy tính (khung ≥ 640 px) giữ nguyên cỡ gốc. */
const MIN_TEXT_PX = 9.5;
const fsz = (base: number, k: number) => (k > 0 ? Math.max(base, MIN_TEXT_PX / k) : base);
function useViewScale(ref: React.RefObject<SVGSVGElement | null>, ready: boolean): number {
  const [k, setK] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((es) => { const w = es[0]?.contentRect.width ?? 0; if (w > 0) setK(w / VIEW_W); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, ready]); // ready: SVG chỉ có sau khi có điểm (lần đầu có thể render rỗng)
  return k;
}
const BTN = "min-h-[28px] px-2 rounded-full border border-slate-700/60 text-slate-300 hover:text-slate-100";

function Chips<T extends string>({ label, items, value, onPick, testid }: { label: string; items: { id: T; vi: string }[]; value: T; onPick: (v: T) => void; testid: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={label}>
      {items.map((it) => (
        <button key={it.id} type="button" aria-pressed={value === it.id} onClick={() => onPick(it.id)} data-testid={`${testid}-${it.id}`}
          className={`min-h-[28px] px-2.5 rounded-full text-[11px] border ${value === it.id ? "text-slate-100 border-slate-500/70 bg-white/10" : "text-slate-400 border-slate-700/60 hover:text-slate-200"}`}>
          {it.vi}
        </button>
      ))}
    </div>
  );
}

const consensusVi = (w: Pick<WeekState, "label" | "majority"> | undefined) => {
  if (!w) return "Chưa có lịch sử";
  const head = C3D_LABEL_VI[w.label] ?? w.label;
  return w.label.startsWith("DONG_THUAN") && w.majority ? `${head} · ${C3D_STATE_VI[w.majority] ?? w.majority}` : head;
};

export interface Cycle3DCubeProps { trajectory: Trajectory; history?: readonly WeekState[] | null; structure?: StructureView | null; symbol?: string; live?: Cycle3DSummaryRow | null }

export default function Cycle3DCube({ trajectory, history, structure, symbol, live }: Cycle3DCubeProps) {
  const pts = trajectory.points;
  const n = pts.length;
  const byDate = useMemo(() => new Map((history ?? []).map((w) => [w.date, w])), [history]);
  const weekOf = useMemo(() => pts.map((p) => byDate.get(p.date)), [pts, byDate]);
  const hasHistory = weekOf.some(Boolean);
  // Lớp cấu trúc (lõi v1.2) ghép theo ngày tuần: cùng mốc tuần đã đóng với quỹ đạo (Gateway cắt theo trajectory.lastClosed).
  const stByDate = useMemo(() => new Map((structure?.weeks ?? []).map((w) => [w.date, w])), [structure]);
  const stOf = useMemo(() => pts.map((p) => stByDate.get(p.date)), [pts, stByDate]);
  const hasStructure = stOf.some(hasStage);
  const modes = useMemo<ColorBy[]>(() => [...(hasStructure ? (["pha", "phaCon"] as ColorBy[]) : []), ...(hasHistory ? (["cons", ...VOTER_IDS] as ColorBy[]) : []), "q"], [hasHistory, hasStructure]);
  const cov = useMemo(() => toneCoverage(pts, weekOf, modes, stOf), [pts, weekOf, modes, stOf]);
  const auto = defaultColorBy(n, cov, hasHistory, hasStructure);
  const [colorBy, setColorBy] = useState<ColorBy | null>(null);
  const by: ColorBy = colorBy && modes.includes(colorBy) ? colorBy : auto;
  const [view, setView] = useState<ViewMode>("3d");
  // Trục Chu kỳ chỉ có khi có lớp cấu trúc; mặc định vẫn là trục Giá như main.
  const [axisRaw, setAxis] = useState<AxisMode>("gia");
  const axis: AxisMode = hasStructure ? axisRaw : "gia";
  const [az, setAz] = useState(AZ0), [el, setEl] = useState(EL0);
  const [selRaw, setSel] = useState<number | null>(null);
  const sel = selRaw == null ? n - 1 : Math.max(0, Math.min(n - 1, selRaw));
  const drag = useRef<{ x: number; y: number; az: number; el: number; moved: boolean; mouse: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const svg2Ref = useRef<SVGSVGElement | null>(null);
  const k3 = useViewScale(svgRef, n > 0), k2 = useViewScale(svg2Ref, n > 0);

  // Lịch sử tuần cùng thứ tự với điểm quỹ đạo; tuần thiếu lịch sử coi là Thiếu tín hiệu (không đoán) khi tìm lần đầu đồng thuận.
  const hist = useMemo(() => weekOf.map((w, j): WeekState => w ?? { date: pts[j].date, asOf: "", votes: {}, label: "THIEU_TIN_HIEU", majority: null, k: 0, n: 0, flags: [] }), [weekOf, pts]);
  const events = useMemo(() => (hasHistory ? consensusEvents(hist) : []), [hist, hasHistory]);
  const pivots = useMemo(() => swingPivots(pts), [pts]);
  const tones = useMemo(() => pts.map((p, j) => toneAt(p, weekOf[j], by, stOf[j])), [pts, weekOf, by, stOf]);
  // Hệ số phóng chữ của hình 3D (làm tròn 0,1 để ResizeObserver không tính lại hình liên tục): khung hẹp thì nhãn trục gọn hơn.
  const ts3 = Math.round((fsz(11, k3) / 11) * 10) / 10;
  const pts3 = useMemo(() => (axis === "chuky" ? cyclePoints(pts, stOf) : pts), [axis, pts, stOf]);
  const g3 = useMemo(() => geometry3d(pts3, tones, { view, az, el, sel, pivots, events, textScale: ts3, axis }), [pts3, tones, view, az, el, sel, pivots, events, ts3, axis]);
  const wyck = useMemo(() => (hasStructure ? wyckoffEvents(pts, stOf, structure?.zones ?? []) : []), [hasStructure, pts, stOf, structure]);
  const g2 = useMemo(() => geometry2d(pts, tones, { sel, pivots, events, st: stOf, zones: structure?.zones, wyckoff: wyck }), [pts, tones, sel, pivots, events, stOf, structure, wyck]);
  const checks = useMemo(() => priceChecks(pts), [pts]);

  if (!n) return <p className="text-[11px] text-slate-500" data-testid="c3d-cube-empty">Chưa đủ 40 tuần đã đóng để vẽ quỹ đạo (cần MA30 tuần và 10 tuần độ dốc).</p>;

  const cur = pts[sel], w = weekOf[sel], sw = stOf[sel];
  const piv = pivots.find((p) => p.i === sel), ev = events.find((e) => e.i === sel), wev = wyck.filter((e) => e.i === sel);
  const cyc = axis === "chuky";
  const tip = (j: number) => (cyc
    ? `${dmy(pts[j].date)}: đóng ${fmtPrice(pts[j].close)}, cấu trúc ${sgnVi(pts3[j].y, 2)}, động lượng ${sgnVi(pts3[j].z, 2)}`
    : `${dmy(pts[j].date)}: đóng ${fmtPrice(pts[j].close)}, Y ${sgnVi(pts[j].y, 1)}%, Z ${sgnVi(pts[j].z, 2)}%/tuần`);
  const step = (d: number) => setSel(Math.max(0, Math.min(n - 1, sel + d)));
  const rotate = (d: number) => { if (view !== "3d") setView("3d"); setAz((a) => a + d); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
    else if (e.key === "Home") { e.preventDefault(); setSel(0); }
    else if (e.key === "End") { e.preventDefault(); setSel(null); }
    else if (e.key === "[") rotate(-15);
    else if (e.key === "]") rotate(15);
  };
  // Bấm (không kéo) chọn điểm gần nhất trong 28 đơn vị: dễ trúng trên điện thoại hơn vòng tròn nhỏ.
  const pickNearest = (clientX: number, clientY: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    const vx = ((clientX - r.left) / r.width) * VIEW_W, vy = ((clientY - r.top) / r.height) * VIEW_H;
    let best = -1, bd = 28 * 28;
    g3.pts.forEach(([x, y], j) => { const d = (x - vx) ** 2 + (y - vy) ** 2; if (d < bd) { bd = d; best = j; } });
    if (best >= 0) setSel(best);
  };
  const cbItems = modes.map((id) => ({ id, vi: id === "q" ? COLOR_BY_VI[id] : `${COLOR_BY_VI[id]} · ${cov[id]}/${n}` }));
  // Trường phái chưa rõ ở hơn nửa số tuần: lý do đồng thuận hiếm, nêu theo dữ liệu của mã này chứ không nói chung chung.
  const weakVoters = hasHistory ? VOTER_IDS.filter((s) => cov[s] < n / 2).map((s) => C3D_SCHOOL_VI[s] ?? s) : [];
  const allOk = checks.every((c) => c.ok);
  const latest = sel === n - 1;
  const c3 = pts3[sel], c3ok = Number.isFinite(c3.y) && Number.isFinite(c3.z);
  const readout = cyc
    ? `${dmy(cur.date)} · giá ${fmtPrice(cur.close)} · cấu trúc ${c3ok ? sgnVi(c3.y, 2) : "chưa đủ dữ liệu"} · động lượng ${c3ok ? sgnVi(c3.z, 2) : "chưa đủ dữ liệu"}`
    : `${dmy(cur.date)} · giá ${fmtPrice(cur.close)} · Y ${sgnVi(cur.y, 1)}% · Z ${sgnVi(cur.z, 2)}%/tuần`;
  const missing3 = cyc ? g3.ok.filter((v) => !v).length : 0;

  return (
    <div className="space-y-3" data-testid="c3d-cube">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-slate-500">Tô màu theo</span>
          <Chips label="Tô màu quỹ đạo theo" items={cbItems} value={by} onPick={setColorBy} testid="c3d-color" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasStructure && <><span className="text-[11px] text-slate-500">Trục</span><Chips label="Trục của hình 3D" items={AXES} value={axis} onPick={setAxis} testid="c3d-axis" /></>}
          <Chips label="Góc nhìn" items={VIEWS} value={view} onPick={setView} testid="c3d-view" />
        </div>
      </div>
      {cyc && <p className="text-[11px] text-slate-400" data-testid="c3d-axis-note">Trục Chu kỳ: Y là cấu trúc (thứ tự các đường trung bình và vị trí giá so MA150 trong 3 năm), Z là động lượng (giá, sức mạnh so VN-Index và khối lượng trong 6 và 13 tuần), cả hai từ −1 đến 1. Ô vuông giữa là vùng trung tính ±{fmtVi(CYCLE_NEUTRAL, 2)}: điểm trong đó giữ góc cũ; đổi góc phần tư cần 2 tuần liền. Mô tả, chưa kiểm định.{missing3 ? ` ${missing3} tuần đầu chưa đủ lịch sử để tính nên không vẽ.` : ""}</p>}
      {hasStructure && colorBy == null && auto === "pha" && <p className="text-[11px] text-slate-400" data-testid="c3d-pha-note">Màu theo giai đoạn của lớp cấu trúc (giai đoạn 1–4 và 11 pha con, xác nhận sau 2 tuần, chỉ dùng dữ liệu đến tuần đó). Mô tả, chưa kiểm định. Đồng thuận năm trường phái vẫn xem được ở nút "Đồng thuận".</p>}
      {!hasStructure && hasHistory && colorBy == null && auto !== "cons" && <p className="text-[11px] text-slate-400" data-testid="c3d-auto-note">Chỉ {cov.cons}/{n} tuần có đồng thuận (từ 3 phiếu) hoặc lệch ngược, {weakVoters.length ? `vì ${weakVoters.join(" và ")} chưa rõ ở phần lớn các tuần` : "vì các trường phái ít khi cùng hướng"}. Hình đang tô theo {COLOR_BY_VI[auto]} để dễ đọc; bấm "Đồng thuận" để xem màu đồng thuận.</p>}
      {!hasHistory && <p className="text-[11px] text-amber-300/90" data-testid="c3d-no-history">Gateway chưa gửi lịch sử trạng thái tuần nên chỉ tô màu theo vị trí giá. Cập nhật Gateway để tô theo đồng thuận.</p>}

      <div className="grid gap-3 xl:grid-cols-2">
        <figure className="m-0 space-y-2 rounded-lg border border-slate-800/60 bg-q-surface p-2">
          <figcaption className="flex flex-wrap items-baseline justify-between gap-1 text-[11px]">
            <span className="font-semibold text-slate-200">Quỹ đạo 3D dựng từ chuỗi giá</span>
            <span className="text-slate-500">{symbol ? `${symbol} · ` : ""}{n} nến tuần · mỗi điểm là một nến</span>
          </figcaption>
          <svg ref={svgRef} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="block h-auto w-full select-none rounded-md border border-slate-800/40" style={{ touchAction: "pan-y", cursor: view === "3d" ? "grab" : "default" }}
            tabIndex={0} onKeyDown={onKey} role="group" aria-roledescription="biểu đồ 3D" data-testid="c3d-3d"
            aria-label={`Quỹ đạo 3D ${symbol ?? ""} gồm ${n} nến tuần: thời gian, phần trăm giá so MA30 và độ dốc MA30. Tuần đang chọn ${readout}. Phím mũi tên trái phải để đổi tuần.`}
            onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, az, el, moved: false, mouse: e.pointerType === "mouse" }; }}
            onPointerMove={(e) => {
              const d = drag.current; if (!d) return;
              // Chuột đã nhả ở ngoài hình (không có pointerup ở đây): bỏ trạng thái kéo, không xoay khi chỉ rê chuột.
              if (d.mouse && e.buttons === 0) { drag.current = null; return; }
              const dx = e.clientX - d.x, dy = e.clientY - d.y;
              if (!d.moved && Math.hypot(dx, dy) > 5) { d.moved = true; try { (e.currentTarget as Element).setPointerCapture?.(e.pointerId); } catch { /* jsdom */ } }
              if (d.moved && view === "3d") { setAz(d.az + dx * 0.5); if (d.mouse) setEl(Math.max(-10, Math.min(80, d.el - dy * 0.3))); }
            }}
            onPointerUp={(e) => { const d = drag.current; drag.current = null; if (d && !d.moved) pickNearest(e.clientX, e.clientY); }}
            onPointerCancel={() => { drag.current = null; }}>
            {g3.plane && <polygon points={g3.plane} fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" strokeWidth={1} data-testid="c3d-plane" />}
            {g3.planeLabel && <text x={f(g3.planeLabel[0])} y={f(g3.planeLabel[1])} fill="#9aa5ae" fontSize={fsz(11, k3)}>{cyc ? "cấu trúc = 0" : "giá = MA30"}</text>}
            {g3.neutral.map((s, i) => <line key={`nz${i}`} x1={f(s.x1)} y1={f(s.y1)} x2={f(s.x2)} y2={f(s.y2)} stroke="rgba(184,196,255,0.55)" strokeDasharray="3 3" strokeWidth={1} data-testid="c3d-neutral" />)}
            {g3.edges.map((s, i) => <line key={`e${i}`} x1={f(s.x1)} y1={f(s.y1)} x2={f(s.x2)} y2={f(s.y2)} stroke="rgba(255,255,255,0.14)" strokeWidth={1} />)}
            {g3.ticks.map((t, i) => <text key={`t${i}`} x={f(t.x)} y={f(t.y)} fill="#84909a" fontSize={fsz(11, k3)} fontFamily="ui-monospace, monospace" textAnchor={t.anchor}>{t.t}</text>)}
            {g3.axes.map((t, i) => <text key={`a${i}`} x={f(t.x)} y={f(t.y)} fill="#c9d1d8" fontSize={fsz(12, k3)} textAnchor={t.anchor}>{t.t}</text>)}
            {g3.shadow && <path d={g3.shadow} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={1} strokeDasharray="2 3" data-testid="c3d-shadow" />}
            {g3.segs.map((s, i) => <line key={`s${i}`} x1={f(s.x1)} y1={f(s.y1)} x2={f(s.x2)} y2={f(s.y2)} stroke={s.c} strokeWidth={2.4} strokeLinecap="round" data-testid="c3d-seg" />)}
            {g3.marks.map((m, i) => <path key={`m${i}`} d={m.d} fill={m.fill} stroke={m.stroke} strokeWidth={1.2} data-testid="c3d-mark3" />)}
            {g3.drops.map((s, i) => <line key={`d${i}`} x1={f(s.x1)} y1={f(s.y1)} x2={f(s.x2)} y2={f(s.y2)} stroke="#f2f5f7" strokeWidth={1} strokeDasharray="3 3" opacity={0.7} data-testid="c3d-drop" />)}
            {g3.sel && <><circle cx={f(g3.sel[0])} cy={f(g3.sel[1])} r={7} fill="none" stroke="#f2f5f7" strokeWidth={2} data-testid="c3d-cube-sel" /><circle cx={f(g3.sel[0])} cy={f(g3.sel[1])} r={3} fill="#f2f5f7" /></>}
            {g3.pts.map(([x, y], j) => !g3.ok[j] ? null : <circle key={`h${j}`} cx={f(x)} cy={f(y)} r={6} fill="transparent" onClick={() => setSel(j)} data-testid="c3d-hit"><title>{tip(j)}</title></circle>)}
          </svg>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button type="button" className={BTN} onClick={() => rotate(-15)} aria-label="Xoay trái">‹ Xoay</button>
            <button type="button" className={BTN} onClick={() => rotate(15)} aria-label="Xoay phải">Xoay ›</button>
            <button type="button" className={BTN} onClick={() => { setView("3d"); setAz(AZ0); setEl(EL0); }} data-testid="c3d-reset">Đặt lại góc nhìn</button>
            <span className="ml-1 text-slate-500">Màu:</span>
            {legendOf(by).map((l) => <span key={l.tone} className="inline-flex items-center gap-1 text-slate-300" data-testid="c3d-legend"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: TONE_COLOR[l.tone] }} />{l.name}</span>)}
          </div>
        </figure>

        <figure className="m-0 space-y-2 rounded-lg border border-slate-800/60 bg-q-surface p-2">
          <figcaption className="flex flex-wrap items-baseline justify-between gap-1 text-[11px]">
            <span className="font-semibold text-slate-200">Biểu đồ giá tuần đồng bộ</span>
            <span className="text-slate-500">cùng {n} tuần · bấm nến để chọn</span>
          </figcaption>
          <svg ref={svg2Ref} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="block h-auto w-full select-none rounded-md border border-slate-800/40" tabIndex={0} onKeyDown={onKey}
            role="group" aria-roledescription="biểu đồ nến tuần" data-testid="c3d-2d" aria-label={`Biểu đồ giá tuần ${symbol ?? ""}, ${n} nến, MA30 tuần và phần trăm giá so MA30. Tuần đang chọn ${readout}.`}>
            {g2.grid.map((gl, i) => <g key={`g${i}`}><line x1={40} y1={f(gl.y)} x2={590} y2={f(gl.y)} stroke="rgba(255,255,255,0.06)" strokeWidth={1} /><text x={VIEW_W - 2} y={f(gl.y + 3)} textAnchor="end" fill="#84909a" fontSize={fsz(11, k2)} fontFamily="ui-monospace, monospace">{gl.t}</text></g>)}
            {g2.zones.map((z, i) => <g key={`z${i}`} data-testid="c3d-zone"><rect x={f(z.x)} y={f(z.y)} width={f(z.w)} height={f(z.h)} fill={z.c} fillOpacity={0.08} stroke={z.c} strokeOpacity={0.7} strokeDasharray={z.open ? "4 3" : undefined} strokeWidth={1} />
              {z.pivotY != null && <line x1={f(z.x)} y1={f(z.pivotY)} x2={f(z.x + z.w)} y2={f(z.pivotY)} stroke={z.c} strokeDasharray="2 2" strokeWidth={1} />}
              {z.w >= 46 && <text x={f(z.x + 3)} y={f(z.y + 12)} fill={z.c} fontSize={fsz(11, k2)}>{z.t}</text>}</g>)}
            {g2.band.map((b, i) => <rect key={`b${i}`} x={f(b.x)} y={280} width={f(b.w)} height={10} fill={b.c} data-testid="c3d-band" />)}
            <text x={40} y={276} fill="#84909a" fontSize={fsz(11, k2)}>Dải màu: theo {by === "weinstein" || by === "cong0" || by === "wyckoff" ? COLOR_BY_VI[by] : COLOR_BY_VI[by].toLowerCase()}, cùng màu với quỹ đạo 3D</text>
            {g2.stageBand.map((b, i) => <rect key={`gb${i}`} x={f(b.x)} y={293} width={f(b.w)} height={7} fill={b.c} data-testid="c3d-stage-band" />)}
            {g2.stageLabels.map((l, i) => <text key={`gl${i}`} x={f(l.x)} y={309} fill="#c9d1d8" fontSize={fsz(11, k2)} data-testid="c3d-stage-label">{l.t}</text>)}
            {g2.candles.map((c, i) => <g key={`c${i}`}><line x1={f(c.x)} y1={f(c.yh)} x2={f(c.x)} y2={f(c.yl)} stroke={c.c} strokeWidth={1} /><rect x={f(c.bx)} y={f(c.by)} width={f(c.bw)} height={f(c.bh)} fill={c.fill} stroke={c.c} strokeWidth={0.8} data-testid="c3d-candle" /></g>)}
            {g2.close && <path d={g2.close} fill="none" stroke="#c9d1d8" strokeWidth={1.4} data-testid="c3d-close-line" />}
            <path d={g2.ma} fill="none" stroke="#7fb2ff" strokeWidth={1.6} />
            <line x1={40} y1={f(g2.zeroY)} x2={590} y2={f(g2.zeroY)} stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" strokeWidth={1} />
            {g2.pctGrid.map((p, i) => <text key={`p${i}`} x={VIEW_W - 2} y={f(p.y + 3)} textAnchor="end" fill="#84909a" fontSize={fsz(11, k2)} fontFamily="ui-monospace, monospace">{p.t}</text>)}
            <path d={g2.pct} fill="none" stroke="#c9d1d8" strokeWidth={1.4} />
            <text x={40} y={318} fill="#84909a" fontSize={fsz(11, k2)}>{cyc ? "% so với MA30 tuần (trục Y của chế độ Giá)" : "% so với MA30 tuần (trục Y của hình 3D)"}</text>
            {g2.xlab.map((x, i) => <text key={`x${i}`} x={f(x.x)} y={440} fill="#84909a" fontSize={fsz(11, k2)} fontFamily="ui-monospace, monospace" textAnchor="middle">{x.t}</text>)}
            {g2.marks.map((m, i) => <path key={`n${i}`} d={m.d} fill={m.fill} stroke={m.stroke} strokeWidth={1.2} />)}
            {g2.wyckoff.map((e, i) => <text key={`w${i}`} x={f(e.x)} y={f(e.y)} fill="#f2f5f7" fontSize={fsz(11, k2)} fontWeight={600} textAnchor="middle" data-testid="c3d-wyckoff"><title>{WYCKOFF_VI[e.t]}</title>{e.t}</text>)}
            {g2.selX != null && <><line x1={f(g2.selX)} y1={20} x2={f(g2.selX)} y2={420} stroke="#f2f5f7" strokeWidth={1} strokeDasharray="3 3" opacity={0.8} data-testid="c3d-2d-sel" />
              <circle cx={f(g2.selX)} cy={f(g2.selY ?? 0)} r={4} fill="#f2f5f7" /><circle cx={f(g2.selX)} cy={f(g2.selPY ?? 0)} r={3} fill="#f2f5f7" /></>}
            {g2.hits.map((h, j) => <rect key={`r${j}`} x={f(h.x)} y={20} width={f(h.w)} height={400} fill="transparent" onClick={() => setSel(j)} data-testid="c3d-2d-hit"><title>{tip(j)}</title></rect>)}
          </svg>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1"><span className="inline-block h-0.5 w-3.5" style={{ background: "#7fb2ff" }} />MA30 tuần</span>
            <span className="inline-flex items-center gap-1"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1L11 10H1Z" fill="none" stroke="#f2f5f7" strokeWidth={1.2} /></svg>Đỉnh, đáy swing</span>
            {hasStructure && <>
              <span className="inline-flex items-center gap-1"><span className="inline-block h-1.5 w-3.5" style={{ background: TONE_COLOR.GD2 }} />Dải dưới: giai đoạn (luôn theo lớp cấu trúc)</span>
              {(["A", "R", "T", "F"] as const).map((t) => <span key={t} className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-3.5 border" style={{ borderColor: ZONE_COLOR[t], background: `${ZONE_COLOR[t]}22` }} />{ZONE_VI[t]}</span>)}
              <span className="text-slate-400">SC, Spring, SOS, UTAD: sự kiện kiểu Wyckoff</span></>}
            {hasHistory && <><span className="inline-flex items-center gap-1"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1L11 6L6 11L1 6Z" fill="#8ce0cd" /></svg>Lần đầu đồng thuận tăng</span>
              <span className="inline-flex items-center gap-1"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1L11 6L6 11L1 6Z" fill="#e3a493" /></svg>Lần đầu đồng thuận giảm</span></>}
          </div>
          <p className="text-[11px] leading-snug text-slate-500">Đỉnh, đáy swing đánh theo đảo chiều 12% trên giá cao, thấp của nến tuần. Một đỉnh chỉ biết chắc sau khi giá đã rơi đủ 12%, nên đây là mốc đối chiếu, không phải tín hiệu.{hasHistory ? " Hình thoi là tuần đầu tiên có đồng thuận từ 3 phiếu, tính chỉ bằng dữ liệu đến tuần đó." : ""}{g2.hasOhlc ? "" : " Gateway chưa gửi giá mở, cao, thấp nên biểu đồ vẽ đường giá đóng cửa."}{hasStructure ? " Hộp là vùng củng cố từ tuần đầu tới tuần thoát (nét đứt là vùng còn mở), biên giá đóng băng lúc vùng được nhận ra. Nhãn SC, Spring, SOS, UTAD suy từ pha con và vùng, chỉ dùng dữ liệu đến tuần đó; mô tả, chưa kiểm định." : ""}</p>
        </figure>
      </div>

      {hasStructure && structure && (
        <div className="grid gap-3 md:grid-cols-2" data-testid="c3d-structure">
          <YZPlane weeks={stOf} sel={sel} />
          <SubPhasePanel structure={structure} />
          <StageTimeline weeks={stOf} dates={pts.map((p) => p.date)} />
          <ScenarioPanel structure={structure} />
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        <section className="space-y-1.5 rounded-lg border border-slate-800/60 bg-q-surface p-2 text-[11px]" aria-label="Tuần đang chọn" data-testid="c3d-week">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="font-semibold text-slate-200">Tuần đang chọn</span>
            <div className="flex gap-1">
              <button type="button" className={BTN} onClick={() => step(-1)} aria-label="Tuần trước">‹</button>
              <button type="button" className={BTN} onClick={() => step(1)} aria-label="Tuần sau">›</button>
              <button type="button" className={BTN} onClick={() => setSel(null)}>Tuần mới nhất</button>
            </div>
          </div>
          <p className="text-slate-100" aria-live="polite" data-testid="c3d-week-date">Tuần kết thúc {dmy(cur.date)}{latest ? " · tuần mới nhất" : ` · cách tuần mới nhất ${n - 1 - sel} tuần`}</p>
          <span className="sr-only" data-testid="c3d-cube-readout">{readout}</span>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono">
            <dt className="text-slate-500">Mở · Cao</dt><dd className="text-slate-200">{fmtPrice(cur.open)} · {fmtPrice(cur.high)}</dd>
            <dt className="text-slate-500">Thấp · Đóng</dt><dd className="text-slate-200">{fmtPrice(cur.low)} · {fmtPrice(cur.close)}</dd>
            <dt className="text-slate-500">MA30 tuần</dt><dd className="text-slate-200">{fmtPrice(cur.ma30)}</dd>
            <dt className="text-slate-500">Y · % so MA30</dt><dd className="text-slate-200" data-testid="c3d-y">{sgnVi(cur.y, 2)}%</dd>
            <dt className="text-slate-500">Z · dốc MA30</dt><dd className="text-slate-200" data-testid="c3d-z">{sgnVi(cur.z, 2)}%/tuần</dd>
            <dt className="text-slate-500">Vị trí giá</dt><dd style={{ color: TONE_COLOR[cur.q] }}>{TONE_VI[cur.q]}</dd>
          </dl>
          {hasStructure && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono" data-testid="c3d-week-cycle">
              <dt className="text-slate-500">Cấu trúc</dt><dd className="text-slate-200">{sw?.y != null ? sgnVi(sw.y, 2) : "chưa đủ dữ liệu"}</dd>
              <dt className="text-slate-500">Động lượng</dt><dd className="text-slate-200">{sw?.z != null ? sgnVi(sw.z, 2) : "chưa đủ dữ liệu"}</dd>
              <dt className="text-slate-500">Góc phần tư</dt><dd className="text-slate-200" data-testid="c3d-week-quad">{sw && sw.quad >= 1 && sw.quad <= 4 ? `${sw.quad} · ${QUAD_VI[sw.quad as 1 | 2 | 3 | 4]}` : "chưa xác nhận"}{sw && sw.quadRaw !== sw.quad && sw.quadRaw >= 1 ? <span className="text-slate-500"> · đang hướng sang góc {sw.quadRaw}, chờ xác nhận</span> : null}</dd>
            </dl>
          )}
          {hasStructure && (
            <p className="text-slate-300" data-testid="c3d-week-stage">Giai đoạn: <span className="font-semibold" style={{ color: TONE_COLOR[stageTone(sw)] }}>{STAGE_VI[stageTone(sw)]}</span>
              {hasStage(sw) && sw.sub ? <> · pha con <span className="font-semibold" style={{ color: TONE_COLOR[sw.sub] }}>{sw.sub} {SUB_VI[sw.sub]}</span> (độ tin {Math.round(sw.conf * 100)}%)</> : hasStage(sw) ? " · chưa khớp pha con nào" : ""}
              {hasStage(sw) && sw.sub && sw.flags.includes("fallback") ? <span className="text-slate-400"> · chưa khớp đủ, đây là pha con gần nhất</span> : null}
              {hasStage(sw) && sw.age > 0 ? <span className="text-slate-400"> · tuần thứ {sw.age} trong giai đoạn</span> : null}</p>
          )}
          {wev.length > 0 && (
            <p className="text-slate-300" data-testid="c3d-week-wyckoff">{wev.map((e) => WYCKOFF_VI[e.kind]).join(". ")}.</p>
          )}
          {hasHistory && (
            <>
              <div className="flex flex-wrap gap-1" data-testid="c3d-week-votes">
                {VOTER_IDS.map((s) => { const st = w?.votes?.[s] ?? "KHONG_RO"; return (
                  <span key={s} className="rounded-full border px-1.5 py-0.5" style={{ borderColor: `${TONE_COLOR[st]}66`, color: st === "KHONG_RO" ? "#9aa5ae" : TONE_COLOR[st] }}>
                    {C3D_SCHOOL_VI[s] ?? s}: {TONE_VI[st]}
                  </span>); })}
              </div>
              <p className="text-slate-300">Đồng thuận tuần này: <span className="font-semibold" data-testid="c3d-week-cons">{consensusVi(w)}</span>{w ? ` (${ballotVi(w.k, w.n)})` : ""}</p>
              {latest && live && live.nhan !== w?.label && <p className="text-slate-400" data-testid="c3d-week-live">Tính đến phiên {live.asOf ? dmy(live.asOf) : "mới nhất"}: {C3D_LABEL_VI[live.nhan] ?? live.nhan}{live.nhan.startsWith("DONG_THUAN") && live.da_so ? ` · ${C3D_STATE_VI[live.da_so] ?? live.da_so}` : ""}. Màu của tuần tính ở phiên đầu tiên sau khi tuần đóng.</p>}
            </>
          )}
          <p className="text-slate-500 leading-snug">{piv ? `Tuần này là ${piv.t === "H" ? "đỉnh" : "đáy"} swing, xác nhận ${piv.conf - piv.i} tuần sau. ` : ""}{ev ? `Tuần đầu có đồng thuận ${ev.t === "TANG" ? "tăng" : "giảm"}. ` : ""}{cyc ? "Ở trục Chu kỳ, điểm 3D của tuần này là vị trí tuần trên trục X, Cấu trúc và Động lượng ở trên." : "Điểm 3D của tuần này là đúng ba con số: vị trí tuần trên trục X, Y và Z ở trên."}</p>
        </section>

        <section className="space-y-1.5 rounded-lg border border-slate-800/60 bg-q-surface p-2 text-[11px]" aria-label="Kiểm tra khớp giá" data-testid="c3d-checks">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-200">Kiểm tra khớp giá</span>
            <span className={`rounded-full border px-1.5 py-0.5 ${allOk ? "border-emerald-400/40 text-emerald-300" : "border-rose-400/40 text-rose-300"}`} data-testid="c3d-checks-badge">{allOk ? "Khớp giá" : "Có lệch"}</span>
          </div>
          <table className="w-full text-left">
            <tbody>
              {checks.map((c) => (
                <tr key={c.name} className="border-t border-slate-800/40">
                  <td className="py-0.5 text-slate-400">{c.name}</td>
                  <td className="py-0.5 font-mono text-slate-200">{c.val}</td>
                  <td className={`py-0.5 ${c.ok ? "text-emerald-300" : "text-rose-300"}`}>{c.ok ? "Đạt" : "Không đạt"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-slate-500 leading-snug">X là thời gian, mỗi nấc một tuần. Y là phần trăm giá đóng cửa so với MA30 tuần. Z là độ dốc MA30, phần trăm mỗi tuần trên 10 tuần. Không làm mượt thêm, không ép về −1 đến 1. Bóng mờ trên vách sau chính là đường % so MA30 ở biểu đồ giá.{hasHistory ? " Màu từng tuần tính chỉ bằng dữ liệu đến tuần đó, nên không đổi khi có dữ liệu mới." : ""}</p>
          <p className="text-slate-500">Phím: ← → đổi tuần · Home, End về tuần đầu, mới nhất · [ ] xoay. Điện thoại: vuốt ngang trên hình 3D để xoay, vuốt dọc để cuộn trang.</p>
        </section>
      </div>
    </div>
  );
}
