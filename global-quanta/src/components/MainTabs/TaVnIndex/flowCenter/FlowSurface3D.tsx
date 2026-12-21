// T-102 — bề mặt 3D tương tác (canvas 2D) cho Trung tâm Dòng tiền v3. Hai chế độ: biến động thực hiện / khối lượng theo giá.
// Mô tả mức dao động / phân bổ KL đã xảy ra, KHÔNG phải độ biến động ngụ ý. Màu lấy từ token --q-* lúc mount (không mã màu cứng).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_ROT, clamp, type Rot } from "../../../../lib/kqkd/canvas3d";
import { meshOf, paintSurface, pickCell, SURFACE_STEPS, type Mesh, type SurfaceColors } from "../../../../lib/flow-center/surfaceRenderer";
import type { SurfaceGrid, SurfaceMode, SurfaceSummary } from "../../../../lib/flow-center/types";
import { MissingNote, SmallTable, dateVi, numVi } from "../shared/analysisUi";

const MODES: { id: SurfaceMode; label: string }[] = [{ id: "rv", label: "Biến động thực hiện" }, { id: "volume", label: "Khối lượng theo giá" }];
// Thang 6 bậc theo chế độ. Biến động: xám → vàng cảnh báo (vàng/đỏ chỉ dùng cho mức cao). Khối lượng: xám → nhấn. KHÔNG dùng xanh lá/đỏ vì đó là màu tăng/giảm.
const STEP_TOKENS: Record<SurfaceMode, string[]> = {
  rv: ["--q-surface-3", "--q-line-3", "--q-text-4", "--q-text-3", "--q-warn", "--q-critical"],
  volume: ["--q-surface-3", "--q-accent-soft", "--q-accent-line", "--q-accent", "--q-accent-strong", "--q-text"],
};
const ZOOM_MIN = 0.8, ZOOM_MAX = 3.4, ZOOM_START = 1.7;
const START_ROT: Rot = { ...DEFAULT_ROT, zoom: ZOOM_START };

export interface FlowSurface3DProps {
  grid: SurfaceGrid | null;
  summaryOf: (xi: number) => SurfaceSummary | null;
  mode: SurfaceMode;
  onMode: (m: SurfaceMode) => void;
  loading?: boolean;
  error?: string | null;
}

function readColors(el: HTMLElement, mode: SurfaceMode): SurfaceColors {
  const cs = getComputedStyle(el), tok = (n: string) => cs.getPropertyValue(n).trim() || "currentColor";
  return { steps: STEP_TOKENS[mode].slice(0, SURFACE_STEPS).map(tok), line: tok("--q-bg"), text: tok("--q-text-2"), axis: tok("--q-line-3"), highlight: tok("--q-accent") };
}
const fmtV = (v: number | null, unit: string) => (v === null ? "—" : `${numVi(v, unit === "ATR" ? 2 : 1)} ${unit}`);

export default function FlowSurface3D({ grid, summaryOf, mode, onMode, loading = false, error = null }: FlowSurface3DProps) {
  const wrap = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const rot = useRef<Rot>({ ...START_ROT });
  const mesh = useRef<Mesh | null>(null);
  const colors = useRef<SurfaceColors | null>(null);
  const raf = useRef(0);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [size, setSize] = useState({ W: 640, H: 280 });
  const [pinned, setPinned] = useState<{ xi: number; yi: number } | null>(null);
  const [hover, setHover] = useState<{ xi: number; yi: number } | null>(null);

  useEffect(() => {
    const el = wrap.current; if (!el) return;
    colors.current = readColors(el, mode);
    const apply = () => { const W = Math.max(240, Math.floor(el.clientWidth)); setSize({ W, H: W < 480 ? 240 : clamp(Math.round(W * 0.45), 260, 420) }); };
    apply();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(apply); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draw = useCallback(() => {
    const cv = canvas.current, g = grid, c = colors.current; if (!cv || !g || !c) return;
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    if (cv.width !== Math.round(size.W * dpr) || cv.height !== Math.round(size.H * dpr)) { cv.width = Math.round(size.W * dpr); cv.height = Math.round(size.H * dpr); }
    const ctx = cv.getContext("2d"); if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, size.W, size.H);
    mesh.current = meshOf(g, rot.current, size);
    paintSurface(ctx, mesh.current, c, hover ?? pinned, g);
  }, [grid, size, hover, pinned]);
  const redraw = useCallback(() => { if (raf.current) return; raf.current = requestAnimationFrame(() => { raf.current = 0; draw(); }); }, [draw]);
  useEffect(() => { draw(); return () => { if (raf.current) { cancelAnimationFrame(raf.current); raf.current = 0; } }; }, [draw]);
  useEffect(() => { setPinned(null); setHover(null); }, [grid]);
  useEffect(() => { if (wrap.current) { colors.current = readColors(wrap.current, mode); draw(); } }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => { rot.current = { ...START_ROT }; redraw(); };
  const zoomBy = (f: number) => { rot.current = { ...rot.current, zoom: clamp(rot.current.zoom * f, ZOOM_MIN, ZOOM_MAX) }; redraw(); };
  const rotateBy = (dy: number, dp: number) => { rot.current = { ...rot.current, yaw: rot.current.yaw + dy, pitch: clamp(rot.current.pitch + dp, -1.3, -0.05) }; redraw(); };

  useEffect(() => { // bánh xe + Ctrl/Meta để thu phóng (không cướp cuộn trang)
    const el = canvas.current; if (!el) return;
    const wheel = (e: WheelEvent) => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const at = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * size.W, y: ((e.clientY - r.top) / r.height) * size.H }; };
  const onDown = (e: React.PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY, moved: false }; canvas.current?.setPointerCapture?.(e.pointerId); };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) { const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true; if (d.moved) { d.x = e.clientX; d.y = e.clientY; rotateBy(dx * 0.01, dy * 0.006); } return; }
    if (!mesh.current) return;
    const p = at(e), hit = pickCell(mesh.current.quads, p.x, p.y);
    setHover((h) => (h?.xi === hit?.xi && h?.yi === hit?.yi ? h : hit));
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null;
    if (d && !d.moved && mesh.current) { const p = at(e), hit = pickCell(mesh.current.quads, p.x, p.y); setPinned(hit); }
  };
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key; let used = true;
    if (k === "ArrowLeft") rotateBy(-0.08, 0); else if (k === "ArrowRight") rotateBy(0.08, 0); else if (k === "ArrowUp") rotateBy(0, -0.06); else if (k === "ArrowDown") rotateBy(0, 0.06);
    else if (k === "+" || k === "=") zoomBy(1.1); else if (k === "-") zoomBy(1 / 1.1); else if (k === "0") reset(); else used = false;
    if (used) e.preventDefault();
  };

  const cell = hover ?? pinned;
  const col = cell ? cell.xi : grid ? grid.xs.length - 1 : -1;
  const summary = useMemo(() => (grid && col >= 0 ? summaryOf(col) : null), [grid, col, summaryOf]);
  const tip = grid && cell ? { date: grid.xs[cell.xi], row: grid.yLabels[cell.yi], v: grid.z[cell.yi]?.[cell.xi] ?? null } : null;
  const tableCols = grid ? Math.min(10, grid.xs.length) : 0;
  const lastCols = grid ? grid.xs.slice(-tableCols) : [];

  return (
    <div className="fc3-surface" ref={wrap} data-testid="fc3-surface">
      <div className="ew2-actions" role="group" aria-label="Điều khiển bề mặt 3D">
        <span className="ew2-views" role="radiogroup" aria-label="Chế độ bề mặt">
          {MODES.map((m) => <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className="ew2-view" data-testid={`fc3-mode-${m.id}`} onClick={() => onMode(m.id)}>{m.label}</button>)}
        </span>
        <button type="button" className="ew2-btn" onClick={() => zoomBy(1.1)} aria-label="Phóng to" data-testid="fc3-zoom-in">+</button>
        <button type="button" className="ew2-btn" onClick={() => zoomBy(1 / 1.1)} aria-label="Thu nhỏ" data-testid="fc3-zoom-out">−</button>
        <button type="button" className="ew2-btn" onClick={reset} data-testid="fc3-reset">Đặt lại</button>
      </div>
      {loading ? <MissingNote>Đang dựng bề mặt…</MissingNote> : error ? <MissingNote>{error}</MissingNote> : !grid || grid.xs.length === 0 || grid.z.every((row) => row.every((v) => v === null)) ? <MissingNote>Chưa đủ nến Ngày liên tục để dựng bề mặt (RV5 cần 6 nến, RV20 cần 21, RV120 cần 121).</MissingNote> : (
        <>
          <div className="fc3-summary" data-testid="fc3-summary" aria-live="polite">
            <span className="ew2-dim">{summary?.date ? dateVi(summary.date) : "—"}</span>
            {summary?.items.map((it) => <span key={it.id} className="fc3-stat" title={it.hint}><span className="ew2-dim">{it.label}</span> <b>{fmtV(it.value, it.unit)}</b></span>)}
          </div>
          <canvas ref={canvas} className="fc3-canvas" style={{ width: "100%", height: size.H }} tabIndex={0} role="img" data-testid="fc3-canvas"
            aria-label={`Bề mặt ${mode === "rv" ? "biến động thực hiện" : "khối lượng theo giá"}: ${grid.xs.length} ngày × ${grid.ys.length} hàng. Kéo để xoay, phím mũi tên xoay, + và − thu phóng, 0 đặt lại.`}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={() => { setHover(null); drag.current = null; }} onKeyDown={onKey} />
          <p className="fc3-tip" data-testid="fc3-tip" aria-live="polite">{tip ? `${dateVi(tip.date)} · ${tip.row}: ${tip.v === null ? "thiếu dữ liệu" : `${numVi(tip.v, 1)} ${grid.unit}`}` : "Rê chuột hoặc chạm vào bề mặt để xem giá trị; bấm để ghim cột."}</p>
          <div className="fc3-legend" aria-label={`Thang màu ${numVi(grid.zMin, 1)} đến ${numVi(grid.zMax, 1)} ${grid.unit}`}>
            <span className="ew2-dim">{numVi(grid.zMin, 1)}</span>
            {STEP_TOKENS[mode].slice(0, SURFACE_STEPS).map((t) => <i key={t} className="fc3-swatch" style={{ background: `var(${t})` }} />)}
            <span className="ew2-dim">{numVi(grid.zMax, 1)} {grid.unit}</span>
          </div>
          <p className="ew2-dim" data-testid="fc3-note">{grid.note}{grid.missing ? ` Ô thiếu dữ liệu: ${grid.missing} (không tô, không nội suy).` : ""}</p>
          <details className="ew2-details"><summary>Bảng số {tableCols} cột cuối (thay thế cho bàn phím và trình đọc màn hình)</summary>
            <SmallTable caption={`Giá trị bề mặt (${grid.unit}) ${tableCols} ngày cuối`} headings={["Hàng", ...lastCols.map(dateVi)]} testId="fc3-table">
              {grid.ys.map((_, yi) => <tr key={yi}><th scope="row">{grid.yLabels[yi]}</th>{lastCols.map((d, k) => { const v = grid.z[yi][grid.xs.length - tableCols + k]; return <td key={d}>{v === null ? "—" : numVi(v, 1)}</td>; })}</tr>)}
            </SmallTable>
          </details>
        </>
      )}
    </div>
  );
}
