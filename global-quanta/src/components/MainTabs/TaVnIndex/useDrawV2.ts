// T-249 — nối bộ thao tác vẽ mới (lib/draw2) vào khung chart: sự kiện con trỏ, phím, lớp vẽ nét trắng. Tắt cờ -> hook không làm gì.
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { futureDates } from "../../../lib/ta-command-center/chart/futureDates";
import { DrawEngine, clicksOf, toolName, type PointerIn, type V2Tool } from "../../../lib/ta-command-center/draw2/engine";
import { buildDrawScene } from "../../../lib/ta-command-center/draw2/scene";
import { nextSnap, type SnapBar, type SnapMode } from "../../../lib/ta-command-center/draw2/snap";
import type { DomainPoint, DrawingManager, DrawnPrimitive } from "../../../lib/ta-command-center/DrawingManager";
import type { ShapeKind } from "../../../lib/ta-command-center/drawing/shapes";
import type { TVChartManager } from "../../../lib/ta-command-center/TVChartManager";

export const SNAP_KEY = "gq.ta.drawSnap.v1";
const loadSnap = (): SnapMode => { try { const v = window.localStorage.getItem(SNAP_KEY); return v === "off" || v === "strong" ? v : "weak"; } catch { return "weak"; } };

export interface DrawV2Input {
  on: boolean; tv: TVChartManager | null; el: () => HTMLElement | null; drawing: () => DrawingManager | null;
  bars: readonly SnapBar[]; digits: 0 | 2; primitives: readonly DrawnPrimitive[]; selectedId: string | null; select: (id: string | null) => void;
  /** Đang bật một công cụ còn vẽ bằng đường cũ. */
  legacyActive: boolean;
  fibExtension: boolean; shapeDraft: { kind: ShapeKind; points: DomainPoint[]; hover: DomainPoint | null } | null; elliottDraft: readonly DomainPoint[];
}
type PE = React.PointerEvent<HTMLElement>;

export function useDrawV2(inp: DrawV2Input) {
  const { on, tv, bars, digits, primitives, selectedId, fibExtension, shapeDraft, elliottDraft } = inp;
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const [snap, setSnap] = useState<SnapMode>(loadSnap);
  const dates = useMemo(() => { const d = bars.map((b) => b.date); return [...d, ...futureDates(d)]; }, [bars]);
  const sel = useRef(selectedId);
  sel.current = selectedId;
  const cur = useRef({ ...inp, snap, dates });
  cur.current = { ...inp, snap, dates };
  const engineRef = useRef<DrawEngine | null>(null);
  engineRef.current ??= new DrawEngine({
    toPx: (p) => cur.current.tv?.domainToPixel(p.date, p.price) ?? null,
    toDomain: (x, y) => {
      const m = cur.current.tv, date = m?.pixelToDate(x) ?? null, price = m?.pixelToPrice(y) ?? null;
      return date === null || price === null ? null : { date, price };
    },
    bars: () => cur.current.bars, dates: () => cur.current.dates, size: () => cur.current.tv?.pricePaneSize() ?? { width: 0, height: 0 },
    primitives: () => cur.current.drawing()?.getPrimitives() ?? [], selectedId: () => sel.current, snapMode: () => cur.current.snap,
    commit: (tool, pts) => {
      const d = cur.current.drawing();
      if (!d) return;
      let made: DrawnPrimitive | null;
      if (tool === "trendline" || tool === "rectangle" || tool === "fibonacci") { d.startDraw(tool, pts[0]); made = d.finishDraw(pts[1]); }
      else made = d.createShape(tool, pts);
      if (made) { sel.current = made.id; cur.current.select(made.id); }
    },
    select: (id) => { sel.current = id; cur.current.select(id); },
    beginEdit: () => cur.current.drawing()?.beginEdit(), cancelEdit: () => cur.current.drawing()?.cancelEdit(),
    patch: (id, patch) => { cur.current.drawing()?.updatePrimitive(id, patch, { record: false }); },
    lock: (v) => cur.current.tv?.setInteractionLocked(v || !!engineRef.current?.tool),
    changed: () => {
      paint();
      // Rê chuột / kéo tâm ngắm chỉ vẽ lại lớp hình; cả khung chart (React) chỉ dựng lại khi đổi công cụ hoặc thêm điểm.
      const e = engineRef.current, s = `${e?.tool}|${e?.points.length}`;
      if (s !== sig.current) { sig.current = s; bump(); }
    },
  });
  const engine = engineRef.current;
  const sig = useRef("null|0");
  const drew = useRef(false);
  function paint(): void {
    const c = cur.current, e = engineRef.current;
    if (!c.on || !e || !c.tv) return;
    drew.current = true;
    c.tv.setDrawScene(buildDrawScene({ primitives: c.drawing()?.getPrimitives() ?? c.primitives, bars: c.bars, digits: c.digits, selectedId: sel.current, fibExtension: c.fibExtension, engine: e, shapeDraft: c.shapeDraft, elliottDraft: c.elliottDraft }));
    const el = c.el();
    if (el) el.style.cursor = cursorNow();
  }
  /** Công cụ còn vẽ bằng đường cũ giữ con trỏ chữ thập của khung chart. */
  const cursorNow = () => (cur.current.legacyActive ? "crosshair" : engineRef.current!.cursor);
  useEffect(() => {
    if (on) paint();
    else if (drew.current) { drew.current = false; tv?.setDrawScene(null); }
  }, [on, tv, primitives, bars, digits, selectedId, fibExtension, shapeDraft, elliottDraft, inp.legacyActive]); // eslint-disable-line react-hooks/exhaustive-deps
  const tool = on ? engine.tool : null;

  const read = (e: PE): PointerIn | null => {
    const r = inp.el()?.getBoundingClientRect();
    return r ? { id: e.pointerId, type: e.pointerType, x: e.clientX - r.left, y: e.clientY - r.top, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, button: e.button } : null;
  };
  const run = (fn: "pointerDown" | "pointerMove" | "pointerUp") => (e: PE): boolean => {
    const p = on ? read(e) : null;
    return p ? engine[fn](p) : false;
  };
  return {
    tool, snap, engine,
    pick: (t: V2Tool | null) => { sel.current = null; inp.select(null); engine.pick(t !== null && engine.tool === t ? null : t); },
    clear: () => { if (engine.tool) engine.pick(null); },
    cycleSnap: () => { const n = nextSnap[snap]; setSnap(n); try { window.localStorage.setItem(SNAP_KEY, n); } catch { /* riêng tư */ } return n; },
    down: (e: PE): boolean => {
      if (!run("pointerDown")(e)) return false;
      e.preventDefault(); e.stopPropagation();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* không bắt được con trỏ */ }
      return true;
    },
    move: (e: PE) => (inp.legacyActive ? false : run("pointerMove")(e)), up: run("pointerUp"),
    cancel: (e: PE) => { if (on) engine.pointerCancel(e.pointerId); },
    leave: () => { if (on) engine.pointerLeave(); },
    /** Esc / phím mũi tên. true = đã xử lý (chặn việc cũ). */
    key: (e: KeyboardEvent): boolean => on && (e.key === "Escape" ? engine.escape() : !e.ctrlKey && !e.metaKey && !e.altKey && engine.nudge(e.key, e.shiftKey)),
    cursor: cursorNow(),
    hint: tool ? `${toolName(tool)}: ${clicksOf(tool) === 1 ? "bấm một điểm" : `bấm ${clicksOf(tool)} điểm, hoặc giữ và kéo`} · điểm ${Math.min(engine.points.length + 1, clicksOf(tool))}/${clicksOf(tool)}` : null,
  };
}
